import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sherpa from 'sherpa-onnx-node';
import {speakerModels} from '../speaker-models.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const modelId=process.argv[3]||'titanet';
if(!Object.hasOwn(speakerModels,modelId))throw Error('Unknown speaker model');
const b=fs.readFileSync(process.argv[2]==='--stdin'?0:process.argv[2]);
if(b.toString('ascii',0,4)!=='RIFF'||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==16000||b.readUInt16LE(34)!==16)throw Error('Expected mono 16 kHz PCM WAV');
const samples=new Float32Array(b.readUInt32LE(40)/2);
for(let i=0;i<samples.length;i++)samples[i]=b.readInt16LE(44+i*2)/32768;
const diarizer=new sherpa.OfflineSpeakerDiarization({
  segmentation:{pyannote:{model:path.join(root,'models','sherpa-onnx-pyannote-segmentation-3-0','model.onnx')},numThreads:2},
  embedding:{model:path.join(root,'models',speakerModels[modelId].file),numThreads:2},
  clustering:{numClusters:-1,threshold:0.65},minDurationOn:0.2,minDurationOff:0.2
});
process.stdout.write(JSON.stringify(diarizer.process(samples)));
