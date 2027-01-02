import assert from 'node:assert/strict';
import fs from 'node:fs';
import {group,rate,fixingInfo,generalFixId,estimate,calculateTotals,round,mm} from './engine.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('./excel-data.json',import.meta.url)));
assert.equal(seed.masterRows.length,923);assert.equal(seed.quotes.length,10);assert.equal(seed.quotes.flatMap(q=>q.items).length,29);
for(const q of seed.quotes){
 const out=calculateTotals(q.items,q);
 for(const k of ['subtotal','discount','taxable','cgst','sgst','igst','tax','roundOff','grand'])assert.equal(out[k],q.totals[k]||0,q.no+' '+k);
 for(const i of q.items){assert.equal(round(i.rate*i.qty),i.amount,q.no+' item amount');assert.equal(round(i.basic+i.fixing),i.rate,q.no+' rate')}
}
const rows=seed.masterRows, fx=generalFixId(rows,'SET'),frameFX=generalFixId(rows,'FRAME');
assert.equal(fixingInfo(rows,fx).rate,1800);assert.equal(fixingInfo(rows,frameFX).rate,null);assert.equal(group(rows,'FIXING RATE').length,10);
const frameRow=group(rows,'FRAME RATE').find(r=>rate(r)!==null);
const front=group(rows,'ARCHITRAVE RATE').find(r=>r.position==='FRONT');
const core=group(rows,'DOOR CORE RATE').find(r=>rate(r)!==null);
const veneer=group(rows,'VENEER').find(r=>rate(r)!==null);
const lam=group(rows,'LAMINATE').find(r=>r.standard_frame_height===8&&r.standard_width===4);
const base={type:'FRAME',doorName:'MD',height:2100,heightUnit:'MM',width:900,widthUnit:'MM',qty:2,qtyUnit:'NOS',fixingId:fx,fixingSource:'MASTER',marginEnabled:true,marginPct:5,priceMode:'ESTIMATE',overrides:{},frame:{wood:frameRow.wood_material,sh:100,shUnit:'MM',st:60,stUnit:'MM',rebate:12,config:'WITH THRESHOLD',polish:'WITH POLISH',finish:'PU',rateId:frameRow.id,frontArchId:front.id,rearArchId:'',primer:true,transportation:true,packing:true},door:{coreId:core.id,leafType:'AUTO',face:'BOTH SIDE VENEER',veneerId:veneer.id,doubleCore:true,doorFinalMargin:20,charges:[]}};
let a=estimate(base,rows);assert.equal(a.issues.length,0,JSON.stringify(a.issues));assert.ok(a.frameTotal>0&&a.archTotal>0&&a.doorTotal===0);
assert.equal(a.fixing,1800);assert.equal(a.amount,round(a.totalRate*2));assert.equal(a.basic,round(a.basicBefore+a.margin));
assert.ok(Math.abs(a.frameRft-(2*2100+2*900)/304.8)<.001);
let b=estimate({...base,type:'SET'},rows);assert.equal(b.issues.length,0,JSON.stringify(b.issues));assert.ok(b.doorTotal>0&&b.frameTotal>0&&b.doorW<900&&b.doorH<2100);
let c=estimate({...base,type:'DOOR/SHUTTER',door:{...base.door,face:'BOTH SIDE LAMINATE',laminateId:lam.id,laminateFinalMargin:20}},rows);
assert.equal(c.issues.length,0,JSON.stringify(c.issues));assert.ok(c.laminateTotal>0&&c.frameTotal===0&&c.doorTotal>0);
let d=estimate({...base,fixingId:frameFX},rows);assert.equal(d.fixing,null);assert.ok(d.issues.some(x=>x.includes('Fixing rate')));
let e=estimate({...base,fixingId:frameFX,fixingSource:'MANUAL',manualFixing:0,priceMode:'MANUAL',manualBasic:1000,marginEnabled:false},rows);assert.equal(e.amount,2000);assert.equal(e.fixing,0);
let f=estimate({...base,overrides:{frameWood:0}},rows);assert.ok(f.frameTotal<a.frameTotal);assert.equal(f.lines.find(l=>l.key==='frameWood').applied,0);
let g=calculateTotals([{amount:1000}],{gstType:'CGST/SGST',gstRate:18,discountType:'PERCENT',discountValue:10,taxPortionType:'FULL',roundMode:'AUTO'});assert.equal(g.grand,1062);assert.equal(g.cgst,81);assert.equal(g.sgst,81);
assert.equal(mm(1,'FEET'),304.8);
console.log('PASS: 923 master rows, all 10 imported totals and 29 saved item amounts, new FRAME, SET and DOOR calculations, fixing blank/zero/manual, overrides, quantities, GST and discount.');
