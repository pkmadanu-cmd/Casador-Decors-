import {frameCubicFromQuote} from './frame-cubic.mjs';
/* Workshop state machine. Quotation prices are deliberately not copied. */
export const STEPS={
 confirmation:'Order confirmation',workOrder:'Work order issued',call:'Call confirmation',
 procure:'Raw material procurement',season:'Timber seasoning & preparation',rawPO:'Raw material purchase order',
 measure:'Manual site measurements',digital:'Digitalize measurements',sheet:'Frame sheet generation',labels:'Barcode / card printing',
 outsource:'Outsource frames or doors?',outPO:'Outsource purchase order',handover:'Handover to supervisor',
 framePrep:'Frame preparation',sand:'Sanding stage',press:'Pressing veneer / laminate',groove:'Groove stage',lock:'Lock cutting',
 polish:'Polish stage',qc:'Quality check',dispatch:'Dispatch',invoice:'Sales invoice',report:'Invoice report',
 install:'Site installation',signoff:'Installation confirmation',payment:'Installation payment',complete:'End / completion'
};
export const TRACK_A=['procure','season','rawPO'], TRACK_B=['measure','digital','sheet','labels','outsource','outPO'];
export const SALES=['confirmation','workOrder','call'], AFTER=['dispatch','invoice','report','install','signoff','payment','complete'];
const clean=(x,n=250)=>String(x??'').trim().slice(0,n);
const deep=x=>JSON.parse(JSON.stringify(x));
const date=()=>new Date().toISOString();
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const token=(s)=>clean(s,45).toUpperCase().replace(/[^A-Z0-9-]+/g,'-').replace(/^-|-$/g,'');
const pad=(n,k=2)=>String(n).padStart(k,'0');
const done=(o,k)=>!!o.stages[k];
export const unitSteps=(u)=>[...(u.kind==='FRAME'?['framePrep','sand']:['press','groove','lock']),...(u.polish?['polish']:[]),'qc'];
const isPolish=s=>/polish/i.test(String(s))&&!/without|no polish/i.test(String(s));
export function defaultPolish(item,kind,masters=[]){
 const cfg=item.config||item.original||{},f=cfg.frame||{},d=cfg.door||{};
 if(kind==='FRAME')return f.polish!==undefined?isPolish(f.polish):isPolish(f.finish);
 return isPolish(d.polish)||d.charges?.some(c=>{
 const r=masters.find(r=>r.id===c.id);return c.selected!=='NO'&&isPolish([r?.option,r?.finish_name_code,c.option,c.category].filter(Boolean).join(' '))||c.selected!=='NO'&&/surface finish/i.test([r?.category,c.category].join(' '))&&/pu|melamine|french/i.test([r?.option,c.option].join(' '));
 })||false;
}
function pieceKinds(i){const t=String(i.type).toUpperCase();return t==='SET'?['FRAME','DOOR']:t==='FRAME'?['FRAME']:['DOOR','DOOR/SHUTTER','SHUTTER'].includes(t)?['DOOR']:[]}
export function quotePlan(q,masters=[]){
 assert(q?.id&&q?.no&&q.customerName,'Save the quotation and customer details first.');
 assert(q.status!=='CANCELLED','Cancelled quotations cannot become work orders.');
 assert(Array.isArray(q.items)&&q.items.length,'The quotation has no items.');
 let qty=0;
 const rows=q.items.map((i,n)=>{
 const kinds=pieceKinds(i),count=Number(i.qty);
 assert(kinds.length,'Unsupported item type: '+i.type);
 assert(Number.isInteger(count)&&count>0,'Item '+(n+1)+' must have a whole-number physical quantity.');
 assert(Number(i.height)>0&&Number(i.width)>0,'Item '+(n+1)+' must have positive dimensions.');
 if(kinds.includes('FRAME')&&(i.source==='app'||i.source==='excel'))assert(frameCubicFromQuote(i),'Item '+(n+1)+' has no valid approved frame cubic snapshot. Review and save the item in Quotation Maker before issuing.');
 qty+=count*kinds.length;
 return {index:n+1,item:i,kinds,count,framePolish:defaultPolish(i,'FRAME',masters),doorPolish:defaultPolish(i,'DOOR',masters)};
 });
 assert(qty<=150,'Maximum 150 physical pieces per work order in this version. Split larger jobs into confirmed quotations.');
 return rows;
}
function event(o,stage,actor,action,note='',component='',details={}){
 o.history.push({at:date(),stage,actor:clean(actor,80),action,notes:clean(note,250),component,...details});
}
export function createOrder(q,plan,actor,namespace='LOCAL'){
 assert(clean(actor),'Enter your name.');assert(q.status!=='CANCELLED','Cancelled quotation.');
 // Stable per quotation and sales workspace: a repeated request cannot create another order.
 const prefix=token(q.no.replace(/^QT[/-]?/i,'')); let hash=2166136261;for(const c of String(namespace)){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619)}const suffix=namespace==='LOCAL'?'LOCAL':(hash>>>0).toString(36).toUpperCase();
 const code='WO-'+prefix+'-'+suffix;
 assert(code.length<=54,'Quotation number is too long for workshop labels.');
 const o={id:code,code,quotationId:q.id,sourceWorkspace:namespace,quotationNo:clean(q.no),customer:clean(q.customerName),project:clean(q.site),siteAddress:clean(q.siteAddress||q.address,300),createdAt:date(),createdBy:clean(actor,80),version:1,
  stages:{},units:[],history:[]};
 for(const r of plan){
 const i=r.item,c=i.config||i.original||{},f=c.frame||{},d=c.door||{};
 const frameCubic=frameCubicFromQuote(i);
 for(let j=1;j<=r.count;j++)for(const k of r.kinds){
 const piece=code+'-'+pad(r.index)+'-'+pad(j,3)+'-'+(k==='FRAME'?'F':'D');
 const spec=k==='FRAME'?[f.wood||f.woodMaterial,f.sh?[f.sh,f.shUnit].join(' '):f.sectionHeight,f.st?[f.st,f.stUnit].join(' '):f.sectionThickness,f.config||f.configuration]:[d.coreType,d.thickness||d.coreId,d.face||d.faceSpecification,d.veneerCode||d.laminateCode];
 const trim=v=>clean(v,100).replaceAll('|||',' ');
 const shutterH=Number(i.calculation?.doorH??i.calculation?.door?.heightMm??i.original?.calculatedDoorHeightMm),shutterW=Number(i.calculation?.doorW??i.calculation?.door?.widthMm??i.original?.calculatedDoorWidthMm);
 o.units.push({code:piece,kind:k,item:r.index,number:j,name:clean(i.doorName,80),opening:clean(i.height+' '+i.heightUnit+' × '+i.width+' '+i.widthUnit,80),
  shutter:k==='DOOR'&&Number.isFinite(shutterH)&&Number.isFinite(shutterW)&&shutterH>0&&shutterW>0?shutterH+' × '+shutterW+' MM':'',
  ...(k==='FRAME'&&frameCubic?{frameCubic:deep(frameCubic)}:{}),
  specification:spec.filter(Boolean).map(trim).join(' · '),description:clean(i.description,450),
  polish:k==='FRAME'?!!r.framePolish:!!r.doorPolish,index:0,started:false});
 }}
 assert(o.units.length>0,'No workshop components.');
 for(const k of ['confirmation','workOrder']){o.stages[k]={at:date(),actor:clean(actor,80)};event(o,k,actor,'COMPLETED')}
 return o;
}
export function readySteps(o){
 const open=[];
 if(!done(o,'call'))open.push('call');
 function next(track){const step=track.find(k=>!done(o,k));if(step)open.push(step)}
 next(TRACK_A);next(TRACK_B.slice(0,5));
 if(done(o,'outsource')&&o.stages.outsource.choice==='YES'&&!done(o,'outPO'))open.push('outPO');
 const prep=done(o,'call')&&TRACK_A.every(k=>done(o,k))&&TRACK_B.slice(0,5).every(k=>done(o,k))&&(o.stages.outsource.choice==='NO'||done(o,'outPO'));
 if(prep&&!done(o,'handover'))open.push('handover');
 if(done(o,'handover')&&o.units.every(u=>u.index===unitSteps(u).length)){
 const nextKey=AFTER.find(k=>!done(o,k));if(nextKey)open.push(nextKey);
 }
 return open;
}
export const completedUnits=o=>o.units.filter(u=>u.index===unitSteps(u).length).length;
export function currentUnit(o,u){
 if(!done(o,'handover'))return {label:'Awaiting handover',state:'WAITING'};
 const k=unitSteps(u)[u.index];return k?{key:k,label:STEPS[k],state:u.started?'IN PROGRESS':'WAITING'}:{label:'QC passed',state:'COMPLETE'};
}
export function stageNumber(o){
 if(done(o,'complete'))return 6;
 if(done(o,'report'))return 5;
 if(done(o,'handover')&&completedUnits(o)===o.units.length)return 4;
 if(done(o,'handover'))return 3;
 return done(o,'call')?2:1;
}
export function currentOrder(o){return ['','Sales & confirmation','Parallel preparation','Manufacturing & finishing','Dispatch & billing','Site installation & closure','Completed'][stageNumber(o)]}
export const GROUPS=[
 {n:1,title:'Sales & confirmation',icon:'file-earmark-check',steps:SALES},
 {n:2,title:'Parallel preparation',icon:'tools',steps:[...TRACK_A,...TRACK_B,'handover']},
 {n:3,title:'Manufacturing & finishing',icon:'hammer',steps:['framePrep','sand','press','groove','lock','polish','qc']},
 {n:4,title:'Dispatch & billing',icon:'truck',steps:AFTER.slice(0,3)},
 {n:5,title:'Site installation & closure',icon:'house-check',steps:AFTER.slice(3)}
];
export const REF_FIELDS={
 call:['reference','Contact / call reference'],
 procure:['reference','Material / procurement reference'],
 rawPO:['reference','Purchase order number'],
 measure:['reference','Site measurement reference'],
 digital:['reference','Digital measurement reference'],
 sheet:['reference','Frame sheet number'],
 outPO:['reference','Supplier purchase order number'],
 handover:['reference','Receiving supervisor'],
 dispatch:['reference','Dispatch / delivery challan number'],
 invoice:['reference','Sales invoice number'],
 report:['reference','Invoice report reference'],
 install:['reference','Installer / team name'],
 payment:['reference','Settlement / payment reference']
};
export function recordOrder(o,key,data){
 assert(readySteps(o).includes(key),'This stage is not ready or was already completed. Refresh the order.');
 const actor=clean(data.actor,80);assert(actor,'Enter the staff member name.');
 const rec={at:date(),actor,notes:clean(data.notes),reference:clean(data.reference,120)};
 if(REF_FIELDS[key])assert(rec.reference,'Enter '+REF_FIELDS[key][1].toLowerCase()+'.');
 if(key==='outsource'){assert(['YES','NO'].includes(data.choice),'Select outsourcing decision.');rec.choice=data.choice}
 if(key==='install'){assert(['FRAME','DOOR','BOTH'].includes(data.target),'Select installation scope.');rec.target=data.target}
 if(key==='report'){assert(['GENERATED','PENDING'].includes(data.reportStatus),'Select invoice report status.');assert(data.reportStatus==='GENERATED','Invoice report is still pending; record it after generation.');rec.reportStatus=data.reportStatus}
 if(key==='signoff'){rec.supervisor=clean(data.supervisor,80);rec.engineer=clean(data.engineer,80);assert(rec.supervisor&&rec.engineer,'Both site supervisor and site engineer sign-offs are required.')}
 const n=deep(o);n.stages[key]=rec;event(n,key,actor,'COMPLETED',rec.notes,'',{reference:rec.reference,...(rec.choice?{choice:rec.choice}:{}),...(rec.target?{target:rec.target}:{}),...(rec.supervisor?{supervisor:rec.supervisor,engineer:rec.engineer}:{})});n.version++;return n;
}
export function recordUnit(o,code,action,data){
 assert(done(o,'handover'),'Handover to supervisor must be completed first.');
 const n=deep(o),u=n.units.find(u=>u.code===code);assert(u,'Workshop component not found.');
 const steps=unitSteps(u),key=steps[u.index],actor=clean(data.actor,80);assert(key,'This component has already passed quality check.');assert(actor,'Enter staff member name.');
 if(action==='START'){assert(!u.started,'This stage is already in progress.');u.started=true;event(n,key,actor,'STARTED',data.notes,code)}
 else if(action==='COMPLETE'){assert(u.started,'Start this stage before completing it.');u.started=false;
  if(key==='qc'){assert(['PASS','FAIL'].includes(data.result),'Choose a quality check result.');if(data.result==='FAIL'){assert(clean(data.notes),'Record the quality issue for rework.');const prev=steps.indexOf(data.rework);assert(prev>=0&&prev<u.index,'Choose an earlier rework stage.');u.index=prev;event(n,key,actor,'FAILED / REWORK',data.notes,code,{rework:steps[prev]});}else{u.index++;event(n,key,actor,'PASSED',data.notes,code)}}
  else{u.index++;event(n,key,actor,'COMPLETED',data.notes,code)}
 }else throw Error('Unknown station action.');
 n.version++;return n;
}
export function findCode(orders,value){
 const c=clean(value,150).toUpperCase();
 for(const o of orders){if(o.code===c)return {order:o};const unit=o.units.find(u=>u.code===c);if(unit)return {order:o,unit}}
 return null;
}
