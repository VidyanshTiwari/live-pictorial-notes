import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/lecture-review.js';

test('only identified teacher explanations reach notes',()=>{
  const a=LectureReview.segment('Why does water evaporate?');
  const b=LectureReview.segment('Heat increases the rate of evaporation.');
  assert.equal(LectureReview.pending([a,b]),2);
  a.role='student';b.role='teacher';
  assert.equal(LectureReview.accepted([a,b]),'Heat increases the rate of evaporation.');
  assert.equal(LectureReview.pending([a,b]),0);
});
test('splitting mixed speech requires fresh decisions on both parts',()=>{
  const s=LectureReview.segment('Why? Heat causes evaporation.');s.role='teacher';
  const parts=LectureReview.split(s,4);
  assert.deepEqual(parts.map(p=>p.role),['pending','pending']);
  assert.equal(parts[0].text,'Why?');
  assert.equal(LectureReview.split(s,0),null);
});
test('long sessions group pending passages without losing originals or changing decisions',()=>{
  const segments=Array.from({length:150},(_,i)=>LectureReview.segment('Passage '+i+' has ten words of lecture text.'));
  const groups=LectureReview.groups(segments,180);
  assert.ok(groups.length<15);assert.equal(groups.flat().length,150);
  assert.ok(groups.every(g=>g.reduce((n,s)=>n+s.text.split(/\s+/).length,0)<=180));
  const ids=groups[0].map(s=>s.id);
  assert.equal(LectureReview.decide(segments,ids,'teacher'),ids.length);
  assert.equal(LectureReview.decide(segments,ids,'student'),0);
  assert.equal(LectureReview.pending(segments),150-ids.length);
});

test('excluding selected words preserves the surrounding decisions and original text',()=>{
  const s=LectureReview.segment('Heat causes evaporation. Can you hear me? Vapor rises.');s.role='teacher';
  const start=s.text.indexOf('Can'),end=s.text.indexOf(' Vapor');
  const parts=LectureReview.excludeSelection(s,start,end);
  assert.deepEqual(parts.map(p=>p.role),['teacher','student','teacher']);
  assert.equal(LectureReview.accepted(parts),'Heat causes evaporation.\nVapor rises.');
  assert.equal(s.role,'teacher');assert.match(s.text,/Can you hear me/);
  assert.equal(LectureReview.excludeSelection(s,start,start),null);
});
