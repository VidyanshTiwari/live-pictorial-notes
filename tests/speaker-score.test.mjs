import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreDiarization} from '../audio-testing-system-1/speaker-score.mjs';
const ref=[{start:0,end:2,speaker:'T'},{start:2,end:4,speaker:'S'}];
test('anonymous speaker labels are optimally matched',()=>{
  const score=scoreDiarization(ref,[{start:0,end:2,speaker:7},{start:2,end:4,speaker:3}],4,'T');
  assert.equal(score.der,0);assert.equal(score.firstSpeakerTeacherF1,1);
  assert.deepEqual(score.mapping,{'3':'S','7':'T'});
});
test('missed speech and merged speakers are counted',()=>{
  assert.equal(scoreDiarization(ref,[],4,'T').der,1);
  const score=scoreDiarization(ref,[{start:0,end:4,speaker:0}],4,'T');
  assert.ok(Math.abs(score.der-.5)<.005);
});
test('overlapping reference turns count both voices',()=>{
  const score=scoreDiarization([{start:0,end:3,speaker:'T'},{start:1,end:2,speaker:'S'}],[{start:0,end:3,speaker:0}],3);
  assert.ok(score.miss>0);
});
