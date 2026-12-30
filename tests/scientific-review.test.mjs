import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/scientific-review.js';
const R=ScientificReview;
test('chemistry formatting and explicit named formula disagreements are reviewable',()=>{
  const s=R.suggestions('Sulfuric acid is H2O2. H two S O four. SO4 2- and Ca(OH)2.',R.config());
  assert.ok(s.some(x=>x.original==='H2O2'&&x.replacement==='H₂SO₄'));
  assert.ok(s.some(x=>x.original==='H two S O four'&&x.replacement==='H₂SO₄'));
  assert.ok(s.some(x=>x.replacement==='SO₄²⁻'));
  assert.ok(s.some(x=>x.replacement==='Ca(OH)₂'));
});
test('vocabulary is subject specific and edits require explicit selection',()=>{
  const config=R.config('Physics','oscilloscope','new tons law => Newton’s law');
  const text='new tons law uses an oscilliscpe';
  const s=R.suggestions(text,config);
  assert.ok(s.some(x=>x.replacement==='Newton’s law'));
  assert.ok(s.some(x=>x.replacement==='oscilloscope'));
  assert.equal(R.apply(text,[s[0]]),'Newton’s law uses an oscilliscpe');
  assert.throws(()=>R.apply('changed',s));
  assert.equal(R.suggestions('H two O',R.config('Physics')).length,0);
});
test('ambiguous prose is not converted into a formula',()=>{
  assert.deepEqual(R.suggestions('We need two more examples for the class.',R.config()),[]);
  assert.ok(R.suggestions('NH4+ and CO2-',R.config()).some(x=>x.replacement==='NH₄⁺'));
});
test('spoken letter names and near-miss compound names can be reviewed',()=>{
  const s=R.suggestions('H two ess oh four. Sodom chloride.',R.config());
  assert.ok(s.some(x=>x.replacement==='H₂SO₄'));
  assert.ok(s.some(x=>x.replacement==='sodium chloride'));
});
test('written formulas do not absorb the next word',()=>{
  const s=R.suggestions('H2O carbon dioxide is CO2.',R.config());
  assert.ok(s.some(x=>x.original==='H2O'&&x.replacement==='H₂O'));
  assert.ok(!s.some(x=>x.original==='H2O carbon'));
});
test('hybrid orbital context prevents molecular subscript formatting',()=>{
  const s=R.suggestions('The S P 3 hybridized orbital forms here.',R.config());
  assert.ok(s.some(x=>x.replacement==='sp³'));
  assert.ok(!s.some(x=>x.replacement==='SP₃'));
});
