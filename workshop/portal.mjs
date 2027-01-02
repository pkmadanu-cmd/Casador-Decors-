import {createLoginUI} from './login-ui.mjs';
import {DataStore} from './store.mjs';
import {createFactoryUI} from './factory-ui.mjs';
import {createWorkerUI} from './worker-ui.mjs';
import {isWorker,recordJob} from './job-access.mjs';
const $=id=>document.getElementById(id);
const managerRoot=$('managerContent'),workerRoot=$('workerContent');
let timer,ui,workerUI,store,view='';
const loginView=createLoginUI(()=>store);
const titles={factory:'Work order tracking',scanner:'Workshop barcode scanner','factory-sales':'Sales & confirmation','factory-prep':'Parallel preparation','factory-production':'Manufacturing & finishing','factory-dispatch':'Dispatch & billing','factory-install':'Installation & closure','factory-detail':'Work order details'};
function toast(message,error=false){clearTimeout(timer);$('toast').textContent=message;$('toast').style.background=error?'#923b3b':'#1b3b4a';$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4500)}
function showModal(title,html){$('modalTitle').textContent=title;$('modalContent').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
function closeModal(){if($('modal').open)$('modal').close();$('modalContent').innerHTML=''}
function clearViews(){workerUI?.stop();ui?.leave();closeModal();managerRoot.id='managerContent';workerRoot.id='workerContent';managerRoot.innerHTML='';workerRoot.innerHTML='';$('app').hidden=true;$('workerApp').hidden=true;view='';$('loading').hidden=true;}
function go(page){
 if(view!=='manager'||!titles[page])return;
 ui.stopScan();ui.render(page);$('pageTitle').textContent=titles[page];document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));$('sidebar').classList.remove('open');window.scrollTo(0,0)
}
function showWorker(s,preview=false){
 clearViews();view='worker';workerRoot.id='content';$('workerApp').hidden=false;$('login').hidden=true;$('workerLogout').hidden=preview;$('previewBack').hidden=!preview;
 workerUI=createWorkerUI({store:s,toast,preview});workerUI.render();
}
function showManager(){
 clearViews();view='manager';managerRoot.id='content';$('app').hidden=false;$('login').hidden=true;$('logoutBtn').hidden=!store.cloud;$('previewBtn').hidden=store.cloud;$('connectionLabel').textContent=store.cloud?'Firebase · '+store.companyId:'Local demo · no access security';
 ui=createFactoryUI({store,go,showModal,closeModal,toast,mobile:true});go('factory');
}
const preview=new URLSearchParams(location.search).get('preview')==='worker';
if(preview){
 // Demonstration uses only fictional information, never localStorage or Firebase.
 let example={code:'WO-DEMO-0001-F',orderId:'WO-DEMO',kind:'FRAME',name:'Sample frame',opening:'2100 MM × 900 MM',shutter:'',specification:'Sample teak · 118 × 68 MM',frameCubic:{members:[{label:'Verticals',lengthFt:7.25,widthIn:5,depthIn:3,nos:2,cft:1.5104},{label:'Top Sill',lengthFt:3.25,widthIn:5,depthIn:3,nos:1,cft:0.3385}],rawCft:1.8489,wasteRate:5,wasteCft:0.0924,totalCft:1.9413},frameSheet:'DEMO-001',polish:true,steps:['framePrep','sand','polish','qc'],index:0,started:false,assignedUids:['DEMO'],version:1,history:[]};
 const mock={member:{name:'Demo worker'},async getAssignedJob(code){if(code!==example.code)throw Error('Demo barcode not assigned. Select Try example job.');return example},async saveJobProgress(code,version,action,data){if(code!==example.code||version!==example.version)throw Error('Job changed.');example=recordJob(example,action,data,'DEMO');return example}};
 showWorker(mock,true);
}else{
 store=new DataStore({masterRows:[],quotes:[],customers:[],settings:{}},(user,error)=>{
  if(store.cloud&&!user){clearViews();loginView.resetPassword();$('login').hidden=false;loginView.status(store.authBlocked?'blocked':error?'error':'ready',error?.message||'');return;}
  loginView.resetPassword();loginView.status('ready','');if(store.cloud&&isWorker(store.role))showWorker(store);else showManager();
 },'workshop');
 store.onAuthStatus=(kind,message)=>{clearViews();$('printRoot').innerHTML='';$('login').hidden=false;loginView.status(kind,message)};
 async function logout(){clearViews();$('login').hidden=false;try{await store.logout()}catch(err){loginView.status(store?.authBlocked?'blocked':'error',err.message)}}
 $('logoutBtn').onclick=logout;$('workerLogout').onclick=logout;$('loginSignOut').onclick=logout;
 if(store.cloud)$('login').hidden=false;
 try{await store.init()}catch(err){clearViews();$('login').hidden=false;loginView.status('blocked','Unable to start Firebase: '+err.message+' Check internet and reload.')}
}
$('menuBtn').onclick=()=>$('sidebar').classList.toggle('open');$('closeModal').onclick=closeModal;
document.addEventListener('click',async ev=>{if(view!=='manager')return;const b=ev.target.closest('[data-action],[data-page]');if(!b)return;try{if(b.dataset.page)go(b.dataset.page);else await ui.action(b.dataset.action,b)}catch(err){toast(err.message,true)}});
window.addEventListener('pagehide',()=>{workerUI?.stopCamera();ui?.stopScan()});
