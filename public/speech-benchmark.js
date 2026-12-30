const $=s=>document.querySelector(s);
let worker=null,cancelled=false,rejectJob=null;
fetch('/api/speech-providers').then(r=>r.ok?r.json():{}).catch(()=>({})).then(status=>{
  const box=$('#cloud-options');box.replaceChildren();
  for(const [id,label] of [['openai','OpenAI'],['google','Google Cloud'],['azure','Azure Speech']]){
    const line=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.className='cloud';input.value=id;input.disabled=!status[id];
    line.append(input,document.createTextNode(' '+label+(status[id]?'':' · not configured')+' '));box.append(line);
  }
});
function wav(samples){
  const bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes);
  const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  str(0,'RIFF');v.setUint32(4,36+samples.length*2,true);str(8,'WAVE');str(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  str(36,'data');v.setUint32(40,samples.length*2,true);
  samples.forEach((s,i)=>v.setInt16(44+i*2,Math.max(-1,Math.min(1,s))*32767,true));return bytes;
}
function resultCard(model,transcript,seconds){
  const score=SpeechBenchmark.wer($('#reference').value,transcript);
  const card=document.createElement('article');card.className='panel';
  const title=document.createElement('h2');title.textContent=model;
  const meta=document.createElement('p');meta.textContent='Processing '+seconds.toFixed(1)+' s · '+(score===null?'No reference score':'Word error rate '+(100*score).toFixed(1)+'%');
  const text=document.createElement('p');text.textContent=transcript||'(No speech detected)';
  card.append(title,meta,text);$('#results').append(card);
}
function job(message){
  return new Promise((resolve,reject)=>{
    rejectJob=reject;
    worker.onmessage=e=>{
      const m=e.data;
      if(m.type==='progress')$('#status').textContent='Downloading model'+(Number.isFinite(m.progress)?' · '+Math.round(m.progress)+'%':'')+'…';
      else if(m.type==='error'){rejectJob=null;reject(Error(m.message))}
      else if(m.type==='ready'||m.type==='result'){rejectJob=null;resolve(m)}
    };
    worker.onerror=e=>{rejectJob=null;reject(Error(e.message||'Speech worker failed.'))};
    worker.postMessage(message);
  });
}
$('#cancel').onclick=()=>{cancelled=true;worker?.terminate();rejectJob?.(Error('Cancelled'));rejectJob=null};
$('#run').onclick=async()=>{
  const file=$('#audio-file').files[0], models=[...document.querySelectorAll('.model:checked')].map(x=>x.value);
  const clouds=[...document.querySelectorAll('.cloud:checked')].map(x=>x.value);
  if(!file||(!models.length&&!clouds.length)){ $('#status').textContent='Choose an audio file and at least one model or provider.';return}
  if(clouds.length&&!$('#cloud-consent').checked){$('#status').textContent='Confirm permission and possible charges before using cloud providers.';return}
  cancelled=false;$('#run').disabled=true;$('#cancel').disabled=false;$('#results').replaceChildren();
  let context;
  try{
    context=new AudioContext();
    const decoded=await context.decodeAudioData(await file.arrayBuffer());
    if(decoded.duration>120)throw Error('Use a recording of at most 2 minutes.');
    const mono=new Float32Array(decoded.length);
    for(let c=0;c<decoded.numberOfChannels;c++){const ch=decoded.getChannelData(c);for(let i=0;i<mono.length;i++)mono[i]+=ch[i]/decoded.numberOfChannels}
    const audio=new Float32Array(Math.floor(mono.length*16000/decoded.sampleRate));
    for(let i=0;i<audio.length;i++){const p=i*decoded.sampleRate/16000,j=Math.floor(p),f=p-j;audio[i]=mono[j]*(1-f)+(mono[j+1]||0)*f}
    for(const model of models){
      if(cancelled)break;
      worker=new Worker('/speech-worker.js',{type:'module'});
      $('#status').textContent='Loading '+model+'…';
      await job({type:'init',model});
      const start=performance.now(),texts=[];
      for(let offset=0;offset<audio.length;offset+=12*16000){
        if(cancelled)throw Error('Cancelled');
        $('#status').textContent='Transcribing with '+model+'…';
        const r=await job({type:'transcribe',id:offset,audio:audio.slice(offset,offset+12*16000),language:$('#lang').value});
        if(r.text.trim())texts.push(r.text.trim());
      }
      resultCard(model,texts.join(' '),(performance.now()-start)/1000);worker.terminate();worker=null;
    }
    for(const provider of clouds){
      const start=performance.now(),texts=[];
      for(let offset=0;offset<audio.length;offset+=12*16000){
        if(cancelled)throw Error('Cancelled');
        $('#status').textContent='Transcribing with '+provider+'…';
        const language=$('#lang').value==='auto'?'en-IN':$('#lang').value;
        const params=new URLSearchParams({provider,language,terms:$('#terms').value});
        const response=await fetch('/api/speech-compare?'+params,{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav(audio.slice(offset,offset+12*16000))});
        const data=await response.json();if(!response.ok)throw Error(data.error||'Provider request failed.');
        if(data.text)texts.push(data.text);
      }
      resultCard(provider,texts.join(' '),(performance.now()-start)/1000);
    }
    $('#status').textContent=cancelled?'Comparison cancelled.':'Comparison complete. Lower word error rate is better. Check formulas manually too.';
  }catch(e){$('#status').textContent=cancelled?'Comparison cancelled.':e.message}
  finally{worker?.terminate();worker=null;rejectJob=null;await context?.close();$('#run').disabled=false;$('#cancel').disabled=true}
};
