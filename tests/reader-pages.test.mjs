import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
for(const f of ['science.js','visuals.js','reader-pages.js','local-speech.js'])
  vm.runInContext(fs.readFileSync(new URL('../public/'+f,import.meta.url),'utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
test('a diagram and a long subtopic have separate readable pages',()=>{
  const result=run(`(()=>{let s=LectureVisuals.build('Water evaporates. '+Array(60).fill('Heat increases evaporation.').join(' ')).scenes;return ReaderPages.build(s)})()`);
  assert.equal(result[0].type,'visual');
  assert.ok(result.length>2);
  assert.ok(result.filter(p=>p.type==='text').every(p=>p.text.split(/\s+/).length<=45));
  assert.equal(new Set(result.map(p=>p.key)).size,result.length);
});
test('splitting preserves words and display math',()=>{
  const source='word '.repeat(40)+'$$ a = b + c $$ end';
  ctx.source=source;
  const parts=run('ReaderPages.chunks(source)');
  assert.equal(parts.join(' '),source);
  assert.ok(parts.some(p=>p.includes('$$ a = b + c $$')));
});
test('spoken formulas create a separate review page',()=>{
  const pages=run(`ReaderPages.build(LectureVisuals.build('Hydrogen two oxygen one is water.').scenes)`);
  assert.equal(pages[0].type,'visual');assert.equal(pages[1].type,'text');
});
test('unknown topics do not get invented diagrams or copied headings',()=>{
  const scenes=run(`LectureVisuals.build('Mitochondria produce energy.').scenes`);
  assert.equal(scenes[0].heading,'Mitochondria');
  assert.equal(run(`LectureVisuals.hasDiagram({kind:'people',lines:['A teacher explained a topic.']})`),false);
  assert.equal(run(`ReaderPages.title({heading:'Water is H two O',explanation:'Water is H two O.'})`),'Water');
});
test('audio downsampling and overlap removal preserve signal and text',()=>{
  assert.deepEqual(Array.from(run(`LocalSpeech.resample(new Float32Array([1,-1,1,-1]),32000)`)),[0,0]);
  assert.equal(run(`LocalSpeech.removeOverlap('water absorbs heat','absorbs heat and rises')`),'and rises');
  assert.equal(run(`LocalSpeech.removeOverlap('water absorbs heat','heat causes motion')`),'heat causes motion');
});

test('deleted slides are hidden independently and can be restored',()=>{
  const pages=[{key:'a:visual'},{key:'a:text:0'},{key:'custom:b'}];
  ctx.pages=pages;
  assert.equal(run("ReaderPages.visible(pages,ReaderPages.setDeleted([], 'a:visual')).length"),2);
  assert.equal(run("ReaderPages.visible(pages,ReaderPages.setDeleted(['a:visual'], 'a:visual',false)).length"),3);
  assert.equal(pages.length,3);
});
