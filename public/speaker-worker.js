import {AutoProcessor,WavLMForXVector,env} from './transformers.web.min.js';
import './speaker-clusters.js';
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths=new URL('.',import.meta.url).href;
const modelId='Xenova/wavlm-base-plus-sv';
let model,processor,clusters=[],queue=Promise.resolve();
async function init(){
  if(model)return;
  processor=await AutoProcessor.from_pretrained(modelId);
  model=await WavLMForXVector.from_pretrained(modelId,{dtype:'q8',device:'wasm'});
}
self.onmessage=e=>{queue=queue.then(async()=>{
  const {id,audio}=e.data;
  try{
    await init();const windows=[],rate=16000,step=rate*3;
    for(let at=0;at<audio.length;at+=step){
      const part=audio.slice(at,Math.min(audio.length,at+step));if(part.length<rate*1.5)continue;
      const energy=part.reduce((sum,x)=>sum+x*x,0)/part.length;if(energy<0.00001)continue;
      const inputs=await processor(part),result=await model(inputs);
      windows.push({...SpeakerClusters.assign(clusters,result.embeddings.data),start:at/rate,end:(at+part.length)/rate});
    }
    self.postMessage({id,windows});
  }catch(error){self.postMessage({id,error:error.message||'Speaker model failed.'})}
}).catch(()=>{})};
