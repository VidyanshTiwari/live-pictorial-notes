import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/materials.js';

const m=globalThis.LectureMaterials;
test('matches study passages to lecture concepts',()=>{
  const hits=m.match({heading:'Photosynthesis',explanation:'Chlorophyll absorbs light.'},[
    {name:'slides.txt',text:'Photosynthesis converts light energy.\n\nUnrelated geography material.'}
  ]);
  assert.equal(hits[0].name,'slides.txt');
  assert.match(hits[0].text,/Photosynthesis/);
  assert.equal(hits.length,1);
});
test('identifies importance and summarizes without adding content',()=>{
  assert.equal(m.important('This is an important topic for the exam.'),true);
  assert.equal(m.important('The leaf absorbs light.'),false);
  assert.equal(m.summarize('First. Second. Third. Fourth.'),'First. Third. Fourth.');
});
test('accepts video links and rejects other sites',()=>{
  assert.ok(m.youtube('https://www.youtube.com/watch?v=abc123'));
  assert.ok(m.youtube('https://youtu.be/abc123'));
  assert.equal(m.youtube('https://example.com/watch?v=abc123'),null);
  assert.equal(m.youtube('https://www.youtube.com/'),null);
});
test('reads plain text locally',async()=>{
  assert.equal(await m.extract(new File(['Sample lecture'],'notes.txt',{type:'text/plain'})),'Sample lecture');
});
