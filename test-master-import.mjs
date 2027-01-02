import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {parseMasterFile,planImport} from './master-import.mjs';
import {DataStore} from './store.mjs';
import {fixingInfo,generalFixId,estimate,calculateTotals} from './engine.mjs';
globalThis.window=globalThis;const require=createRequire(import.meta.url);require('./vendor/xml-js.min.js');
const seed=JSON.parse(fs.readFileSync(new URL('./excel-data.json',import.meta.url),'utf8'));
const local=new Map();globalThis.localStorage={getItem(k){return local.get(k)||null},setItem(k,v){local.set(k,v)}};
const base=seed.masterRows;
let id=0;const nextId=()=>String(++id);
function csv(rows){
 const keys=[...new Set(rows.flatMap(Object.keys))];const esc=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 return '\uFEFF'+keys.map(esc).join(',')+'\r\n'+rows.map(r=>keys.map(k=>esc(r[k])).join(',')).join('\r\n');
}
let parsed=await parseMasterFile(new File([csv(base)],'master-data.csv'));
assert.equal(parsed.records.length,923);
let initial=planImport(base,parsed.records,'MERGE',nextId);assert.deepEqual(initial.counts,{add:0,update:0,remove:0,unchanged:923});
if(process.argv[2]){
 parsed=await parseMasterFile(new File([fs.readFileSync(process.argv[2])],'master.xlsx'));assert.equal(parsed.records.length,923);
 initial=planImport(base,parsed.records,'MERGE',nextId);assert.deepEqual(initial.counts,{add:0,update:0,remove:0,unchanged:923});console.log('PASS: actual Excel workbook parsed; 923 rows, zero changes to original catalog.');
}
const fx=base.find(r=>r.master_id==='FX001'),changed={...fx,final_rate:2200,purchase_rate:2200};
const newFix={master_id:'FX999',master_type:'FIXING RATE',category:'FRAME',option:'SPECIAL INSTALLATION',purchase_rate:750,final_rate:750,rate_basis:'FIXED',status:'ACTIVE'};
const partial=await parseMasterFile(new File([csv([changed,newFix])],'fixing-update.csv'));
const merge=planImport(base,partial.records,'MERGE',nextId);
assert.equal(merge.counts.update,1);assert.equal(merge.counts.add,1);assert.equal(merge.counts.remove,0);assert.equal(merge.rows.length,924);assert.equal(merge.rows.find(r=>r.master_id==='FX001').id,fx.id);
const partialReplace=planImport(base,partial.records,'REPLACE',nextId);assert.ok(partialReplace.incomplete.includes('FRAME RATE'));
const full=base.filter(r=>r.master_id!=='FX107').map(r=>r.master_id==='FX001'?changed:r);
const replacement=planImport(base,full,'REPLACE',nextId);assert.equal(replacement.counts.remove,1);assert.equal(replacement.counts.update,1);assert.equal(replacement.incomplete.length,0);
let store=new DataStore(seed,()=>{},'sales',{enabled:false});
await store.save('quotes','TEST',{id:'TEST',no:'TEST',totals:{grand:456.78},items:[{id:'I1',fixing:1800,amount:4180}]});
await store.save('customers','TEST-CUST',{id:'TEST-CUST',customer_name:'Test customer'});
const savedQuotes=JSON.stringify(store.quotes),savedCustomers=JSON.stringify(store.customers),savedSettings=JSON.stringify(store.settings);
await store.replaceMasterCatalog(merge.rows);
store=new DataStore(seed,()=>{},'sales',{enabled:false});
assert.equal(store.masters.length,924);assert.equal(fixingInfo(store.masters,generalFixId(store.masters,'SET')).rate,2200);
assert.equal(JSON.stringify(store.quotes),savedQuotes);assert.equal(JSON.stringify(store.customers),savedCustomers);assert.equal(JSON.stringify(store.settings),savedSettings);
const item={type:'SET',height:2100,heightUnit:'MM',width:1000,widthUnit:'MM',qty:2,fixingId:fx.id,fixingSource:'MASTER',priceMode:'MANUAL',manualBasic:10000,marginEnabled:false,frame:{},door:{}};
const old=estimate(item,base),now=estimate(item,store.masters);assert.equal(old.fixing,1800);assert.equal(now.fixing,2200);assert.equal(now.amount-old.amount,800);
const blank={...changed,purchase_rate:undefined,final_rate:undefined},zero={...changed,purchase_rate:0,final_rate:0};
assert.equal(fixingInfo(planImport(base,[blank],'MERGE',nextId).rows,fx.id).rate,null);
assert.equal(fixingInfo(planImport(base,[zero],'MERGE',nextId).rows,fx.id).rate,0);
await assert.rejects(()=>parseMasterFile(new File(['master_type,category,option,final_rate\nFIXING RATE,,SET,-100'],'bad.csv')),/numeric/);
await assert.rejects(()=>parseMasterFile(new File(['master_type,category,option\nFRAME RATE,FRAME RATE,TEST'],'bad.csv')),/needs wood material/);
await assert.rejects(()=>parseMasterFile(new File(['customer_name,address\nTest,Test address'],'not-master.csv')),/MASTER TYPE/);
console.log('PASS: CSV round-trip, update/add/replace planning, partial replacement protection, stable row IDs, persisted new master rates, saved quote/customer/settings survival, future quotation fixing calculations, blank/zero and invalid input validation.');
