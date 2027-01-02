import fs from 'node:fs';
import {evaluate} from './speech-evaluation.mjs';
const [input,split='test']=process.argv.slice(2);
if(!input){console.error('Usage: node tools/evaluate-speech.mjs DATASET.json [test|development]');process.exit(1)}
try{
  const data=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''));
  console.log(JSON.stringify(evaluate(data,split),null,2));
}catch(e){console.error(e.message);process.exitCode=1}
