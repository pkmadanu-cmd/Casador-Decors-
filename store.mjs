import {isSales,isManager,isWorker,normalizeAssignments,makeJob,recordJob,projectOrder,stripProjection} from './job-access.mjs';
import {firebaseSettings} from './firebase-config.js';
const LOCAL_KEY='casador-quotation-v2-overrides';
const names=['masters','customers','quotes','settings','counters'];
const ORDER_KEY='casador-workshop-orders-v1';
const empty=()=>Object.fromEntries(names.map(n=>[n,{}]));
// Bound network waits without treating a timeout as a successful sign-in.
export function withDeadline(promise,ms,message){
 let timer;
 return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{
  timer=setTimeout(()=>{const e=Error(message);e.code='casador/timeout';reject(e)},ms)
 })]).finally(()=>clearTimeout(timer))
}
export function loginError(error,phase=''){
 const code=String(error?.code||'');
 const messages={
  'auth/operation-not-allowed':'Email/Password sign-in is disabled. Enable it in Firebase Authentication → Sign-in method.',
  'auth/invalid-credential':'Email or password is incorrect. Check Authentication → Users and try again.',
  'auth/invalid-login-credentials':'Email or password is incorrect. Check Authentication → Users and try again.',
  'auth/wrong-password':'Email or password is incorrect. Please try again.',
  'auth/user-not-found':'Email or password is incorrect. Check Authentication → Users.',
  'auth/invalid-email':'Enter a valid email address.',
  'auth/user-disabled':'This Firebase Authentication account is disabled. Contact your administrator.',
  'auth/too-many-requests':'Too many attempts. Wait a few minutes before trying again.',
  'auth/network-request-failed':'Cannot reach Firebase Authentication. Check internet, firewall, VPN and browser settings, then try again.',
  'auth/invalid-api-key':'The Firebase API key is invalid. Verify the Web App configuration.',
  'auth/app-not-authorized':'This app is not authorized by the Firebase API key restrictions. Ask your Firebase project administrator to review them.',
  'auth/unauthorized-domain':'This domain is not authorized in Firebase Authentication settings.',
  'auth/configuration-not-found':'Firebase Authentication is not configured for this project. Enable Email/Password in the Firebase Console.',
  'permission-denied':'Firebase refused access'+(phase?' while '+phase:'')+'. Verify the staff UID, membership, office profile (for sales/admin) and published firestore.rules.',
  'firestore/permission-denied':'Firebase refused access'+(phase?' while '+phase:'')+'. Verify the staff UID, membership, office profile (for sales/admin) and published firestore.rules.',
  'unavailable':'Cloud Firestore is unavailable'+(phase?' while '+phase:'')+'. Check internet and confirm the default Firestore database exists.',
  'firestore/unavailable':'Cloud Firestore is unavailable'+(phase?' while '+phase:'')+'. Check internet and confirm the default Firestore database exists.'
 };
 const result=Error(messages[code]||error?.message||'Unable to sign in. Check your Firebase setup.');
 result.code=code;return result
}
export class DataStore {
 constructor(seed,onChange,mode='sales',settings=firebaseSettings){
  this.firebaseSettings=settings;this.authReady=false;this.authBusy=false;this.authBlocked=false;this.onAuthStatus=()=>{};this.authTimeoutMs=15000;this.lastObservedUid=undefined;
  this.seed=seed;this.onChange=onChange;this.mode=mode;this.role='local';this.member=null;this.syncStatus='checking';this.feedStatus={};this.jobData={};this.jobWatch=null;this.authEpoch=0;this.cloud=Boolean(settings.enabled);this.overrides=empty();this.uid=null;this.sdk=null;this.masterBase=null;this.masterCatalogVersion=null;this.masterRevision=null;this.orderData={};this.orderWatch=null;this.orderListener=null;this.companyId=String(settings.workshopCompanyId||'').trim();
  if(!this.cloud){try{const raw=JSON.parse(localStorage.getItem(LOCAL_KEY)||'{}');for(const n of names)this.overrides[n]=raw[n]||{};}catch(e){console.warn('Local storage could not be read',e)}}
 }
 get orders(){return this.cloud&&this.mode==='workshop'&&isManager(this.role)?Object.values(this.orderData).map(o=>projectOrder(o,this.jobData)):Object.values(this.orderData)}
 get masters(){return this.merge('masters',this.masterBase||this.seed.masterRows)}
 get customers(){return this.merge('customers',this.seed.customers)}
 get quotes(){return this.merge('quotes',this.seed.quotes)}
 get settings(){return {...this.seed.settings,...(this.overrides.settings.company||{})}}
 merge(kind,seed){
  const map=new Map(seed.map(row=>[row.id,row]));
  for(const [id,row] of Object.entries(this.overrides[kind])){
   if(row===null)map.delete(id);else map.set(id,row)
  }
  return [...map.values()];
 }
 async init(loadSdk=()=>{
  const base='https://www.gstatic.com/firebasejs/10.12.2/';
  return Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')])
 }){
  if(!this.cloud){this.readLocalOrders();this.onChange(null);globalThis.addEventListener?.('storage',e=>{if(e.key===ORDER_KEY){this.readLocalOrders();this.orderListener?.()}});return;}
  this.onAuthStatus('busy','Connecting to Firebase…');
  const cfg=this.firebaseSettings.config;
  if(!this.companyId||!cfg?.projectId||!cfg?.apiKey||!cfg?.appId||Object.values(cfg).some(v=>String(v).includes('YOUR_')))throw Error('Firebase configuration is incomplete. Check firebase-config.js.');
  try{
   const [app,auth,db]=await withDeadline(loadSdk(),this.authTimeoutMs,'Firebase SDK did not load. Check internet and access to www.gstatic.com, then reload.');
   this.sdk={...auth,...db};this.auth=auth.getAuth(app.initializeApp(cfg));this.db=db.getFirestore();
   this.onAuthStatus('busy','Checking your previous sign-in session…');
   // Wait for the initial session event. Ignore duplicate notifications for an
   // explicit credential attempt; login() verifies the returned user itself.
   const initial=await withDeadline(new Promise((resolve,reject)=>{
    let first=true;
    this.authUnsubscribe=auth.onAuthStateChanged(this.auth,user=>{
     if(this.authBlocked)return;
     if(first){first=false;resolve(user);return}
     if(this.authBusy||(user?.uid||null)===this.lastObservedUid)return;
     void this.authorize(user)
    },reject)
   }),this.authTimeoutMs,'Firebase Authentication did not respond. Check internet, then reload.');
   this.authReady=true;
   await this.authorize(initial)
  }catch(error){
   this.authBlocked=true;this.authReady=false;this.authUnsubscribe?.();throw loginError(error)
  }
 }
 clearSession(){
  this.authEpoch++;
  this.orderWatch?.();this.jobWatch?.();this.orderWatch=null;this.jobWatch=null;
  this.orderData={};this.jobData={};this.uid=null;this.syncStatus='checking';this.feedStatus={};this.role='';this.member=null;
  this.overrides=empty();this.masterBase=null;this.masterCatalogVersion=null;this.masterRevision=null;
  return this.authEpoch
 }
 async authorize(user){
  if(this.authBlocked)return;
  this.lastObservedUid=user?.uid||null;
  const epoch=this.clearSession();
  if(!user){this.onChange(null);return}
  // Show progress, but never open a workspace before server-side checks succeed.
  this.uid=user.uid;
  let phase='checking staff membership';
  const step=async(promise,label)=>withDeadline(promise,this.authTimeoutMs,'Cloud Firestore timed out '+label+'. Check internet, confirm the default database exists and reload or retry.');
  try{
   this.onAuthStatus('busy','Password accepted. Checking staff membership…');
   const path='companies/'+this.companyId+'/members/'+user.uid;
   const snap=await step(this.sdk.getDocFromServer(this.sdk.doc(this.db,'companies',this.companyId,'members',user.uid)),'checking staff membership');
   if(epoch!==this.authEpoch)return;
   const member=snap.data();
   if(!snap.exists())throw Error('Staff membership is missing. In Firestore, create '+path+' with active (boolean) true, role and name.');
   if(member.active!==true)throw Error('Staff membership is not active. Set active (boolean) true at '+path+'.');
   this.member=member;this.role=member.role;
   if(this.mode==='sales'&&!isSales(this.role))throw Error('This role cannot open Quotation Workspace. Use an admin or sales account.');
   if(this.mode==='workshop'&&!isManager(this.role)&&!isWorker(this.role))throw Error('This role cannot open Order to Installation. Use an admin, supervisor or worker account.');
   if(this.mode==='sales'){
    phase='checking the office access profile';
    this.onAuthStatus('busy','Staff membership verified. Checking office permissions…');
    const access=await step(this.sdk.getDocFromServer(this.sdk.doc(this.db,'users',user.uid,'access','profile')),phase);
    if(epoch!==this.authEpoch)return;
    if(!access.exists()||access.data().companyId!==this.companyId)throw Error('Office access profile is missing or incorrect. Create users/'+user.uid+'/access/profile with companyId (string) '+this.companyId+'.');
    phase='loading quotation data';
    this.onAuthStatus('busy','Office access verified. Loading quotations and master data…');
    await step(this.loadCloud(),phase);
   }
   if(epoch!==this.authEpoch)return;
   if(!isWorker(this.role)){
    phase='loading work orders';
    this.onAuthStatus('busy','Loading work orders from Firebase…');
    await step(this.refreshOrders(),phase);
    if(epoch!==this.authEpoch)return;
    this.watchOrders()
   }
   if(epoch!==this.authEpoch)return;
   if(this.auth.currentUser?.uid!==user.uid)throw Error('Your sign-in session changed. Sign in again.');
   this.onChange(user);
  }catch(error){
   if(epoch!==this.authEpoch)return;
   this.clearSession();this.onChange(null,loginError(error,phase))
  }
 }
 path(kind,id){return ['users',this.uid,'quoteMakerData',kind,'entries',id]}
 col(kind){return this.sdk.collection(this.db,...this.path(kind,'').slice(0,-1))}
 async loadCloud(){
  const epoch=this.authEpoch;const arrays=await Promise.all(names.map(n=>this.sdk.getDocsFromServer(this.col(n))));
  if(epoch!==this.authEpoch)return;
  arrays.forEach((snap,i)=>{const kind=names[i];if(kind!=='masters'){for(const d of snap.docs){const v=d.data();this.overrides[kind][d.id]=v.deleted?null:v.value;}return;}
   const docs=new Map(snap.docs.map(d=>[d.id,d.data()])),manifest=docs.get('@catalog-active');
   this.masterRevision=docs.get('@catalog-revision')?.revision||null;
   if(manifest){
    if(!manifest.version||!Number.isInteger(manifest.parts)||manifest.parts<1||manifest.parts>250)throw Error('The Firebase master catalog manifest is invalid.');
    const base=[];for(let i=0;i<manifest.parts;i++){const part=docs.get('@catalog-'+manifest.version+'-'+i);if(!part||typeof part.payload!=='string')throw Error('The Firebase master catalog is incomplete. Please contact your administrator.');const data=JSON.parse(part.payload);if(!Array.isArray(data))throw Error('Invalid master catalog data.');base.push(...data);}
    if(base.length!==manifest.count||new Set(base.map(r=>r.id)).size!==base.length)throw Error('Master catalog count or identity validation failed.');
    this.masterBase=base;this.masterCatalogVersion=manifest.version;
    const prefix='@edit-'+manifest.version+'-';
    for(const [id,v] of docs)if(id.startsWith(prefix))this.overrides.masters[id.slice(prefix.length)]=v.deleted?null:v.value;
   }else{for(const [id,v] of docs)if(!id.startsWith('@'))this.overrides.masters[id]=v.deleted?null:v.value;}
  })
 }
 orderPath(id){return ['companies',this.companyId,'orders',id]}
 orderCol(){const col=this.sdk.collection(this.db,...this.orderPath('').slice(0,-1));return this.role==='sales'?this.sdk.query(col,this.sdk.where('sourceWorkspace','==',this.uid)):col}
 jobRef(code){return this.sdk.doc(this.db,'companies',this.companyId,'jobCards',code)}
 jobCol(){return this.sdk.collection(this.db,'companies',this.companyId,'jobCards')}
 readLocalOrders(){try{this.orderData=JSON.parse(localStorage.getItem(ORDER_KEY)||'{}')}catch{this.orderData={}}}
 async refreshOrders(){
  if(!this.cloud){this.readLocalOrders();return}
  if(!this.uid||isWorker(this.role))throw Error('This account cannot browse work orders.');
  const epoch=this.authEpoch;const snap=await this.sdk.getDocsFromServer(this.orderCol());if(epoch!==this.authEpoch)return;this.orderData=Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));
  if(this.mode==='workshop'&&isManager(this.role)){const js=await this.sdk.getDocsFromServer(this.jobCol());if(epoch!==this.authEpoch)return;this.jobData=Object.fromEntries(js.docs.map(d=>[d.id,d.data()]));}
 }
 watchOrders(){
  if(!this.cloud||isWorker(this.role))return;
  const epoch=this.authEpoch,manager=this.mode==='workshop'&&isManager(this.role);
  this.feedStatus={orders:'checking',...(manager?{jobs:'checking'}:{})};
  const update=(key,snapshot,error)=>{
   if(epoch!==this.authEpoch)return;
   this.feedStatus[key]=error?'error':snapshot.metadata.fromCache?'offline':'online';
   const states=Object.values(this.feedStatus);
   this.syncStatus=states.includes('error')?'error':states.includes('offline')?'offline':states.every(s=>s==='online')?'online':'checking';
   this.orderListener?.();
  };
  this.orderWatch=this.sdk.onSnapshot(this.orderCol(),{includeMetadataChanges:true},snap=>{if(epoch!==this.authEpoch)return;this.orderData=Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));update('orders',snap)},error=>{if(epoch!==this.authEpoch)return;this.orderData={};update('orders',null,error);console.error('Workshop sync:',error)});
  if(manager)this.jobWatch=this.sdk.onSnapshot(this.jobCol(),{includeMetadataChanges:true},snap=>{if(epoch!==this.authEpoch)return;this.jobData=Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));update('jobs',snap)},error=>{if(epoch!==this.authEpoch)return;this.jobData={};update('jobs',null,error);console.error('Job sync:',error)});
 }
 async saveOrder(order,expected){
  const payload=stripProjection(order);if(this.cloud&&this.uid){for(const h of payload.history)if(!h.authUid)h.authUid=this.uid;}if(new TextEncoder().encode(JSON.stringify(payload)).length>700000)throw Error('Work order record exceeds the storage limit. Export the history and contact the administrator.');
  if(payload.version!==expected+1)throw Error('Invalid work order revision.');
  if(this.cloud){
   if(!this.uid||isWorker(this.role))throw Error('Please sign in with an authorized office or supervisor account.');
   const ref=this.sdk.doc(this.db,...this.orderPath(order.id));
   await this.sdk.runTransaction(this.db,async tx=>{
    const snap=await tx.get(ref);if((snap.exists()?snap.data().version:0)!==expected)throw Error('This order changed on another device. Refresh and try again.');
    // A concurrent worker update or assignment must never be overwritten by a
    // manager's stale screen, including the final QC check before dispatch.
    if(expected>0&&order.stages.handover&&this.mode==='workshop'){
     const docs=await Promise.all(order.units.map(u=>tx.get(this.jobRef(u.code))));
     for(let i=0;i<docs.length;i++)if((docs[i].exists()?docs[i].data().version:0)!==(order.units[i].jobVersion||0))throw Error('A component changed while you were editing. Refresh and try again.');
    }
    tx.set(ref,payload);
   });
   this.orderData[order.id]=payload;
  }else{
   this.readLocalOrders();if((this.orderData[order.id]?.version||0)!==expected)throw Error('This order changed. Refresh and try again.');
   const next={...this.orderData,[order.id]:payload};localStorage.setItem(ORDER_KEY,JSON.stringify(next));this.orderData=next;
  }
 }
 async getAssignedJob(code){
  if(!this.cloud||!this.uid||!isWorker(this.role))throw Error('Worker access requires a signed-in company account.');
  code=String(code||'').trim().toUpperCase();
  if(!/^WO-[A-Z0-9-]{3,85}$/.test(code))throw Error('Scan a valid physical component barcode.');
  // Only an exact document GET. No order query, job collection listing, or
  // quotation fetch is made from the operator interface.
  try{const snap=await this.sdk.getDocFromServer(this.jobRef(code));if(!snap.exists())throw Error('Not assigned');return snap.data()}catch{throw Error('This barcode is unavailable or not assigned to your account. Contact your supervisor.')}
 }
 async saveJobProgress(code,expected,action,data){
  if(!this.cloud||!this.uid||!(isWorker(this.role)||isManager(this.role)))throw Error('Sign in to the workshop.');
  const ref=this.jobRef(code);const uid=this.uid,actor=this.member?.name||this.auth.currentUser?.displayName||this.auth.currentUser?.email||uid;
  const result=await this.sdk.runTransaction(this.db,async tx=>{
   const snapshot=await tx.get(ref);if(!snapshot.exists())throw Error('Job unavailable.');
   const job=snapshot.data();if(job.version!==expected)throw Error('Job changed. Scan again before recording.');
   if(isWorker(this.role)&&!job.assignedUids.includes(uid))throw Error('Job unavailable or no longer assigned.');
   const next=recordJob(job,action,{...data,actor:isWorker(this.role)?actor:data.actor||actor},uid);
   tx.set(ref,next);return next;
  });
  if(isManager(this.role))this.jobData[code]=result;
  return result;
 }
 async listWorkers(){
  if(!this.cloud||this.mode!=='workshop'||!isManager(this.role))throw Error('Worker assignment requires a Firebase supervisor account.');
  const snap=await this.sdk.getDocs(this.sdk.collection(this.db,'companies',this.companyId,'members'));
  return snap.docs.filter(d=>d.data().active===true&&isWorker(d.data().role)).map(d=>({id:d.id,name:String(d.data().name||d.data().email||d.id)})).sort((a,b)=>a.name.localeCompare(b.name));
 }
 async assignJobs(orderId,codes,uids){
  if(!this.cloud||this.mode!=='workshop'||!isManager(this.role))throw Error('Worker assignment requires a Firebase supervisor account.');
  const assigned=normalizeAssignments(uids),available=await this.listWorkers();if(assigned.some(uid=>!available.some(x=>x.id===uid)))throw Error('Only active worker accounts may be assigned.');
  const unique=[...new Set(codes)];if(!unique.length||unique.length>150)throw Error('Select valid physical components.');
  const result=await this.sdk.runTransaction(this.db,async tx=>{
   const snap=await tx.get(this.sdk.doc(this.db,...this.orderPath(orderId)));if(!snap.exists())throw Error('Order unavailable.');
   const o=snap.data();const refs=unique.map(code=>this.jobRef(code));
   const old=await Promise.all(refs.map(ref=>tx.get(ref)));
   const entries=unique.map((code,i)=>{
    const u=o.units.find(x=>x.code===code);if(!u)throw Error('Component not found.');
    return makeJob(o,u,assigned,old[i].exists()?old[i].data():null)
   });
   entries.forEach((j,i)=>tx.set(refs[i],j));return entries;
  });
  for(const j of result)this.jobData[j.code]=j;
 }
 async login(email,password){
  if(!this.authReady||this.authBlocked||!this.sdk||!this.auth)throw Error('Firebase is not ready. Reload the page after checking your internet connection.');
  if(this.authBusy)return;
  this.authBusy=true;
  this.clearSession();
  this.onAuthStatus('busy','Signing in to Firebase Authentication…');
  try{
   const credential=await withDeadline(this.sdk.signInWithEmailAndPassword(this.auth,email.trim(),password),this.authTimeoutMs,'Firebase Authentication did not respond. Check internet and reload before trying again.');
   // Also works when the same previously authenticated UID retries a failed
   // Firestore authorization and Firebase emits no new auth-state event.
   if(!credential?.user)throw Error('Firebase did not return a signed-in user. Please reload and try again.');
   await this.authorize(credential.user)
  }catch(error){
   if(error.code==='casador/timeout')this.authBlocked=true;
   this.clearSession();this.onChange(null,loginError(error))
  }finally{this.authBusy=false}
 }
 async logout(){
  if(!this.sdk||!this.auth||this.authBlocked)throw Error('Reload this page to reset Firebase Authentication.');
  if(this.authBusy)return;
  this.authBusy=true;this.clearSession();
  this.onAuthStatus('busy','Signing out…');
  try{await withDeadline(this.sdk.signOut(this.auth),this.authTimeoutMs,'Sign-out timed out. Reload before trying again.');this.lastObservedUid=null;this.onChange(null)}
  catch(error){this.authBlocked=true;this.onChange(null,loginError(error))}
  finally{this.authBusy=false}
 }
 async save(kind,id,value){
  if(!names.includes(kind))throw Error('Invalid data collection.');
  if(this.cloud){
   if(!this.uid||!isSales(this.role)||this.mode!=='sales')throw Error('Only quotation accounts can change this data.');
   const payload={deleted:value===null,value:value===null?null:JSON.parse(JSON.stringify(value))};
   if(kind==='masters'){
    const revision=crypto.randomUUID(),version=this.masterCatalogVersion;
    const manifestRef=this.sdk.doc(this.db,...this.path('masters','@catalog-active')),revRef=this.sdk.doc(this.db,...this.path('masters','@catalog-revision'));
    const rowRef=this.sdk.doc(this.db,...this.path('masters',version?'@edit-'+version+'-'+id:id));
    await this.sdk.runTransaction(this.db,async tx=>{
     const [m,r]=await Promise.all([tx.get(manifestRef),tx.get(revRef)]);
     if((m.data()?.version||null)!==version||(r.data()?.revision||null)!==this.masterRevision)throw Error('Master Data was changed on another device. Reload the application first.');
     tx.set(rowRef,{...payload,updatedAt:this.sdk.serverTimestamp()});tx.set(revRef,{revision,updatedAt:this.sdk.serverTimestamp()});
    });
    this.masterRevision=revision;
   }else await this.sdk.setDoc(this.sdk.doc(this.db,...this.path(kind,id)),{...payload,updatedAt:this.sdk.serverTimestamp()});
  }else{
   const latest=JSON.parse(localStorage.getItem(LOCAL_KEY)||'{}');const next={...empty(),...latest,[kind]:{...(latest[kind]||{}),[id]:value}};
   localStorage.setItem(LOCAL_KEY,JSON.stringify(next));
  }
  this.overrides[kind][id]=value;
 }
 async replaceMasterCatalog(catalog){
  if(!Array.isArray(catalog)||!catalog.length||catalog.length>12000||catalog.some(r=>!r.id||!r.master_type)||new Set(catalog.map(r=>r.id)).size!==catalog.length)throw Error('Invalid master catalog.');
  const safe=JSON.parse(JSON.stringify(catalog));
  if(!this.cloud){
   const latest=JSON.parse(localStorage.getItem(LOCAL_KEY)||'{}');
   if(JSON.stringify(latest.masters||{})!==JSON.stringify(this.overrides.masters||{}))throw Error('Master Data changed in another browser tab. Reload before importing.');
   const seedMap=new Map(this.seed.masterRows.map(r=>[r.id,r])),newMap=new Map(safe.map(r=>[r.id,r])),delta={};
   for(const r of safe){if(JSON.stringify(seedMap.get(r.id))!==JSON.stringify(r))delta[r.id]=r;}
   for(const id of seedMap.keys())if(!newMap.has(id))delta[id]=null;
   const next={...empty(),...latest,masters:delta};
   // One localStorage write, preserving all customer/quotation/settings overrides.
   localStorage.setItem(LOCAL_KEY,JSON.stringify(next));this.overrides=next;return;
  }
  if(!this.uid)throw Error('Please sign in first.');
  // Stage the complete master catalog in bounded Firestore documents. Only an
  // atomic manifest/revision transaction activates it; incomplete uploads are invisible.
  const version=crypto.randomUUID(),revision=crypto.randomUUID(),parts=[];
  let part=[],bytes=2;const encoder=new TextEncoder();
  for(const r of safe){
   const len=encoder.encode(JSON.stringify(r)).length+1;
   if(len>250000)throw Error('A Master Data row is too large to save.');
   if(part.length&&bytes+len>280000){parts.push(part);part=[];bytes=2;}
   part.push(r);bytes+=len;
  }
  if(part.length)parts.push(part);
  if(parts.length>250)throw Error('Master catalog is too large.');
  for(let i=0;i<parts.length;i++)await this.sdk.setDoc(this.sdk.doc(this.db,...this.path('masters','@catalog-'+version+'-'+i)),{payload:JSON.stringify(parts[i]),version,index:i,updatedAt:this.sdk.serverTimestamp()});
  const manifestRef=this.sdk.doc(this.db,...this.path('masters','@catalog-active')),revRef=this.sdk.doc(this.db,...this.path('masters','@catalog-revision'));
  await this.sdk.runTransaction(this.db,async tx=>{
   const [m,r]=await Promise.all([tx.get(manifestRef),tx.get(revRef)]);
   if((m.data()?.version||null)!==this.masterCatalogVersion||(r.data()?.revision||null)!==this.masterRevision)throw Error('Master Data changed on another device. Please reload and retry the upload.');
   tx.set(manifestRef,{version,parts:parts.length,count:safe.length,updatedAt:this.sdk.serverTimestamp()});
   tx.set(revRef,{revision,updatedAt:this.sdk.serverTimestamp()});
  });
  this.masterBase=safe;this.masterCatalogVersion=version;this.masterRevision=revision;this.overrides.masters={};
 }
 previewNumber(){
  const s=this.settings,key=String(s.quotation_prefix||'QT')+'/'+String(s.financial_year||'2026-27');
  const seq=Math.max(Number(s.last_quotation_number)||0,Number(this.overrides.counters[key.replaceAll('/','-')]?.last)||0,...this.quotes.filter(q=>q.no?.startsWith(key+'/')).map(q=>Number(q.no.split('/').at(-1))||0));
  return key+'/'+String(seq+1).padStart(4,'0');
 }
 async allocateNumber(){
  const proposed=this.previewNumber(),parts=proposed.split('/'),counterId=parts.slice(0,-1).join('-'),minimum=Number(parts.at(-1))-1;
  if(!this.cloud){await this.save('counters',counterId,{last:minimum+1});return proposed;}
  const ref=this.sdk.doc(this.db,...this.path('counters',counterId));
  const n=await this.sdk.runTransaction(this.db,async tx=>{const snap=await tx.get(ref);const last=Math.max(minimum,Number(snap.data()?.value?.last)||0)+1;tx.set(ref,{deleted:false,value:{last},updatedAt:this.sdk.serverTimestamp()});return last});
  this.overrides.counters[counterId]={last:n};return parts.slice(0,-1).join('/')+'/'+String(n).padStart(4,'0');
 }
 backup(){return {version:4,source:this.seed.source,overrides:this.overrides,masterCatalog:this.masters,workshopOrders:this.orders}}
}
