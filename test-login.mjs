import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DataStore,withDeadline,loginError} from './store.mjs';
import {createLoginUI} from './login-ui.mjs';
const seed={masterRows:[],quotes:[],customers:[],settings:{}};
const never=()=>new Promise(()=>{});
const doc=value=>({exists:()=>value!==undefined,data:()=>value});
const empty={docs:[],metadata:{fromCache:false}};
// Firebase simulation: explicit credentials may authenticate the same UID twice
// without emitting a listener event. The client must verify rights both times.
function mock({mode='sales',member={active:true,role:'admin'},profile={companyId:'casador'},authUser=null,initialHang=false}={}){
 const events=[],statuses=[],state={member,profile,hang:null,authCalls:0,readPaths:[]};
 const auth={currentUser:authUser};
 let observer;
 const emit=user=>{auth.currentUser=user;observer?.(user)};
 const authSdk={getAuth:()=>auth,onAuthStateChanged:(_a,fn)=>{observer=fn;if(!initialHang)queueMicrotask(()=>fn(auth.currentUser));return()=>{observer=null}},signInWithEmailAndPassword:async(_a,email,pwd)=>{
  state.authCalls++;
  if(state.hang==='auth')return never();
  if(state.credentialError)throw Object.assign(Error('raw Firebase error'),{code:state.credentialError});
  const user={uid:'UID123',email};const changed=auth.currentUser?.uid!==user.uid;
  auth.currentUser=user;if(changed)observer?.(user);return {user}
 },signOut:async()=>emit(null)};
 const dbSdk={getFirestore:()=>({}),doc:(_db,...p)=>p,collection:(_db,...p)=>p,query:p=>p,where:()=>{},
  getDocFromServer:async p=>{
   state.readPaths.push(p.join('/'));
   if(p.includes('members')){if(state.hang==='member')return never();return doc(state.member)}
   if(p.includes('access')){if(state.hang==='profile')return never();return doc(state.profile)}
   throw Error('Unexpected read: '+p.join('/'))
  },
  getDocsFromServer:async p=>{state.readPaths.push(p.join('/'));if(state.hang==='load')return never();if(state.readError)throw Object.assign(Error('raw Firebase failure'),{code:state.readError});return empty},
  onSnapshot:()=>()=>{}};
 const store=new DataStore(seed,(user,error)=>events.push({user,error}),mode);
 store.authTimeoutMs=25;store.onAuthStatus=(kind,message)=>statuses.push({kind,message});
 return {store,state,auth,events,statuses,load:async()=>[{initializeApp:()=>({})},authSdk,dbSdk],emit}
}
{
 const m=mock();await m.store.init(m.load);assert.equal(m.store.authReady,true);assert.equal(m.events.at(-1).user,null);
 await m.store.login('sales@example.test','example');assert.equal(m.events.at(-1).user.uid,'UID123');assert(m.statuses.some(v=>v.message.includes('Checking office permissions')));assert(m.statuses.some(v=>v.message.includes('Loading quotations')));
 await m.store.logout();assert.equal(m.store.uid,null);assert.equal(m.events.at(-1).user,null)
}
{
 const m=mock({member:undefined});m.state.member=undefined;await m.store.init(m.load);
 await m.store.login('sales@example.test','example');
 assert.equal(m.events.at(-1).user,null);assert.match(m.events.at(-1).error.message,/companies\/casador\/members\/UID123/);assert.equal(m.store.uid,null);
 m.state.member={active:true,role:'admin'};await m.store.login('sales@example.test','example');
 assert.equal(m.events.at(-1).user.uid,'UID123');assert.equal(m.state.authCalls,2)
}
{
 const m=mock();m.state.profile=undefined;await m.store.init(m.load);await m.store.login('sales@example.test','example');
 assert.match(m.events.at(-1).error.message,/users\/UID123\/access\/profile/);
 m.state.profile={companyId:'casador'};await m.store.login('sales@example.test','example');assert.equal(m.events.at(-1).user.uid,'UID123')
}
{
 const m=mock({member:{active:true,role:'worker'}});await m.store.init(m.load);await m.store.login('worker@example.test','example');
 assert.match(m.events.at(-1).error.message,/cannot open Quotation Workspace/);
 assert(!m.state.readPaths.some(p=>p.includes('quoteMakerData')));
 const w=mock({mode:'workshop',member:{active:true,role:'worker'}});await w.store.init(w.load);await w.store.login('worker@example.test','example');assert.equal(w.events.at(-1).user.uid,'UID123');assert.deepEqual(w.state.readPaths,['companies/casador/members/UID123'])
}
for(const stage of ['member','profile','load']){
 const m=mock();await m.store.init(m.load);m.state.hang=stage;await m.store.login('sales@example.test','example');
 assert.match(m.events.at(-1).error.message,/Cloud Firestore timed out/);assert.equal(m.store.uid,null);assert.equal(m.store.authBlocked,false);assert.equal(m.store.authBusy,false);
 m.state.hang=null;await m.store.login('sales@example.test','example');assert.equal(m.events.at(-1).user.uid,'UID123')
}
{
 const m=mock();await m.store.init(m.load);m.state.hang='auth';await m.store.login('sales@example.test','example');
 assert.match(m.events.at(-1).error.message,/Authentication did not respond/);assert.equal(m.store.authBlocked,true);
 m.emit({uid:'LATE'});assert.equal(m.store.uid,null);await assert.rejects(()=>m.store.login('sales@example.test','example'),/not ready/);
}
{
 const m=mock({initialHang:true});await assert.rejects(()=>m.store.init(m.load),/Authentication did not respond/);
 assert.equal(m.store.authBlocked,true)
}
{
 const m=mock();await assert.rejects(()=>m.store.init(()=>never()),/SDK did not load/);
 assert.equal(m.store.authBlocked,true)
}
{
 const m=mock();await m.store.init(m.load);m.state.credentialError='auth/invalid-credential';await m.store.login('bad@example.test','example');assert.match(m.events.at(-1).error.message,/Email or password is incorrect/);
 m.state.credentialError=null;m.state.readError='permission-denied';await m.store.login('sales@example.test','example');assert.match(m.events.at(-1).error.message,/loading quotation data/);assert.equal(m.store.uid,null);
}
{
 const m=mock({mode:'workshop'});await m.store.init(m.load);await m.store.login('supervisor@example.test','example');assert.equal(m.events.at(-1).user.uid,'UID123');assert(m.state.readPaths.some(p=>p.endsWith('/jobCards')))
}
assert.equal(loginError({code:'auth/network-request-failed'}).message.includes('Cannot reach Firebase'),true);
await assert.rejects(()=>withDeadline(never(),5,'timeout'),/timeout/);
// Minimal DOM simulation exercising the actual shared login control.
const elements={};
function make(id){return elements[id]??=( {value:'',checked:false,type:id==='loginPassword'?'password':'',hidden:false,disabled:false,textContent:'',events:{},setAttribute(){},classList:{toggle(){}},addEventListener(event,fn){this.events[event]=fn}})}
const fake={getElementById:make};
let entered;
const ui=createLoginUI(()=>({auth:{currentUser:null},login:async(e,p)=>{entered=[e,p];ui.status('ready')}}),fake);
ui.status('ready');make('loginEmail').value='user@example.test';make('loginPassword').value='example';make('showPassword').checked=true;make('showPassword').events.change();assert.equal(make('loginPassword').type,'text');
make('showPassword').checked=false;make('showPassword').events.change();assert.equal(make('loginPassword').type,'password');
await make('loginForm').events.submit({preventDefault(){}});assert.deepEqual(entered,['user@example.test','example']);assert.equal(make('loginPassword').value,'');assert.equal(make('loginPassword').type,'password');assert.equal(make('loginSubmit').disabled,false);
for(const file of ['index.html','workshop/index.html']){const h=fs.readFileSync(new URL(file,import.meta.url),'utf8');assert(h.includes('id="showPassword" type="checkbox"'));assert(h.includes('id="loginReload"'));assert(h.includes('id="loginSubmit"'))}
for(const file of ['store.mjs','login-ui.mjs'])assert.equal(fs.readFileSync(new URL(file,import.meta.url),'utf8'),fs.readFileSync(new URL('workshop/'+file,import.meta.url),'utf8'));
console.log('PASS: both login paths, first sign-in, same-user retry, missing membership/profile, worker role separation, bounded SDK/auth/Firestore waits, late auth rejection, credential and rules errors, supervisor access, password checkbox toggle and reset.');
