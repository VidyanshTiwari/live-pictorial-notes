import test from 'node:test';
import assert from 'node:assert/strict';
import {wordErrors,formulaErrors,evaluate} from '../tools/speech-evaluation.mjs';
const turns=[{start:0,end:2,speaker:'A'},{start:2,end:4,speaker:'B'}];
const dataset=()=>({recordings:[{id:'r1',sessionId:'s1',split:'test',durationSeconds:4,
  reference:{verified:true,transcript:'water boils',segments:turns,formulas:[{id:'f1',text:'NaCl'}]},
  runs:[{model:'baseline',transcript:'water boils',segments:turns.map(t=>({...t,speaker:t.speaker==='A'?'X':'Y'})),formulas:[{id:'f1',text:'NaCl'}]}]}]});
test('word errors count substitutions, insertions and deletions',()=>{
  assert.equal(wordErrors('one two three','one four three').substitutions,1);
  assert.equal(wordErrors('one two','one').deletions,1);
  assert.equal(wordErrors('one','one two').insertions,1);
  assert.equal(wordErrors('','noise').wer,null);
});
test('formula scoring preserves case and charges and counts hallucinations',()=>{
  assert.deepEqual(formulaErrors([{id:'a',text:'NaCl'}],[{id:'a',text:'NACL'},{id:'b',text:'H2O'}]),
    {reference:1,correct:0,wrong:1,missing:0,extra:1,exactRecall:0});
});
test('speaker labels are matched anonymously',()=>{
  const result=evaluate(dataset());
  assert.equal(result.models[0].wer,0);
  assert.equal(result.models[0].der,0);
  assert.equal(result.models[0].formulaExactRecall,1);
});
test('reject unverified references and session leakage',()=>{
  const a=dataset();a.recordings[0].reference.verified=false;
  assert.throws(()=>evaluate(a),/verified/);
  const b=dataset();b.recordings.push({...b.recordings[0],id:'r2',split:'development'});
  assert.throws(()=>evaluate(b),/both splits/);
});
