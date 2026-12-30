import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/science.js';
import '../public/benchmark-utils.js';
import {providerStatus,transcribeProvider} from '../speech-providers.mjs';

test('explicit spoken and written formulas are suggested without changing source',()=>{
  assert.equal(ScienceNotes.suggest('H two O')[0].formatted,'H₂O');
  assert.equal(ScienceNotes.suggest('carbon six hydrogen twelve oxygen six')[0].formatted,'C₆H₁₂O₆');
  assert.equal(ScienceNotes.suggest('CO2')[0].formatted,'CO₂');
  assert.deepEqual(ScienceNotes.suggest('water and oxygen'),[]);
});
test('formula suggestions require explicit review and include simple math',()=>{
  const list=ScienceNotes.candidates('H two O and x squared');
  assert.ok(list.some(r=>r.formatted==='H₂O'));
  assert.ok(list.some(r=>r.formatted==='x²'));
  assert.match(ScienceNotes.html('H two O',{}),/data-formula-decision="confirmed"/);
  const id=ScienceNotes.key(list[0]);
  assert.match(ScienceNotes.html('H two O',{[id]:'confirmed'}),/Confirmed/);
});
test('word error rate counts substitutions, deletions and insertions',()=>{
  assert.equal(SpeechBenchmark.wer('one two three','one four three'),1/3);
  assert.equal(SpeechBenchmark.wer('one two','one'),1/2);
  assert.equal(SpeechBenchmark.wer('one','one two'),1);
  assert.equal(SpeechBenchmark.wer('','one'),null);
});
test('optional providers use configured credentials and return normalized text',async()=>{
  assert.deepEqual(providerStatus({}),{openai:false,google:false,azure:false});
  const env={GOOGLE_SPEECH_ACCESS_TOKEN:'test',AZURE_SPEECH_KEY:'test',AZURE_SPEECH_REGION:'centralindia',OPENAI_API_KEY:'test'};
  const fake=async(url,options)=>{
    assert.ok(options.method==='POST');
    const body=url.includes('googleapis')?{results:[{alternatives:[{transcript:'hello'}]}]}:url.includes('microsoft')?{NBest:[{Display:'hello'}]}:{text:'hello'};
    return {ok:true,json:async()=>body};
  };
  for(const provider of ['openai','google','azure'])assert.equal(await transcribeProvider(provider,Buffer.alloc(44),'en-IN','glucose',env,fake),'hello');
  await assert.rejects(()=>transcribeProvider('google',Buffer.alloc(0),'en-IN','',{}));
});
