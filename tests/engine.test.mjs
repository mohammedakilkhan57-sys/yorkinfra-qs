import test from 'node:test'; import assert from 'node:assert';
import {polygonArea,areaWithDeductions,boqLine,rateBuildUp,totals,revisionDiff,sqftToSqm,carbon} from '../src/lib/engine/index.mjs';
test('area deductions',()=>{assert.equal(polygonArea([[0,0],[10,0],[10,10],[0,10]]),100);assert.equal(areaWithDeductions(100,[12,8]),80)});
test('conversion',()=>assert.ok(Math.abs(sqftToSqm(100)-9.290304)<1e-9));
test('waste rate gst',()=>{const l=boqLine({quantity:100,wastePct:5,rate:rateBuildUp({material:100,labour:50,overheadPct:10,profitPct:10})});assert.equal(l.quantity,105);assert.deepEqual(totals([l],18).total,22487.85)});
test('revision diff',()=>{const d=revisionDiff([{code:'A',quantity:10,rate:100}],[{code:'A',quantity:12,rate:100},{code:'B',quantity:1,rate:50}]);assert.equal(d[0].deltaCost,200);assert.equal(d[1].status,'added')});
test('carbon',()=>assert.equal(carbon([{quantity:10,ef:2.5}]),25));
