const button=document.querySelector('#check'), result=document.querySelector('#result');
button.addEventListener('click',()=>{
  button.disabled=true;result.textContent='Loading the speech model…';
  const worker=new Worker('/speech-worker.js',{type:'module'});
  const fail=message=>{result.textContent='Speech check failed: '+message;button.disabled=false;worker.terminate()};
  worker.onerror=e=>fail(e.message||'Worker could not start.');
  worker.onmessage=e=>{
    const m=e.data;
    if(m.type==='progress')result.textContent='Downloading speech model'+(Number.isFinite(m.progress)?' · '+Math.round(m.progress)+'%':'')+'…';
    if(m.type==='ready'){
      result.textContent='Model loaded. Testing inference…';
      worker.postMessage({type:'transcribe',id:1,audio:new Float32Array(16000),language:'auto'});
    }
    if(m.type==='result'){result.textContent='Speech engine loaded and inference completed. Test your audio source in the workspace next.';button.disabled=false;worker.terminate()}
    if(m.type==='error')fail(m.message);
  };
  worker.postMessage({type:'init'});
});
