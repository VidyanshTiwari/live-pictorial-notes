import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/chemistry-check.js';
test('parse nested formulas, hydrates and charges',()=>{
  assert.deepEqual(ChemistryCheck.formula('Ca(OH)₂').atoms,{Ca:1,O:2,H:2});
  assert.deepEqual(ChemistryCheck.formula('CuSO₄·5H₂O').atoms,{Cu:1,S:1,O:9,H:10});
  assert.deepEqual(ChemistryCheck.formula('SO₄²⁻'),{atoms:{S:1,O:4},charge:-2});
  assert.throws(()=>ChemistryCheck.formula('Fe3+'),/Ambiguous/);
  assert.throws(()=>ChemistryCheck.formula('Xx2'));
});
test('check conservation without modifying the equation',()=>{
  assert.equal(ChemistryCheck.equation('2H₂ + O₂ → 2H₂O').status,'balanced');
  assert.equal(ChemistryCheck.equation('H₂ + O₂ → H₂O').status,'unbalanced');
  assert.equal(ChemistryCheck.equation('Ag⁺ + Cl⁻ → AgCl').status,'balanced');
  assert.equal(ChemistryCheck.equation('H2+O2->H2O').status,'review');
  assert.equal(ChemistryCheck.equation('x = y'),null);
});
