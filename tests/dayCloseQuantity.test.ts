import test from 'node:test';
import assert from 'node:assert/strict';
import { closingUnitLabel, closingVariance, countInputFromBase, countToBase, displayClosingQty } from '../src/utils/dayCloseQuantity.ts';
const row = {unit:'kg',packageLabel:'Bag (25 kg)',baseUnitsPerPackage:25,expectedQty:100};
test('all stock quantities display as package count; actual count is converted back to base units',()=>{
  assert.equal(closingUnitLabel(row),'Bag (25 kg)');
  assert.equal(displayClosingQty(row,100),'4');
  assert.equal(displayClosingQty(row,125),'5');
  assert.equal(displayClosingQty(row,5),'0.2');
  assert.equal(displayClosingQty(row,-25),'-1');
  assert.equal(countToBase(row,'4'),100);
  assert.equal(closingVariance(row,'4'),0);
  assert.equal(closingVariance(row,'3'),-25);
  assert.equal(countToBase(row,'4.2'),105);
  assert.equal(countToBase(row,'0'),0);
  for (const value of ['',undefined,'-1','NaN','Infinity']) assert.equal(countToBase(row,value),undefined);
});
test('metric bottle conversions and reopened fractional quantities roundtrip without loss',()=>{
  const bottle={unit:'L',packageLabel:'Bottle (500 ml)',baseUnitsPerPackage:0.5};
  assert.equal(displayClosingQty(bottle,2),'4');
  assert.equal(countToBase(bottle,'4'),2);
  const bag={unit:'kg',packageLabel:'Bag (3 kg)',baseUnitsPerPackage:3};
  assert.equal(countToBase(bag,countInputFromBase(bag,1)),1);
});
test('old snapshots without a safe factor retain actual base units',()=>{
  const old={unit:'g'};
  assert.equal(closingUnitLabel(old),'g (package unknown)');
  assert.equal(displayClosingQty(old,1000),'1000');
  assert.equal(countToBase(old,'1000'),1000);
  const invalid={unit:'kg',packageLabel:'Bag',baseUnitsPerPackage:0};
  assert.equal(displayClosingQty(invalid,100),'100');
});
