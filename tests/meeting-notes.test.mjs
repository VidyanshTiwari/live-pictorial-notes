import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/speaker-clusters.js';
import '../public/lecture-review.js';
import '../public/visuals.js';
import '../public/lecture-condense.js';

test('voice clusters retain labels and flag ambiguous matches',()=>{
  const c=[];
  assert.equal(SpeakerClusters.assign(c,[1,0,0]).speaker,0);
  assert.equal(SpeakerClusters.assign(c,[0,1,0]).speaker,1);
  assert.equal(SpeakerClusters.assign(c,[.99,.01,0]).speaker,0);
  assert.equal(SpeakerClusters.assign(c,[.7,.7,0]).uncertain,true);
});
test('mixed or untimed speech remains uncertain',()=>{
  const aligned=SpeakerClusters.align([{text:'Hello',timestamp:[0,3]},{text:'Next',timestamp:[null,null]}],
    [{start:0,end:2,speaker:0},{start:2,end:4,speaker:1}]);
  assert.equal(aligned[0].uncertain,true);assert.equal(aligned[1].speaker,null);
});
test('questions need review and obvious side talk is excluded',()=>{
  assert.equal(LectureReview.suggest('Can you hear me?'),'student');
  assert.equal(LectureReview.suggest('Why does it rise?'),'pending');
  assert.equal(LectureReview.suggest('वाष्प ऊपर उठती है।'),'teacher');
});
test('condensation removes repetition, retains changed values and keeps source passages',()=>{
  const text='Water evaporates when heated. Water evaporates when heated. The value is 12. The value is 15.';
  assert.equal(LectureCondense.unique(text).length,3);
  const segments=[{role:'teacher',text:'Water evaporates when heated.',speaker:0}];
  const scenes=LectureCondense.scenes(text,[],segments);
  assert.ok(scenes.some(s=>s.sources.some(x=>x.text===segments[0].text)));
});
test('long meetings are packed to a bounded number of blocks',()=>{
  const text=Array.from({length:500},(_,i)=>'Topic '+i+' explains a distinct concept with a useful example.').join(' ');
  assert.ok(LectureCondense.blocks(text).length<=20);
});
