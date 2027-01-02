import {frameCubicHtml} from './frame-cubic.mjs';
import {STEPS} from './workflow.mjs';
import {decodeImage} from './barcode.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<i class="bi bi-'+n+'" aria-hidden="true"></i>';
export function createWorkerUI({store,toast,preview=false}){
 let job=null,stream=null,timer=null,camEpoch=0,requestEpoch=0,busy=false,active=true;
 const who=()=>String(store.member?.name||store.auth?.currentUser?.email||'Workshop staff');
 const header=()=>'<div class="worker-welcome"><div><span class="worker-overline">WORKER TERMINAL</span><h2>Scan your job card</h2><p>Only assigned physical components can be opened.</p></div><div class="worker-avatar">'+icon('person-badge')+'</div></div>';
 function stopCamera(){camEpoch++;if(timer)clearTimeout(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;const v=$('workerVideo');if(v){v.srcObject=null;v.hidden=true;}if($('workerCamPlaceholder'))$('workerCamPlaceholder').hidden=false;if($('workerGuide'))$('workerGuide').hidden=true;}
 function setMessage(msg,error=false){const el=$('workerMessage');if(el){el.textContent=msg;el.className=error?'worker-message worker-error':'worker-message'}}
 function clear(){requestEpoch++;job=null;busy=false;stopCamera();if($('workerResult'))$('workerResult').innerHTML='';if($('workerCode'))$('workerCode').value='';setMessage('');}
 function render(){
  active=true;clear();
  $('content').innerHTML='<div class="worker-layout">'+header()+(preview?'<div class="fw-mode local">Preview only · a sample job is simulated. No private orders are loaded or changed.</div>':'<div class="worker-signed"><span>'+icon('shield-check')+' Signed in: '+esc(who())+'</span><span>Assigned access</span></div>')+
   '<section class="worker-card"><div class="worker-camera" id="workerCamera"><video id="workerVideo" autoplay playsinline muted hidden></video><div id="workerCamPlaceholder">'+icon('upc-scan')+'<strong>Position a physical barcode here</strong><small>Hold the printed label steady and flat.</small></div><div id="workerGuide" class="fw-scan-guide" hidden></div></div><div class="worker-camera-actions"><button id="workerCameraStart" type="button" class="btn btn-primary">'+icon('camera')+' Start camera</button><button id="workerCameraStop" type="button" class="btn btn-light">Stop</button></div><small class="worker-help">Camera needs HTTPS or localhost. You can also type the code or use a handheld scanner.</small><form id="workerLookup" class="worker-lookup"><label for="workerCode">Workshop barcode</label><div><input class="form-control" id="workerCode" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="90" placeholder="WO-…"><button class="btn btn-primary" type="submit">Find job</button></div></form>'+(preview?'<button type="button" id="workerExample" class="btn btn-outline-primary">Try example job</button>':'')+'<p id="workerMessage" class="worker-message" role="status"></p></section><div id="workerResult"></div><p class="worker-footer">'+icon('lock')+' Only assigned job cards are available. No quotation or order register.</p></div>';
  $('workerLookup').onsubmit=ev=>{ev.preventDefault();lookup($('workerCode').value)};
  $('workerCameraStart').onclick=camera;$('workerCameraStop').onclick=stopCamera;
  if(preview)$('workerExample').onclick=()=>lookup('WO-DEMO-0001-F');
 }
 async function lookup(code){
  if(!active||busy)return;
  clear();const request=++requestEpoch;
  const value=String(code||'').trim().toUpperCase();$('workerCode').value=value;setMessage('Checking assigned job…');
  try{
   const next=await store.getAssignedJob(value);
   if(!active||request!==requestEpoch)return;
   job=next;renderJob();setMessage('Job card found.');$('workerResult').scrollIntoView?.({behavior:'smooth',block:'start'});
  }catch(err){if(active&&request===requestEpoch){job=null;$('workerResult').innerHTML='';setMessage(err.message,true)}}
 }
 function renderJob(){
  if(!job)return;const key=job.steps[job.index],label=key?STEPS[key]:'Quality check passed';
  const state=key?(job.started?'IN PROGRESS':'READY'):'COMPLETE';
  const info=[['Component',job.kind],['Opening size',job.opening],...(job.shutter?[['Shutter size',job.shutter]]:[]),['Frame sheet',job.frameSheet||'—'],['Polish',job.polish?'With polish':'Without polish']];
  $('workerResult').innerHTML='<section class="worker-card worker-job"><div class="worker-job-head"><span class="fw-icon">'+icon(job.kind==='FRAME'?'bounding-box':'door-open')+'</span><div><small>Assigned component</small><h3>'+esc(job.name)+' · '+esc(job.kind)+'</h3><code>'+esc(job.code)+'</code></div><button class="btn btn-light" id="workerClearJob" type="button" aria-label="Close job">×</button></div><div class="worker-spec">'+info.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'+(job.specification?'<p class="worker-material"><b>Material / specification</b><br>'+esc(job.specification)+'</p>':'')+(job.kind==='FRAME'?frameCubicHtml(job.frameCubic):'')+'<div class="worker-current"><div><small>Current manufacturing station</small><h3>'+esc(label)+'</h3></div><span class="fw-badge '+(!key?'good':'active')+'">'+state+'</span></div><div class="fw-progress"><span style="width:'+100*job.index/job.steps.length+'%"></span></div><div class="fw-mini-steps">'+job.steps.map((k,i)=>'<span class="'+(i<job.index?'done':i===job.index?'current':'')+'">'+icon(i<job.index?'check-circle-fill':'circle')+' '+esc(STEPS[k])+'</span>').join('')+'</div>'+
   (key?'<form id="workerStage"><label class="fw-field">Work notes (optional)<textarea id="workerNotes" class="form-control" rows="2" maxlength="250" placeholder="Record an issue or remark"></textarea></label>'+(key==='qc'&&job.started?'<label class="fw-field">Quality result<select id="workerQC" class="form-select" required><option value="">Choose result</option><option value="PASS">Pass</option><option value="FAIL">Fail / rework</option></select></label><label class="fw-field" id="workerReworkWrap" hidden>Return to station<select id="workerRework" class="form-select"><option value="">Choose earlier station</option>'+job.steps.slice(0,job.index).map(k=>'<option value="'+esc(k)+'">'+esc(STEPS[k])+'</option>').join('')+'</select></label>':'')+'<button class="btn btn-primary worker-stage-btn" type="submit">'+icon(job.started?'check2-circle':'play-circle')+' '+(job.started?'Complete ':'Start ')+esc(label)+'</button></form>':'<div class="fw-mode live">'+icon('check-circle-fill')+' QC passed. This component is ready for supervisor review.</div>')+
   '<button class="btn btn-light worker-next" id="workerScanNext" type="button">'+icon('upc-scan')+' Scan next component</button></section>';
  $('workerClearJob').onclick=clear;$('workerScanNext').onclick=()=>{clear();$('workerCode').focus()};
  if($('workerQC'))$('workerQC').onchange=()=>{$('workerReworkWrap').hidden=$('workerQC').value!=='FAIL';$('workerRework').required=$('workerQC').value==='FAIL';$('workerNotes').required=$('workerQC').value==='FAIL'};
  if($('workerStage'))$('workerStage').onsubmit=save;
 }
 async function save(ev){
  ev.preventDefault();if(busy||!job)return;
  const current=job,request=requestEpoch;
  const data={notes:$('workerNotes')?.value||'',result:$('workerQC')?.value||'',rework:$('workerRework')?.value||'',actor:who()};
  if(data.result==='FAIL'&&(!data.notes.trim()||!data.rework)){setMessage('Describe the quality issue and choose a rework stage.',true);return;}
  busy=true;const button=ev.target.querySelector('button');if(button)button.disabled=true;
  try{
   const result=await store.saveJobProgress(current.code,current.version,current.started?'COMPLETE':'START',data);
   if(!active||request!==requestEpoch)return;
   job=result;renderJob();setMessage('Stage recorded successfully.');toast('Stage recorded successfully.');
  }catch(err){
   if(!active||request!==requestEpoch)return;job=null;$('workerResult').innerHTML='';setMessage('Stage was not recorded. Scan the job again. '+err.message,true);
  }finally{busy=false;if(button)button.disabled=false;}
 }
 async function camera(){
  if(stream||busy)return;
  if(!navigator.mediaDevices?.getUserMedia){setMessage('Camera unavailable. Use HTTPS or type the barcode.',true);return;}
  clear();const epoch=++camEpoch;
  try{
   const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
   if(!active||epoch!==camEpoch){opened.getTracks().forEach(t=>t.stop());return}
   stream=opened;const video=$('workerVideo');video.srcObject=stream;video.hidden=false;$('workerCamPlaceholder').hidden=true;$('workerGuide').hidden=false;await video.play();
   setMessage('Camera ready. Align the barcode in the guide.');
   let detector=null;if(globalThis.BarcodeDetector)try{const formats=await BarcodeDetector.getSupportedFormats();if(formats.includes('code_128'))detector=new BarcodeDetector({formats:['code_128']})}catch{}
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   async function tick(){
    if(!stream||epoch!==camEpoch||!active)return;
    try{
     if(video.readyState>=2){
      let value='';if(detector)try{const codes=await detector.detect(video);value=codes.find(c=>c.rawValue?.startsWith('WO-'))?.rawValue||''}catch{}
      if(!value&&video.videoWidth){canvas.width=Math.min(video.videoWidth,1600);canvas.height=Math.max(1,Math.round(video.videoHeight*canvas.width/video.videoWidth));ctx.drawImage(video,0,0,canvas.width,canvas.height);value=decodeImage(ctx.getImageData(0,0,canvas.width,canvas.height))}
      if(value?.startsWith('WO-')&&epoch===camEpoch){stopCamera();lookup(value);return}
     }
    }catch(error){console.warn('Camera frame unavailable',error)}
    if(stream&&epoch===camEpoch)timer=setTimeout(tick,230);
   }tick();
  }catch(err){stopCamera();if(active)setMessage('Camera unavailable: '+err.message+'. Type the barcode instead.',true)}
 }
 return {render,stop:()=>{active=false;clear()},stopCamera,clear};
}
