import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DataStore} from './store.mjs';
import {quotePlan,createOrder,recordOrder,readySteps,unitSteps,completedUnits} from './workflow.mjs';
import {makeJob,recordJob,projectOrder,stripProjection,isSales,isManager,isWorker,jobCanRead} from './job-access.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('./excel-data.json',import.meta.url)));
const q=seed.quotes.find(q=>q.items.some(i=>i.type==='SET'));
const plan=quotePlan(q,seed.masterRows);
let order=createOrder(q,plan,'Admin','SALES_UID');
const fields={actor:'Supervisor',reference:'REF',choice:'NO'};
for(const k of ['call','procure','season','rawPO','measure','digital','sheet','labels','outsource','handover'])order=recordOrder(order,k,fields);
assert(order.units.length>1);
let job=makeJob(order,order.units[0],['WORKER_A']);
let other=makeJob(order,order.units[1],['WORKER_B']);
const forbidden=['customer','project','siteAddress','quotationId','quotationNo','description','price','rate','totals','units','createdBy'];
for(const key of forbidden)assert(!(key in job),'Unexpected private key: '+key);
assert(!JSON.stringify(job).includes('"'+q.customerName+'"'));
assert(jobCanRead(job,'WORKER_A'));assert(!jobCanRead(job,'WORKER_B'));assert(!jobCanRead(other,'WORKER_A'));
assert(isSales('sales')&&!isSales('operator'));assert(isManager('supervisor')&&!isManager('operator'));assert(isWorker('worker'));
assert.throws(()=>recordJob(job,'COMPLETE',{actor:'A'},'WORKER_A'));
job=recordJob(job,'START',{actor:'A'},'WORKER_A');assert(job.started);
job=recordJob(job,'COMPLETE',{actor:'A'},'WORKER_A');assert.equal(job.index,1);assert.equal(job.history[0].authUid,'WORKER_A');
let projected=projectOrder(order,{[job.code]:job,[other.code]:other});
assert.equal(projected.units[0].index,1);assert.equal(projected.units[0].jobVersion,job.version);assert.equal(projected.history.filter(h=>h.jobEvent).length,2);
let stored=stripProjection(projected);assert.equal(stored.history.length,order.history.length);assert(!('jobVersion' in stored.units[0]));assert.equal(stored.units[0].index,1);
assert(!readySteps(projected).includes('dispatch'));
for(let i=1;i<job.steps.length;i++){job=recordJob(job,'START',{actor:'A'},'WORKER_A');if(job.steps[i]==='qc'){job=recordJob(job,'COMPLETE',{actor:'A',result:'FAIL',notes:'Surface issue',rework:job.steps[i-1]},'WORKER_A');assert.equal(job.index,i-1);job=recordJob(job,'START',{actor:'A'},'WORKER_A');job=recordJob(job,'COMPLETE',{actor:'A'},'WORKER_A');job=recordJob(job,'START',{actor:'A'},'WORKER_A')}job=recordJob(job,'COMPLETE',{actor:'A',result:'PASS'},'WORKER_A')}
assert.equal(job.index,job.steps.length);assert.equal(completedUnits(projectOrder(order,{[job.code]:job})),1);
const revoked=makeJob(order,order.units[0],[],job);assert(!jobCanRead(revoked,'WORKER_A'));assert.equal(revoked.index,job.index);assert.equal(revoked.history.length,job.history.length);
// Simulate SDK boundary: a worker performs only a direct exact job document GET,
// and role enforcement additionally prevents collection read/update functions.
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const workerStore=new DataStore({masterRows:[],quotes:[],customers:[],settings:{}},()=>{},'workshop');
workerStore.cloud=true;workerStore.uid='WORKER_A';workerStore.role='operator';workerStore.companyId='casador';workerStore.auth={currentUser:{email:'worker@example.test'}};
const docs={[job.code]:job,[other.code]:other};const calls=[];
workerStore.sdk={
 doc(_db,...path){calls.push(['ref',...path]);return path},
 async getDocFromServer(path){calls.push(['get',...path]);const value=docs[path.at(-1)];if(!jobCanRead(value,workerStore.uid))throw Error('permission-denied');return {exists:()=>true,data:()=>value}},
 async getDocs(){throw Error('Unexpected collection read')},
};
assert.equal((await workerStore.getAssignedJob(job.code)).code,job.code);
await assert.rejects(()=>workerStore.getAssignedJob(other.code),/unavailable or not assigned/);
await assert.rejects(()=>workerStore.getAssignedJob(order.code),/unavailable or not assigned/);
await assert.rejects(()=>workerStore.refreshOrders(),/cannot browse/);
await assert.rejects(()=>workerStore.saveOrder(order,order.version-1),/authorized/);
assert.deepEqual(workerStore.orders,[]);
assert(calls.every(c=>c[1]==='companies'&&c[2]==='casador'&&c[3]==='jobCards'));
const rules=fs.readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
assert(rules.includes('allow list: if manager(company);'));
assert(rules.includes('request.auth.uid in resource.data.assignedUids'));
assert(rules.includes("b.diff(a).affectedKeys().hasOnly(['version','index','started','history'])"));
assert(rules.includes('allow read, write: if quoteAccess(uid)'));
assert(!fs.existsSync(new URL('./workshop/excel-data.json',import.meta.url)));
assert(!fs.existsSync(new URL('./workshop/app.mjs',import.meta.url)));
let html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');assert(!html.includes('data-page="factory"'));assert(!html.includes('data-page="scanner"'));
console.log('PASS: separate office/worker files, role guards, sanitized card, exact GET only, denied other barcode and order-list access (simulated SDK), assignment/revocation, worker stage rules, QC rework, manager progress projection, no duplicate job events.');
