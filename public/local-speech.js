// Captures audio and transcribes short chunks in a browser worker.
globalThis.LocalSpeech=class LocalSpeech {
  static resample(input,rate,target=16000){
    const output=new Float32Array(Math.floor(input.length*target/rate));
    const ratio=rate/target;
    for(let i=0;i<output.length;i++){
      const start=i*ratio,end=(i+1)*ratio;
      if(ratio>=1){
        let sum=0,weight=0;
        for(let j=Math.floor(start);j<Math.min(input.length,Math.ceil(end));j++){
          const w=Math.min(end,j+1)-Math.max(start,j);sum+=input[j]*w;weight+=w;
        }
        output[i]=weight?sum/weight:0;
      }else{
        const j=Math.floor(start),f=start-j;output[i]=input[j]*(1-f)+(input[j+1]||0)*f;
      }
    }
    return output;
  }
  static removeOverlap(previous,current){
    const a=String(previous).trim().split(/\s+/),b=String(current).trim().split(/\s+/);
    const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
    for(let n=Math.min(8,a.length,b.length);n>=2;n--){
      const tail=a.slice(-n).map(norm),head=b.slice(0,n).map(norm);
      if(tail.every((w,i)=>w&&w===head[i]))return b.slice(n).join(' ');
    }
    return current;
  }
  static trimOverlap(previous,current,chunks){
    const text=LocalSpeech.removeOverlap(previous,current);
    if(text===current)return {text,chunks};
    const original=String(current).trim().split(/\s+/),remaining=text.split(/\s+/);
    const removed=original.length-remaining.length;
    if(removed<=0||!Array.isArray(chunks))return {text,chunks:null};
    let left=removed;
    const trimmed=[];
    for(const chunk of chunks){
      const tokens=[...String(chunk.text||'').matchAll(/\S+/g)];
      if(!tokens.length)continue;
      if(left>=tokens.length){left-=tokens.length;continue}
      if(left>0){
        const start=tokens[left].index;
        trimmed.push({...chunk,text:String(chunk.text).slice(start),uncertain:true});left=0;
      }else trimmed.push(chunk);
    }
    const norm=t=>String(t).toLowerCase().replace(/[\s\p{P}]/gu,'');
    return {text,chunks:!left&&norm(trimmed.map(c=>c.text).join(''))===norm(text)?trimmed:null};
  }
  constructor({onText,onStatus,onError,onEnded,onLevel,diarize=false,onSpeaker}){
    Object.assign(this,{onText,onStatus,onError,onEnded,onLevel,diarize,onSpeaker});
    this.analyses=new Set();
    this.parts=[];this.samples=0;this.pending=new Map();this.nextId=0;this.speechPeak=0;
    this.active=false;this.paused=false;this.stopping=false;
  }
  async start(source,language,model='base'){
    this.language=language;
    if(!window.isSecureContext||!navigator.mediaDevices)throw Error('Open the site using HTTPS or localhost.');
    if(source==='tab'&&!navigator.mediaDevices.getDisplayMedia)throw Error('Tab sharing is unavailable in this browser. Try desktop Chrome or Edge.');
    try{
      this.onStatus(source==='tab'?'Choose the lecture tab and enable Share tab audio.':'Allow microphone access when prompted.');
      this.stream=source==='tab'
        ?await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser'},audio:true})
        :await navigator.mediaDevices.getUserMedia({audio:true});
      if(!this.stream.getAudioTracks().length)throw Error('No audio was shared. Select a browser tab and check Share tab audio.');
      if(source==='tab'){
        const surface=this.stream.getVideoTracks()[0]?.getSettings().displaySurface;
        if(surface&&surface!=='browser')throw Error('Choose a browser tab to capture only that tab’s audio.');
      }
      this.stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(!this.stopping)this.onEnded?.()}));
      this.onStatus('Loading the free speech model. The first download can take a while.');
      this.worker=new Worker('/speech-worker.js?v=words1',{type:'module'});
      await new Promise((resolve,reject)=>{
        this.worker.onmessage=e=>{
          const m=e.data;
          if(m.type==='progress')this.onStatus('Downloading speech model'+(Number.isFinite(m.progress)?' · '+Math.round(m.progress)+'%':'')+'…');
          else if(m.type==='ready')resolve();
          else if(m.type==='error')reject(Error(m.message));
        };
        this.worker.onerror=e=>reject(Error(e.message||'Speech model could not load.'));
        this.worker.postMessage({type:'init',model});
      });
      this.worker.onmessage=e=>this.receive(e.data);
      this.worker.onerror=e=>{
        this.onError('Speech worker failed: '+(e.message||'unknown error'));
        for(const p of this.pending.values())p.done();
        this.pending.clear();
      };
      this.context=new AudioContext();
      await this.context.audioWorklet.addModule('/audio-worklet.js');
      const audioStream=new MediaStream(this.stream.getAudioTracks());
      this.input=this.context.createMediaStreamSource(audioStream);
      this.node=new AudioWorkletNode(this.context,'capture-samples');
      this.silent=this.context.createGain();this.silent.gain.value=0;
      this.node.port.onmessage=e=>this.collect(e.data);
      this.input.connect(this.node);this.node.connect(this.silent);this.silent.connect(this.context.destination);
      await this.context.resume();this.active=true;
      this.onStatus('Audio capture started. Text appears after a pause or up to 15 seconds.');
    }catch(error){await this.close();throw error}
  }
  collect(part){
    if(!this.active||this.paused||this.stopping)return;
    let energy=0;for(const sample of part)energy+=sample*sample;
    const level=Math.sqrt(energy/part.length);this.onLevel?.(level);this.speechPeak=Math.max(this.speechPeak,level);
    this.parts.push(part);this.samples+=part.length;
    const seconds=this.samples/this.context.sampleRate;
    this.quietSeconds=level<0.008?(this.quietSeconds||0)+part.length/this.context.sampleRate:0;
    if(seconds>=15)this.flush(true);
    else if(seconds>=6&&this.quietSeconds>=0.55)this.flush();
  }
  flush(forced=false){
    if(!this.samples||!this.worker)return;
    if(this.speechPeak<0.0015){
      this.parts=[];this.samples=0;this.speechPeak=0;this.overlap=null;
      if(this.active&&!this.paused)this.onStatus('No clear audio signal yet. Check the selected source and its volume.');
      return;
    }
    this.speechPeak=0;this.quietSeconds=0;
    const joined=new Float32Array(this.samples);let offset=0;
    for(const part of this.parts){joined.set(part,offset);offset+=part.length}
    this.parts=[];this.samples=0;
    const rate=this.context.sampleRate,hadOverlap=!!this.overlap;
    let input=joined;
    if(this.overlap){input=new Float32Array(this.overlap.length+joined.length);input.set(this.overlap);input.set(joined,this.overlap.length)}
    this.overlap=forced?joined.slice(-Math.floor(rate*.6)):null;
    const audio=LocalSpeech.resample(input,rate);
    if(!audio.length)return;
    const id=++this.nextId;
    let done;const promise=new Promise(resolve=>done=resolve);
    this.pending.set(id,{done,promise,hadOverlap});
    if(this.diarize&&globalThis.BrowserSpeaker){
      this.speakerEngine||=new BrowserSpeaker();
      const analysis=this.speakerEngine.analyze(audio).then(result=>this.onSpeaker?.(id,result,null,'On-device voice matching'))
        .catch(error=>this.onSpeaker?.(id,[],error.message)).finally(()=>this.analyses.delete(analysis));
      this.analyses.add(analysis);
    }
    this.worker.postMessage({type:'transcribe',id,audio,language:this.language},[audio.buffer]);
    if(this.pending.size>2)this.onStatus('Transcription is catching up. Keep this tab open.');
  }
  receive(m){
    if(m.type!=='result'&&m.type!=='error')return;
    const pending=this.pending.get(m.id);
    if(m.type==='result'&&m.text.trim()){
      const result=pending?.hadOverlap?LocalSpeech.trimOverlap(this.lastText||'',m.text.trim(),m.chunks):{text:m.text.trim(),chunks:m.chunks};
      this.lastText=m.text.trim();if(result.text)this.onText(result.text,m.id,result.chunks);
    }
    if(m.type==='error')this.onError('Local transcription failed: '+m.message);
    if(pending){pending.done();this.pending.delete(m.id)}
    if(!this.pending.size&&this.active&&!this.paused&&!this.stopping)this.onStatus('Listening. Text appears after a pause or up to 15 seconds.');
  }
  async pause(){this.paused=true;this.flush();await this.context?.suspend();this.onStatus('Capture paused. The browser may still show the sharing indicator.')}
  async resume(){await this.context?.resume();this.paused=false;this.onStatus('Capture resumed.')}
  async stop(){
    this.stopping=true;this.active=false;this.flush();
    this.stream?.getTracks().forEach(t=>t.stop());
    await Promise.all([...this.pending.values()].map(p=>p.promise));
    await Promise.all([...this.analyses]);
    this.speakerEngine?.close();this.speakerEngine=null;
    await this.close();
  }
  async close(){
    this.speakerEngine?.close();this.speakerEngine=null;
    this.stopping=true;this.active=false;this.stream?.getTracks().forEach(t=>t.stop());
    this.node?.disconnect();this.input?.disconnect();this.silent?.disconnect();
    if(this.context&&this.context.state!=='closed')await this.context.close().catch(()=>{});
    this.worker?.terminate();this.worker=null;
    for(const p of this.pending.values())p.done();this.pending.clear();
  }
};
