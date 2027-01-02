import { pipeline, env } from './transformers.web.min.js';

env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths=new URL('.',import.meta.url).href;
let transcriber=null;
let loadedModel=null;
let queue=Promise.resolve();
self.onmessage=e=>{queue=queue.then(async()=>{
  const m=e.data;
  try{
    if(m.type==='init'){
      const model=['tiny','base','small'].includes(m.model)?m.model:'base';
      if(!transcriber||loadedModel!==model){
        if(transcriber)await transcriber.dispose();
        transcriber=await pipeline('automatic-speech-recognition','onnx-community/whisper-'+model,{
        dtype:'q8',device:'wasm',
        progress_callback:p=>{if(p.status==='progress')self.postMessage({type:'progress',file:p.file,progress:p.progress})}
        });
        loadedModel=model;
      }
      self.postMessage({type:'ready'});
    }else if(m.type==='transcribe'){
      if(!transcriber)throw Error('Speech model is not ready.');
      const options={task:'transcribe',return_timestamps:'word'};
      if(m.language==='en-IN')options.language='english';
      if(m.language==='hi-IN')options.language='hindi';
      let result;
      try{result=await transcriber(m.audio,options)}
      catch(error){
        // Keep transcription available if word alignment is unsupported.
        result=await transcriber(m.audio,{...options,return_timestamps:true});
      }
      self.postMessage({type:'result',id:m.id,text:result.text||'',chunks:result.chunks||[]});
    }
  }catch(error){self.postMessage({type:'error',id:m.id,message:error.message||String(error)})}
});};
