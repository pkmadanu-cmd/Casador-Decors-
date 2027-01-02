import {frameCubicFromQuote,frameMaterialsHtml,frameCubicHtml,frameCubicLabel} from './frame-cubic.mjs';
import {STEPS,TRACK_A,TRACK_B,SALES,AFTER,GROUPS,REF_FIELDS,quotePlan,createOrder,readySteps,completedUnits,currentUnit,currentOrder,stageNumber,unitSteps,recordOrder,recordUnit,findCode} from './workflow.mjs';
import {barcodeSVG,decodeImage} from './barcode.mjs';
const $=id=>document.getElementById(id);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>v?new Date(v).toLocaleString('en-IN'):'—';
const icon=n=>'<i class="bi bi-'+n+'" aria-hidden="true"></i>';
const action=(label,a,id='',extra='',cls='btn-light')=>'<button type="button" class="btn '+cls+'" data-action="factory-'+a+'" data-id="'+e(id)+'" '+extra+'>'+label+'</button>';
const badge=(s,cls='')=>'<span class="fw-badge '+cls+'">'+e(s)+'</span>';
const opt=(vals,selected='')=>vals.map(([v,l])=>'<option value="'+e(v)+'"'+(v===selected?' selected':'')+'>'+e(l)+'</option>').join('');
const field=(label,id,value='',type='text',required=false)=>'<label class="fw-field">'+e(label)+(required?' *':'')+'<input class="form-control" id="'+id+'" type="'+type+'" value="'+e(value)+'" '+(required?'required':'')+' maxlength="120"></label>';
const select=(label,id,vals,selected='')=>'<label class="fw-field">'+e(label)+'<select class="form-select" id="'+id+'">'+opt(vals,selected)+'</select></label>';
const heading=(title,sub='',tools='')=>'<div class="panel-heading fw-heading"><div><h2>'+e(title)+'</h2><p>'+e(sub)+'</p></div><div class="fw-actions">'+tools+'</div></div>';
const progress=(n,d)=>'<div class="fw-progress" role="progressbar" aria-valuenow="'+n+'" aria-valuemax="'+d+'"><span style="width:'+Math.round(100*n/Math.max(d,1))+'%"></span></div>';
export function createFactoryUI({store,go,showModal,closeModal,toast,mobile=false,salesOnly=false}){
 let page=salesOnly?'':'factory',selected='',query='',filter='',scanCode='',stream=null,timer=null,scanEpoch=0,busy=false,printTitle='',actor='';
 try{actor=localStorage.getItem('casador-workshop-staff')||''}catch{}
 const orders=()=>store.orders||[];
 const order=id=>orders().find(o=>o.id===id);
 const staff=()=>field('Staff member name','fwActor',actor,'text',true);
 const notes=()=>'<label class="fw-field">Notes <textarea class="form-control" id="fwNotes" rows="3" maxlength="250" placeholder="Measurements, location, issues or remarks"></textarea></label>';
 const data=()=>({actor:$('fwActor')?.value,notes:$('fwNotes')?.value,reference:$('fwReference')?.value,choice:$('fwChoice')?.value,target:$('fwTarget')?.value,reportStatus:$('fwReport')?.value,supervisor:$('fwSupervisor')?.value,engineer:$('fwEngineer')?.value,result:$('fwResult')?.value,rework:$('fwRework')?.value});
 function remember(v){actor=String(v||'').trim();try{localStorage.setItem('casador-workshop-staff',actor)}catch{}}
 function stopScan(){scanEpoch++;if(timer)clearTimeout(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;}
 function modeBanner(){
  const status=store.syncStatus;
  const live=store.cloud&&status==='online';
  const message=!store.cloud?'Local mode · Orders are saved in this browser only.':status==='error'?'Firebase sync failed · Check Firestore rules and your staff membership, then reload.':status==='offline'?'Firebase offline · Showing cached data; reconnect before updating work orders.':live?'Firebase connected · Orders synced across phones and computers.':'Firebase configured · Waiting for live order sync…';
  return '<div class="fw-mode '+(live?'live':'local')+'" role="status">'+icon(live?'cloud-check':'info-circle')+' <span>'+e(message)+'</span></div>';
 }
 function refresh(){if(salesOnly)return;if(!page.startsWith('factory')&&page!=='scanner')return;if($('modal')?.open||stream||busy)return;if(document.activeElement?.id==='fwScanInput'||document.activeElement?.id==='fwSearch')return;render(page)}
 store.orderListener=refresh;
 function tile(n,title,description,ico,p){const count=orders().filter(o=>stageNumber(o)===n).length;return '<button type="button" class="fw-tile s'+n+'" data-page="'+p+'"><div class="fw-tile-top"><span class="fw-icon">'+icon(ico)+'</span>'+badge('Stage '+n)+'</div><strong>'+e(title)+'</strong><span>'+e(description)+'</span><div class="fw-tile-foot"><b>'+count+'</b> '+(count===1?'order':'orders')+' '+icon('arrow-right')+'</div></button>'}
 function dashboard(){
  const os=orders(),u=os.flatMap(o=>o.units),passed=os.reduce((s,o)=>s+completedUnits(o),0);
  return '<div class="fw-hero"><div><span class="fw-eyebrow">CASADOR DECORS · PRODUCTION CONTROL</span><h2>Order-to-installation tracking</h2><p>Turn confirmed quotations into work orders. Scan each physical piece at every factory station and follow it through dispatch and installation.</p><div class="fw-actions">'+action(icon('upc-scan')+' Scan workshop barcode','goto-scan','','','btn-primary')+(!mobile?action(icon('file-earmark-check')+' Create work order','goto-sales','','','btn-light'):'')+'</div></div><div class="fw-hero-symbol">'+icon('upc-scan')+'</div></div>'+modeBanner()+
  '<div class="fw-kpis">'+[['Open work orders',os.filter(o=>stageNumber(o)<6).length,'clipboard-data'],['In manufacturing',os.filter(o=>stageNumber(o)===3).length,'hammer'],['Physical components',u.length,'boxes'],['QC passed',passed,'check2-circle'],['Completed orders',os.filter(o=>stageNumber(o)===6).length,'house-check']].map(([label,v,i])=>'<div class="fw-kpi"><span>'+icon(i)+' '+label+'</span><strong>'+v+'</strong></div>').join('')+'</div>'+
  '<section class="fw-section">'+heading('Production workflow','Select a stage to open its work queue.')+'<div class="fw-tiles">'+tile(1,'Sales & confirmation','Final quotation, work order & customer call','file-earmark-check','factory-sales')+tile(2,'Parallel preparation','Materials, measurements, frame sheet & barcode','tools','factory-prep')+tile(3,'Manufacturing & finishing','Frame and shutter production lines','hammer','factory-production')+tile(4,'Dispatch & billing','Delivery, invoice & reporting','truck','factory-dispatch')+tile(5,'Site installation & closure','Installer, dual sign-off & settlement','house-check','factory-install')+'</div></section>'+
  '<section class="card-panel">'+heading('Work order tracking','Search by quotation, order, customer or barcode.',action(icon('arrow-clockwise')+' Refresh','refresh'))+orderSearch()+orderTable(os)+'</section>';
 }
 function orderSearch(){return '<div class="fw-search"><input id="fwSearch" type="search" class="form-control" value="'+e(query)+'" placeholder="Search work orders"><select id="fwFilter" class="form-select">'+opt([['','All stages'],...GROUPS.map(g=>[String(g.n),g.title]),['6','Completed']],filter)+'</select>'+action('Search','search')+'</div>'}
 function orderTable(list){
  const f=list.filter(o=>(!filter||String(stageNumber(o))===filter)&&[o.code,o.quotationNo,o.customer,o.project,...o.units.map(u=>u.code)].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return '<div class="table-wrap"><table class="data-table fw-table"><thead><tr><th>Work order / quotation</th><th>Customer / project</th><th>Current stage</th><th>QC progress</th><th>Actions</th></tr></thead><tbody>'+ (f.map(o=>'<tr><td><b>'+e(o.code)+'</b><div class="table-sub">'+e(o.quotationNo)+'</div></td><td><b>'+e(o.customer)+'</b><div class="table-sub">'+e(o.project)+'</div></td><td>'+badge(currentOrder(o),stageNumber(o)===6?'good':'')+'</td><td>'+progress(completedUnits(o),o.units.length)+'<small>'+completedUnits(o)+' / '+o.units.length+' pieces</small></td><td><div class="fw-actions">'+action('Track','open',o.id,'','btn-outline-primary')+action(icon('printer')+' Labels','labels',o.id)+'</div></td></tr>').join('')||'<tr><td colspan="5" class="empty">No work orders found. Confirm a quotation to get started.</td></tr>')+'</tbody></table></div>';
 }
 function sales(){
  if(mobile)return heading('Sales & confirmation','Stage 1 · Approved work orders sent from the separate quotation workspace.',action('Work order tracking','home'))+'<section class="card-panel">'+heading('Work orders awaiting call confirmation','Record the customer call before workshop handover.')+stageQueue('call')+'</section><section class="card-panel">'+heading('Issued work orders','Workshop supervisors only.')+orderTable(orders())+'</section>';
  const list=[...store.quotes].filter(q=>q.status!=='CANCELLED').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return heading('Sales & confirmation','Stage 1 · Quotation → order confirmation → work order → call confirmation.',action('Work order tracking','home'))+
  '<section class="card-panel">'+heading('Convert final quotation','Confirm the approved quotation and issue a workshop work order. Pricing and Master Data stay unchanged.')+
  '<div class="table-wrap"><table class="data-table"><thead><tr><th>Quotation</th><th>Customer</th><th>Items</th><th>Status</th><th>Workshop</th></tr></thead><tbody>'+list.map(q=>{const found=orders().find(o=>o.quotationId===q.id&&(!o.sourceWorkspace||o.sourceWorkspace===(store.uid||'LOCAL')));return '<tr><td><b>'+e(q.no)+'</b></td><td>'+e(q.customerName)+'<div class="table-sub">'+e(q.site)+'</div></td><td>'+q.items.length+'</td><td>'+badge(q.status||'DRAFT',q.status==='CONFIRMED'?'good':'')+'</td><td>'+(found?action('Open work order','open',found.id,'','btn-outline-primary'):action('Confirm & create','create',q.id,'','btn-primary'))+'</td></tr>'}).join('')+'</tbody></table></div></section><section class="card-panel">'+heading('Work orders awaiting call confirmation','Record the customer call before workshop handover.')+stageQueue('call')+'</section>';
 }
 function stageQueue(key){
  const all=orders().filter(o=>readySteps(o).includes(key));
  return '<div class="fw-queue">'+(all.map(o=>'<div class="fw-queue-row"><div><b>'+e(o.code)+'</b><small>'+e(o.customer)+' · '+e(o.project||o.quotationNo)+'</small></div>'+action('Record','order-step',o.id,'data-step="'+key+'"','btn-outline-primary')+'</div>').join('')||'<p class="fw-empty">No orders ready for this step.</p>')+'</div>';
 }
 function stageCard(key){const num=orders().filter(o=>readySteps(o).includes(key)).length;return '<details class="fw-station"><summary><span>'+icon('check2-square')+' '+e(STEPS[key])+'</span>'+badge(num+' ready',num?'active':'')+'</summary>'+stageQueue(key)+'</details>'}
 function prep(){return heading('Parallel preparation','Stage 2 · Track A and Track B can run independently; both must finish before supervisor handover.',action('Work order tracking','home'))+'<div class="fw-columns"><section class="card-panel"><div class="fw-section-title">'+icon('boxes')+' Track A · Materials</div>'+TRACK_A.map(stageCard).join('')+'</section><section class="card-panel"><div class="fw-section-title">'+icon('rulers')+' Track B · Measurements & labels</div>'+TRACK_B.map(stageCard).join('')+'</section></div><section class="card-panel fw-handover">'+heading('Handover to supervisor','Requires completed material preparation, measurements, labels, customer call and outsource PO if required.')+stageQueue('handover')+'</section>'}
 function production(){
  const os=orders().filter(o=>o.stages.handover&&!o.stages.dispatch);
  function line(kind,keys){return '<section class="card-panel"><div class="fw-section-title">'+icon(kind==='FRAME'?'bounding-box':'door-open')+' '+(kind==='FRAME'?'Line 3A · Frames':'Line 3B · Doors / shutters')+'</div>'+keys.map(k=>{let pieces=os.flatMap(o=>o.units.filter(u=>u.kind===kind&&currentUnit(o,u).key===k).map(u=>({o,u})));return '<details class="fw-station" '+(pieces.length?'open':'')+'><summary><span>'+e(STEPS[k])+(k==='polish'?' (if required)':'')+'</span>'+badge(pieces.length+' pieces',pieces.length?'active':'')+'</summary><div class="fw-queue">'+(pieces.map(({o,u})=>'<div class="fw-queue-row"><div><b>'+e(u.name)+' · '+e(u.code)+'</b><small>'+e(o.customer)+' · '+e(currentUnit(o,u).state)+'</small></div>'+action('Open piece','scan-value',u.code,'','btn-outline-primary')+'</div>').join('')||'<p class="fw-empty">No pieces at this station.</p>')+'</div></details>'}).join('')+'</section>'}
  return heading('Manufacturing & finishing','Stage 3 · Scan physical labels at each station. Quality check must pass for every piece.',action(icon('upc-scan')+' Scan barcode','goto-scan','','','btn-primary'))+
  '<div class="fw-columns">'+line('FRAME',['framePrep','sand','polish','qc'])+line('DOOR',['press','groove','lock','polish','qc'])+'</div><section class="card-panel">'+heading('Orders in production','Track individual pieces and production history.')+orderTable(os)+'</section>';
 }
 function endStage(n){const steps=n===4?AFTER.slice(0,3):AFTER.slice(3);return heading(GROUPS[n-1].title,'Stage '+n+' · '+(n===4?'All components must pass QC before dispatch.':'Record installation, both approvals and payment before completion.'),action('Work order tracking','home'))+'<div class="fw-stage-grid">'+steps.map(k=>'<section class="card-panel"><div class="fw-section-title">'+icon(n===4?'truck':'house-check')+' '+e(STEPS[k])+'</div>'+stageQueue(k)+'</section>').join('')+'</div><section class="card-panel">'+heading('Order register','Live order status')+orderTable(orders().filter(o=>stageNumber(o)>=n))+'</section>'}
 function orderDetail(o){
  const next=readySteps(o),pass=completedUnits(o);
  const groupSteps=(arr)=>arr.map(k=>'<div class="fw-step '+(o.stages[k]?'done':next.includes(k)?'ready':'')+'"><span>'+icon(o.stages[k]?'check-circle-fill':next.includes(k)?'arrow-right-circle':'circle')+' '+e(STEPS[k])+'</span>'+(o.stages[k]?'<small>'+e(o.stages[k].actor)+' · '+e(time(o.stages[k].at))+(o.stages[k].reference?' · '+e(o.stages[k].reference):'')+(o.stages[k].choice?' · '+e(o.stages[k].choice):'')+'</small>':next.includes(k)?action('Record','order-step',o.id,'data-step="'+k+'"','btn-outline-primary'):'<small>Pending</small>')+'</div>').join('');
  return heading(o.code,o.quotationNo+' · '+o.customer+' · '+(o.project||'No project'),action(icon('printer')+' Print labels','labels',o.id,'','btn-primary')+action('Back','home'))+
  '<div class="fw-order-banner"><div><span>Current order status</span><h3>'+e(currentOrder(o))+'</h3><small>'+e(o.siteAddress)+'</small></div><div><b>'+pass+' / '+o.units.length+'</b> QC passed'+progress(pass,o.units.length)+'</div></div>'+
  '<div class="fw-stepper">'+GROUPS.map(g=>'<div class="'+(stageNumber(o)>g.n?'done':stageNumber(o)===g.n?'current':'')+'"><span>'+g.n+'</span>'+e(g.title)+'</div>').join('')+'</div>'+
  '<section class="card-panel">'+heading('Next available actions','Only eligible stages can be recorded.')+'<div class="fw-actions">'+(next.map(k=>action(e(STEPS[k]),'order-step',o.id,'data-step="'+k+'"','btn-outline-primary')).join('')||'<span class="fw-empty">'+(stageNumber(o)===6?'Order completed.':'Continue scanning components in manufacturing.')+'</span>')+'</div></section>'+
  frameMaterialsHtml(o.units)+
  '<section class="card-panel">'+heading('Physical component tracking','Assign scan-only access to individual pieces after handover.',store.cloud&&o.stages.handover&&!o.stages.dispatch?action('Assign all pieces','assign',o.id,'','btn-primary'):'')+'<div class="table-wrap"><table class="data-table"><thead><tr><th>Piece barcode / name</th><th>Type / opening</th><th>Current station</th><th>Progress</th><th>Worker access</th><th>Action</th></tr></thead><tbody>'+o.units.map(u=>{let s=currentUnit(o,u);return '<tr><td><b>'+e(u.name)+'</b><div class="table-sub">'+e(u.code)+'</div></td><td>'+badge(u.kind)+'<div class="table-sub">'+e(u.opening)+'</div></td><td>'+e(s.label)+'<div>'+badge(s.state,s.state==='COMPLETE'?'good':s.state==='IN PROGRESS'?'active':'')+'</div></td><td>'+progress(u.index,unitSteps(u).length)+'<small>'+u.index+' / '+unitSteps(u).length+'</small></td><td>'+badge(u.assignedUids?.length?u.assignedUids.length+' assigned':'Not assigned',u.assignedUids?.length?'good':'')+(store.cloud&&o.stages.handover&&(u.jobVersion||!o.stages.dispatch)?'<div class="fw-actions mt">'+action(o.stages.dispatch?'Revoke access':'Assign workers','assign',o.id,'data-code="'+e(u.code)+'"','btn-light')+'</div>':'')+'</td><td>'+action('Open piece','scan-value',u.code,'','btn-outline-primary')+'</td></tr>'}).join('')+'</tbody></table></div></section>'+
  '<div class="fw-columns"><section class="card-panel"><div class="fw-section-title">Sales & materials</div>'+groupSteps([...SALES,...TRACK_A])+'</section><section class="card-panel"><div class="fw-section-title">Measurements & handover</div>'+groupSteps([...TRACK_B.filter(k=>k!=='outPO'||o.stages.outsource?.choice==='YES'),'handover'])+'</section></div>'+
  '<section class="card-panel"><div class="fw-section-title">Dispatch & installation</div>'+groupSteps(AFTER)+'</section>'+history(o);
 }
 function history(o,unit){const events=[...o.history].reverse().filter(h=>!unit||h.component===unit.code);return '<section class="card-panel">'+heading('Activity history',events.length+' recorded events',!unit?action('Export history CSV','export',o.id):'')+'<div class="fw-history">'+(events.map(h=>'<div class="fw-event"><span class="fw-event-dot"></span><div><b>'+e(STEPS[h.stage]||h.stage)+' · '+e(h.action)+'</b><small>'+e(h.actor)+' · '+e(time(h.at))+(h.component?' · '+e(h.component):'')+'</small>'+((h.notes||h.reference||h.rework||h.choice||h.supervisor)?'<p>'+e([h.reference,h.notes,h.choice,h.rework?'Rework: '+STEPS[h.rework]:'',h.supervisor?'Sign-off: '+h.supervisor+' / '+h.engineer:''].filter(Boolean).join(' · '))+'</p>':'')+'</div></div>').join('')||'<p class="fw-empty">No factory events yet.</p>')+'</div></section>'}
 function scanner(){
  const found=findCode(orders(),scanCode);
  return heading('Workshop barcode scanner','Scan a work order or physical piece with your mobile camera.',mobile?action('Work order tracking','home'):action('Work order tracking','home'))+modeBanner()+
   '<section class="card-panel fw-scanner"><div class="fw-camera" id="fwCamera"><video id="fwVideo" playsinline muted hidden></video><div id="fwCameraPlaceholder">'+icon('upc-scan')+'<b>Scan Code 128 label</b><span>Hold the barcode flat inside the camera frame.</span></div><div class="fw-scan-guide" id="fwGuide" hidden></div></div><div class="fw-actions">'+action(icon('camera')+' Start camera','camera','','','btn-primary')+action('Stop camera','stop-camera')+action(icon('arrow-clockwise')+' Refresh orders','refresh')+'</div><p class="fw-muted" id="fwCameraStatus">Camera requires HTTPS or localhost. Enter the printed code if the camera is unavailable.</p><form class="fw-search" id="fwScanForm"><input id="fwScanInput" class="form-control" type="search" autocapitalize="characters" autocomplete="off" placeholder="Enter / scan WO barcode" value="'+e(scanCode)+'" required><button class="btn btn-primary" type="submit">Find order</button></form></section><div id="fwScanResult">'+(found?scanResult(found):scanCode?'<section class="card-panel"><p class="notice error">Barcode not found in this workspace. Verify the label and refresh shared orders.</p></section>':'')+'</div>';
 }
 function scanResult({order:o,unit:u}){
  if(!u)return '<section class="card-panel">'+heading('Work order found',o.code+' · '+o.customer,action('Full tracking','open',o.id,'','btn-outline-primary'))+'<p>'+badge(currentOrder(o))+' '+completedUnits(o)+' / '+o.units.length+' QC passed</p><div class="fw-actions">'+readySteps(o).map(k=>action(e(STEPS[k]),'order-step',o.id,'data-step="'+k+'"','btn-primary')).join('')+'</div><div class="fw-muted">Scan a piece label to update its manufacturing station.</div></section>';
  const state=currentUnit(o,u),keys=unitSteps(u);
  return '<section class="card-panel fw-found"><div class="fw-found-head"><span class="fw-icon">'+icon(u.kind==='FRAME'?'bounding-box':'door-open')+'</span><div><span>'+e(o.customer)+' · '+e(o.quotationNo)+'</span><h2>'+e(u.name)+' · '+e(u.kind)+'</h2><small>'+e(u.code)+'</small></div></div><div class="fw-piece-spec"><div><span>Opening size</span><b>'+e(u.opening)+'</b></div>'+(u.shutter?'<div><span>Shutter size</span><b>'+e(u.shutter)+'</b></div>':'')+'<div><span>Polishing</span><b>'+(u.polish?'Required':'Not required')+'</b></div><div><span>Frame sheet</span><b>'+e(o.stages.sheet?.reference||'Pending')+'</b></div></div><p>'+e(u.specification)+'</p>'+(u.kind==='FRAME'?frameCubicHtml(u.frameCubic):'')+'<details><summary>Quotation specification</summary><p class="fw-description">'+e(u.description)+'</p></details><div class="fw-current"><span>Current station</span><h3>'+e(state.label)+'</h3>'+badge(state.state,state.state==='COMPLETE'?'good':state.state==='IN PROGRESS'?'active':'')+'</div>'+progress(u.index,keys.length)+'<div class="fw-mini-steps">'+keys.map((k,i)=>'<span class="'+(i<u.index?'done':i===u.index?'current':'')+'">'+icon(i<u.index?'check-circle-fill':'circle')+' '+e(STEPS[k])+'</span>').join('')+'</div><div class="fw-actions">'+(state.key?action(state.state==='IN PROGRESS'?'Complete '+e(state.label):'Start '+e(state.label),'unit-step',o.id,'data-code="'+e(u.code)+'" data-op="'+(u.started?'COMPLETE':'START')+'"','btn-primary'):'')+action('Order tracking','open',o.id)+'</div></section>'+history(o,u);
 }
 function render(p){
  if(salesOnly)return;
  if(p!=='scanner')stopScan();page=p;
  const paths={'factory':dashboard,'factory-sales':sales,'factory-prep':prep,'factory-production':production,'factory-dispatch':()=>endStage(4),'factory-install':()=>endStage(5),'factory-detail':()=>order(selected)?orderDetail(order(selected)):dashboard(),'scanner':scanner};
  $('content').innerHTML='<div class="fw-wrap">'+(paths[p]||dashboard)()+'</div>';
  if(p==='scanner')$('fwScanForm')?.addEventListener('submit',ev=>{ev.preventDefault();scanValue($('fwScanInput').value)});
 }
 function scanValue(value){stopScan();scanCode=String(value||'').trim().toUpperCase();if(page!=='scanner')go('scanner');else render('scanner');if(findCode(orders(),scanCode))toast('Barcode found. Select the next stage action.');else toast('Barcode not found.',true)}
 async function camera(){
  if(stream)return;
  if(!navigator.mediaDevices?.getUserMedia){toast('Mobile camera requires HTTPS or localhost. Use manual entry.',true);return}
  const epoch=++scanEpoch;
  try{
   const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
   if(epoch!==scanEpoch||page!=='scanner'){opened.getTracks().forEach(t=>t.stop());return;}stream=opened;
   const video=$('fwVideo');video.srcObject=stream;video.hidden=false;$('fwCameraPlaceholder').hidden=true;$('fwGuide').hidden=false;await video.play();
   $('fwCameraStatus').textContent='Camera running. Hold label level, steady and close enough to focus.';
   let detector=null;
   if(globalThis.BarcodeDetector)try{const formats=await BarcodeDetector.getSupportedFormats();if(formats.includes('code_128'))detector=new BarcodeDetector({formats:['code_128']})}catch{}
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   async function tick(){
    if(!stream||epoch!==scanEpoch||page!=='scanner')return;
    try{
     if(video.readyState>=2){let value='';
      if(detector)try{const codes=await detector.detect(video);value=codes.find(c=>c.rawValue?.startsWith('WO-'))?.rawValue||''}catch{}
      if(!value){canvas.width=Math.min(video.videoWidth,1600);canvas.height=Math.max(1,Math.round(video.videoHeight*canvas.width/video.videoWidth));ctx.drawImage(video,0,0,canvas.width,canvas.height);value=decodeImage(ctx.getImageData(0,0,canvas.width,canvas.height))}
      if(value?.startsWith('WO-')&&epoch===scanEpoch){scanValue(value);return}
     }
    }catch(err){console.warn('Camera frame:',err)}
    if(stream&&epoch===scanEpoch)timer=setTimeout(tick,230);
   }tick();
  }catch(err){stopScan();toast('Camera unavailable: '+err.message+'. Enter printed code instead.',true);render('scanner')}
 }
 function createModal(q){
  const plan=quotePlan(q,store.masters);
  let html='<p>Confirm that the customer approved <b>'+e(q.no)+'</b>. Review polishing requirements before creating unique workshop labels.</p><div class="fw-create-plan">'+plan.map(r=>'<div class="fw-plan-row"><div><b>'+e(r.item.doorName)+' · '+e(r.item.type)+' × '+r.count+'</b><small>'+e(r.item.height+' '+r.item.heightUnit+' × '+r.item.width+' '+r.item.widthUnit)+'</small>'+(r.kinds.includes('FRAME')?'<small>'+e(frameCubicLabel(frameCubicFromQuote(r.item)))+' per frame</small>':'')+'</div>'+r.kinds.map(k=>select(k+' polish','fwPolish-'+r.index+'-'+k,[['YES','With polish'],['NO','Without polish']],(k==='FRAME'?r.framePolish:r.doorPolish)?'YES':'NO')).join('')+'</div>').join('')+'</div>'+staff()+'<label class="fw-check"><input type="checkbox" id="fwApprove"> Customer approved this final quotation and quantities.</label><div class="fw-actions">'+action('Issue work order','issue',q.id,'','btn-primary')+'</div>';
  showModal('Confirm quotation & create workshop order',html);
 }
 function issued(o){
  showModal('Work order issued','<div class="fw-mode live">'+icon('check-circle')+' Confirmed quotation sent to factory.</div><p><b>'+e(o.code)+'</b><br>'+o.units.length+' physical components · '+e(o.quotationNo)+'</p><p>Open the separate Order to Installation portal with a supervisor account to record production. Print the physical job cards here; no customer or price information is printed.</p><div class="fw-actions">'+action(icon('printer')+' Print workshop cards','labels',o.id,'','btn-primary')+'</div>');
 }
 async function assignmentModal(o,code){
  if(!o.stages.handover)throw Error('Complete supervisor handover first.');
  const unit=code?o.units.find(u=>u.code===code):null;
  const choices=await store.listWorkers(),assigned=unit?.assignedUids||[];
  const eligible=o.stages.dispatch?[]:choices;
  const content='<p>'+e(unit?unit.name+' · '+unit.code:o.code+' · all '+o.units.length+' physical pieces')+'</p><p>Workers may retrieve only the exact assigned piece barcode. Saving replaces the assignment list for '+(unit?'this piece':'every piece in this order')+'. Leave all unchecked to revoke access.</p>'+
  (eligible.length?'<div class="fw-create-plan">'+eligible.map(w=>'<label class="fw-plan-row"><input type="checkbox" class="fw-assign-check" value="'+e(w.id)+'" '+(assigned.includes(w.id)?'checked':'')+'><span><b>'+e(w.name)+'</b><br><small>'+e(w.id)+'</small></span></label>').join('')+'</div>':'<p class="notice">No active worker accounts available for assignment. Create worker membership records in Firebase, or save to revoke existing access.</p>')+
  '<div class="fw-actions mt">'+action('Save worker access','save-assignment',o.id,'data-code="'+e(code||'')+'"','btn-primary')+'</div>';
  showModal('Assign worker access',content);
 }
 function stepModal(o,key){
  let body='<p>'+e(o.code)+' · '+e(o.customer)+'</p>'+staff();
  if(REF_FIELDS[key])body+=field(REF_FIELDS[key][1],'fwReference','','text',true);
  if(key==='labels')body+='<p>Print and attach every label before confirming this stage.</p>'+action(icon('printer')+' Print workshop cards','labels',o.id);
  if(key==='outsource')body+=select('Outsource any frames or doors?','fwChoice',[['','Select decision'],['YES','Yes – supplier PO required'],['NO','No – in-house']]);
  if(key==='install')body+=select('Installation scope','fwTarget',[['','Select scope'],['FRAME','Frame only'],['DOOR','Door only'],['BOTH','Frame and door']]);
  if(key==='report')body+=select('Invoice report','fwReport',[['','Select status'],['GENERATED','Generated'],['PENDING','Pending (not complete)']]);
  if(key==='signoff')body+=field('Site supervisor sign-off','fwSupervisor','','text',true)+field('Site engineer sign-off','fwEngineer','','text',true);
  if(key==='handover')body+='<p>Confirm that the timber, frame sheet and barcode cards were handed to the receiving supervisor.</p>';
  showModal(STEPS[key],body+notes()+'<div class="fw-actions">'+action('Record completion','save-step',o.id,'data-step="'+key+'" data-version="'+o.version+'"','btn-primary')+'</div>');
 }
 function unitModal(o,u,op){
  const s=currentUnit(o,u);if(!s.key)throw Error('This component is not ready.');
  let body='<p>'+e(u.code)+' · '+e(u.name)+' · '+e(s.label)+'</p>'+staff();
  if(s.key==='qc'&&op==='COMPLETE')body+=select('Quality check result','fwResult',[['','Select result'],['PASS','Pass'],['FAIL','Fail / rework']])+select('Rework stage (if failed)','fwRework',[['','Select earlier stage'],...unitSteps(u).slice(0,u.index).map(k=>[k,STEPS[k]])]);
  showModal((op==='START'?'Start ':'Complete ')+s.label,body+notes()+'<div class="fw-actions">'+action(op==='START'?'Record start':'Record completion','save-unit',o.id,'data-code="'+e(u.code)+'" data-op="'+op+'" data-version="'+o.version+'" data-job-version="'+(u.jobVersion||0)+'"','btn-primary')+'</div>');
 }
 function printLabels(o){
  const card=(code,title,sub,detail)=>'<article class="fw-label"><div class="fw-label-brand">CASADOR DECORS <span>WORKSHOP CARD</span></div><h3>'+e(title)+'</h3><p>'+e(sub)+'</p><p>'+e(detail)+'</p>'+barcodeSVG(code)+'<div class="fw-barcode-text">'+e(code)+'</div><small>Frame sheet '+e(o.stages.sheet?.reference||'Pending')+'</small></article>';
  $('printRoot').innerHTML='<div class="fw-print">'+card(o.code,'WORK ORDER','Supervisor order card',o.units.length+' physical components')+o.units.map(u=>card(u.code,u.name+' · '+u.kind,u.opening+(u.shutter?' · Shutter '+u.shutter:'')+' · '+(u.polish?'WITH POLISH':'WITHOUT POLISH'),u.specification+(u.kind==='FRAME'?' · '+frameCubicLabel(u.frameCubic):''))).join('')+'</div>';document.body.classList.add('fw-printing');printTitle=document.title;document.title=o.code+' Workshop cards';window.print();document.title=printTitle;document.body.classList.remove('fw-printing');$('printRoot').innerHTML='';
 }
 function exportHistory(o){
  const cell=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replaceAll('"','""')+'"';
  const csv=[['Date/time','Order','Component','Stage','Action','Staff','Authenticated UID','Reference','Notes','Rework','Supervisor','Engineer'],...o.history.map(h=>[h.at,o.code,h.component,STEPS[h.stage],h.action,h.actor,h.authUid,h.reference,h.notes,h.rework,h.supervisor,h.engineer])].map(r=>r.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download=o.code+'-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 async function actions(a,b){
  if(busy)return;if(salesOnly&&!['factory-create','factory-issue','factory-labels'].includes(a))throw Error('Use the separate workshop portal.');const id=b.dataset.id,o=order(id),q=store.quotes.find(q=>q.id===id);
  switch(a){
   case 'factory-home':go('factory');break;
   case 'factory-goto-sales':go('factory-sales');break;
   case 'factory-goto-scan':go('scanner');break;
   case 'factory-search':query=$('fwSearch').value;filter=$('fwFilter').value;render(page);break;
   case 'factory-refresh':stopScan();await store.refreshOrders();render(page);toast('Work orders refreshed.');break;
   case 'factory-open':selected=id;go('factory-detail');break;
   case 'factory-create':{if(!q)throw Error('Quotation not found.');const existing=orders().find(x=>x.quotationId===q.id&&(!x.sourceWorkspace||x.sourceWorkspace===(store.uid||'LOCAL')));if(existing){if(salesOnly)issued(existing);else{selected=existing.id;go('factory-detail')}}else createModal(q);break}
   case 'factory-issue':{
    if(!q||!$('fwApprove')?.checked)throw Error('Confirm the approved final quotation before issuing a work order.');
    const plan=quotePlan(q,store.masters),v=data();for(const r of plan){r.framePolish=$('fwPolish-'+r.index+'-FRAME')?.value==='YES';r.doorPolish=$('fwPolish-'+r.index+'-DOOR')?.value==='YES'}
    const existing=orders().find(x=>x.quotationId===q.id&&(!x.sourceWorkspace||x.sourceWorkspace===(store.uid||'LOCAL')));if(existing)throw Error('A work order already exists for this quotation.');
    const created=createOrder(q,plan,v.actor,store.uid||'LOCAL');busy=true;
    try{await store.saveOrder(created,0);remember(v.actor);let linkError='';try{await store.save('quotes',q.id,{...q,status:'CONFIRMED',confirmedAt:new Date().toISOString(),workOrderId:created.id})}catch(err){linkError=err.message}closeModal();selected=created.id;if(salesOnly){go('register');issued(created)}else go('factory-detail');toast(linkError?'Order created, but quotation status could not be linked: '+linkError:'Work order issued with '+created.units.length+' unique piece barcodes.',!!linkError)}finally{busy=false}
    break}
   case 'factory-labels':if(o)printLabels(o);break;
   case 'factory-assign':if(o)await assignmentModal(o,b.dataset.code);break;
   case 'factory-save-assignment':{if(!o)throw Error('Order unavailable.');const uids=Array.from(document.querySelectorAll('.fw-assign-check:checked')).map(el=>el.value);const codes=b.dataset.code?[b.dataset.code]:o.units.map(u=>u.code);busy=true;try{await store.assignJobs(o.id,codes,uids);closeModal();render(page);toast('Worker access saved.')}finally{busy=false}break}
   case 'factory-order-step':if(o)stepModal(o,b.dataset.step);break;
   case 'factory-save-step':case 'factory-save-unit':{
    if(!o||Number(b.dataset.version)!==o.version)throw Error('Order changed while this dialog was open. Close and reopen the stage.');
    const v=data(),u=a.endsWith('unit')?o.units.find(x=>x.code===b.dataset.code):null;
    if(u&&Number(b.dataset.jobVersion||0)!==(u.jobVersion||0))throw Error('Worker updated this piece. Close and reopen the stage.');
    busy=true;try{if(u?.jobVersion)await store.saveJobProgress(u.code,u.jobVersion,b.dataset.op,v);else{const next=a.endsWith('step')?recordOrder(o,b.dataset.step,v):recordUnit(o,b.dataset.code,b.dataset.op,v);await store.saveOrder(next,o.version);}remember(v.actor);closeModal();render(page);toast('Stage saved successfully.')}finally{busy=false}break
   }
   case 'factory-scan-value':scanValue(id);break;
   case 'factory-camera':await camera();break;
   case 'factory-stop-camera':stopScan();render('scanner');break;
   case 'factory-unit-step':if(o)unitModal(o,o.units.find(u=>u.code===b.dataset.code),b.dataset.op);break;
   case 'factory-export':if(o)exportHistory(o);break;
  }
 }
 return {render,action:actions,stopScan,refresh,leave:()=>{page='';stopScan()}};
}
