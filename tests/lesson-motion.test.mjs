import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/visuals.js';
import '../public/lesson-motion.js';

const motion=globalThis.LessonMotion;
test('short and step bubbles preserve the source words',()=>{
  const text='Water warms. Vapour rises. Clouds form.';
  assert.deepEqual(motion.frames(text,'steps'),['Water warms.','Vapour rises.','Clouds form.']);
  assert.deepEqual(motion.frames(text,'full'),[text]);
  assert.equal(motion.frames(text,'short').join(' '),text);
});
test('formula frames focus on supplied terms and end with the full explanation',()=>{
  const text='H2 + O2 → H2O. This is the reaction.';
  const frames=motion.frames(text,'short');
  assert.match(frames[0],/Focus on H2/);
  assert.match(frames[2],/Focus on H2O/);
  assert.equal(frames.at(-1),text);
});
test('outfits are attached to the articulated rig',()=>{
  const html=LectureVisuals.speaker('A sentence',{outfit:'jacket',outfitColor:'#123456',pose:'think'});
  assert.match(html,/rig-arm-left/);
  assert.match(html,/rig-arm-right/);
  assert.match(html,/rig-leg-left/);
  assert.match(html,/fill="#123456"/);
  assert.match(html,/rotate\(-100\)/);
});
