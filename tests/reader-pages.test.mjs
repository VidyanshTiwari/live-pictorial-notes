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

test('overlap trimming retains timestamps for speaker alignment',()=>{
  const result=run(`LocalSpeech.trimOverlap('water absorbs heat','absorbs heat and rises',
    [{text:'absorbs',timestamp:[0,.2]},{text:' heat',timestamp:[.2,.5]},{text:' and',timestamp:[.5,.7]},{text:' rises',timestamp:[.7,1]}])`);
  assert.equal(result.text,'and rises');
  assert.equal(result.chunks.length,2);
  assert.equal(result.chunks[0].timestamp[0],.5);
});

test('word-level speaker assignments group adjacent words',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../public/speaker-clusters.js',import.meta.url),'utf8'),context);
  const result=vm.runInContext(`SpeakerClusters.groupAligned([
    {text:'Hello',speaker:0,uncertain:false},{text:' there',speaker:0,uncertain:false},
    {text:' yes',speaker:1,uncertain:true}])`,context);
  assert.equal(result.length,2);
  assert.equal(result[0].text,'Hello there');
});

test('scientific suggestions retain explicit ion charges and spoken equations',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../public/science.js',import.meta.url),'utf8'),context);
  const candidates=vm.runInContext(`ScienceNotes.candidates('Sulfate ion. x squared plus two x plus one equals zero.')`,context);
  assert.ok(candidates.some(x=>x.formatted==='SO₄²⁻'));
  assert.ok(candidates.some(x=>x.formatted==='x² + 2x + 1 = 0'));
});

test('uncertain isolated word labels are smoothed but still marked for review',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../public/speaker-clusters.js',import.meta.url),'utf8'),context);
  const result=vm.runInContext(`SpeakerClusters.groupAligned([
    {text:'One',speaker:0,uncertain:false},{text:' two',speaker:1,uncertain:true},
    {text:' three',speaker:0,uncertain:false}])`,context);
  assert.equal(result.length,1);assert.equal(result[0].speaker,0);assert.equal(result[0].uncertain,true);
});

test('conflicting named formulas are flagged without changing source text',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../public/science.js',import.meta.url),'utf8'),context);
  const warnings=vm.runInContext(`ScienceNotes.conflicts('sulfuric acid (H2SO3) and sodium chloride (NaCl)')`,context);
  assert.equal(warnings.length,1);assert.equal(warnings[0].expected,'H₂SO₄');
});
