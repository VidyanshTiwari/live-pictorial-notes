globalThis.BrowserSpeaker=class BrowserSpeaker{
  constructor(){
    this.worker=new Worker('/speaker-worker.js?v=words1',{type:'module'});this.requests=new Map();this.id=0;
    this.worker.onmessage=({data})=>{
      const p=this.requests.get(data.id);if(!p)return;
      clearTimeout(p.timer);this.requests.delete(data.id);
      if(data.error)p.reject(Error(data.error));else p.resolve(data.windows);
    };
    this.worker.onerror=()=>this.close();
  }
  analyze(audio){
    const id=++this.id,copy=audio.slice();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.requests.delete(id);reject(Error('Speaker matching timed out.'))},180000);
      this.requests.set(id,{resolve,reject,timer});this.worker.postMessage({id,audio:copy},[copy.buffer]);
    });
  }
  close(){
    this.worker.terminate();for(const p of this.requests.values()){clearTimeout(p.timer);p.reject(Error('Speaker matching stopped.'))}this.requests.clear();
  }
};
