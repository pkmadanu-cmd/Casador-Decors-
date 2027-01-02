import assert from 'node:assert/strict';
import fs from 'node:fs';
import {quotePlan,createOrder,recordOrder,recordUnit,readySteps,unitSteps,stageNumber,completedUnits,findCode,REF_FIELDS,TRACK_A,TRACK_B,defaultPolish} from './workflow.mjs';
import {encode128,decodeLine,decodeImage} from './barcode.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('./excel-data.json',import.meta.url)));
const q=seed.quotes.find(q=>q.items.some(i=>i.type==='SET'));
let plan=quotePlan(q,seed.masterRows);plan[0].framePolish=true;plan[0].doorPolish=false;
let o=createOrder(q,plan,'Sales tester');const original=JSON.stringify(q);assert.equal(o.version,1);assert.equal(o.units.length,plan.reduce((n,r)=>n+r.count*r.kinds.length,0));
assert.equal(new Set(o.units.map(u=>u.code)).size,o.units.length);
assert.deepEqual(readySteps(o).sort(),['call','measure','procure'].sort());
assert.throws(()=>recordOrder(o,'handover',{actor:'Test',reference:'X'}));
assert.throws(()=>recordUnit(o,o.units[0].code,'START',{actor:'Test'}));
assert.equal(defaultPolish({config:{frame:{polish:'WITHOUT POLISH',finish:'FRENCH POLISH'}}},'FRAME'),false);
const staff={actor:'Tester',reference:'REF-1',notes:'Test'};
const orderStep=(k,extra={})=>{o=recordOrder(o,k,{...staff,...extra})};
for(const k of TRACK_B.slice(0,4))orderStep(k);
orderStep('outsource',{choice:'YES'});
assert(readySteps(o).includes('outPO'));orderStep('outPO');
for(const k of TRACK_A)orderStep(k);
orderStep('call');assert(readySteps(o).includes('handover'));orderStep('handover');assert.equal(stageNumber(o),3);
assert.throws(()=>recordOrder(o,'dispatch',staff));
for(const unit of o.units){
 const code=unit.code,steps=unitSteps(unit);
 for(let i=0;i<steps.length;i++){
  assert.throws(()=>recordUnit(o,code,'COMPLETE',staff));
  o=recordUnit(o,code,'START',staff);
  if(steps[i]==='qc'&&code===o.units[0].code){
   const rework=steps[i-1];o=recordUnit(o,code,'COMPLETE',{...staff,result:'FAIL',rework});
   assert.equal(o.units.find(u=>u.code===code).index,i-1);
   o=recordUnit(o,code,'START',staff);o=recordUnit(o,code,'COMPLETE',staff);
   o=recordUnit(o,code,'START',staff);
  }
  o=recordUnit(o,code,'COMPLETE',{...staff,result:'PASS'});
 }
}
assert.equal(completedUnits(o),o.units.length);assert.equal(stageNumber(o),4);
orderStep('dispatch');orderStep('invoice');assert.throws(()=>recordOrder(o,'report',{...staff,reportStatus:'PENDING'}));orderStep('report',{reportStatus:'GENERATED'});
orderStep('install',{target:'BOTH'});assert.throws(()=>recordOrder(o,'signoff',{...staff,supervisor:'A'}));orderStep('signoff',{supervisor:'A',engineer:'B'});orderStep('payment');orderStep('complete');assert.equal(stageNumber(o),6);assert.deepEqual(readySteps(o),[]);assert.equal(JSON.stringify(q),original);
for(const code of [o.code,...o.units.map(u=>u.code)]){
 const pattern=encode128(code),line=Array(36).fill(255);for(const [idx,n] of [...pattern].entries())line.push(...Array(Number(n)*3).fill(idx%2?255:0));line.push(...Array(36).fill(255));
 assert.equal(decodeLine(line),code);assert.equal(decodeLine([...line].reverse()),code);
 const pixels=new Uint8ClampedArray(line.length*40*4);for(let y=0;y<40;y++)for(let x=0;x<line.length;x++){let j=(y*line.length+x)*4;pixels[j]=pixels[j+1]=pixels[j+2]=line[x];pixels[j+3]=255}
 assert.equal(decodeImage({width:line.length,height:40,data:pixels}),code);assert(findCode([o],code));
}
console.log('PASS: quote-to-work order snapshot, independent parallel preparation, outsource PO, conditional polishing, distinct piece labels, blocked premature actions, QC rework, dispatch, invoice, dual sign-off, payment, completion, barcode encode/decode and reverse scan.');
