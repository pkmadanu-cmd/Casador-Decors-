import {sanitizeFrameCubic} from './frame-cubic.mjs';
/* The worker projection intentionally contains no commercial data, other pieces, or
   quotation/customer records. Only the exact assigned barcode can be fetched. */
import {unitSteps,recordUnit} from './workflow.mjs';
const clone=x=>JSON.parse(JSON.stringify(x));
export const SALES_ROLES=['admin','sales'];
export const MANAGER_ROLES=['admin','supervisor'];
export const WORKER_ROLES=['operator','worker'];
export const isSales=r=>SALES_ROLES.includes(r);
export const isManager=r=>MANAGER_ROLES.includes(r);
export const isWorker=r=>WORKER_ROLES.includes(r);
const text=(x,n)=>String(x??'').slice(0,n);
export function normalizeAssignments(uids){
 if(!Array.isArray(uids)||uids.length>12||uids.some(x=>typeof x!=='string'||!x.trim()||x.length>128||x.includes('/')))throw Error('Choose up to 12 valid staff accounts.');
 return [...new Set(uids.map(x=>x.trim()))];
}
export function makeJob(order,unit,uids,existing=null){
 const assignedUids=normalizeAssignments(uids);
 if(!order.stages.handover||(order.stages.dispatch&&(!existing||assignedUids.length)))throw Error('Assign work after handover and before dispatch. Once dispatched only revocation is permitted.');
 if(existing){
  if(existing.code!==unit.code||existing.orderId!==order.id)throw Error('Job card identity mismatch.');
  return {...clone(existing),assignedUids,version:existing.version+1};
 }
 const frameCubic=unit.kind==='FRAME'?sanitizeFrameCubic(unit.frameCubic):null;
 return {...(frameCubic?{frameCubic}:{}),code:unit.code,orderId:order.id,name:text(unit.name,80),kind:unit.kind,opening:text(unit.opening,80),shutter:text(unit.shutter,80),specification:text(unit.specification,400),polish:!!unit.polish,
  frameSheet:text(order.stages.sheet?.reference,120),steps:unitSteps(unit),index:unit.index,started:!!unit.started,assignedUids,version:1,history:[]};
}
export function jobCanRead(job,uid){return !!job&&!!uid&&job.assignedUids.includes(uid)}
export function recordJob(job,action,data,uid){
 if(!job||!uid)throw Error('A signed-in staff member is required.');
 // Reuse exactly the same state machine, but never give it private order information.
 const unit={code:job.code,kind:job.kind,polish:job.polish,index:job.index,started:job.started};
 const fake={stages:{handover:{}},units:[unit],history:[],version:job.version};
 if(JSON.stringify(job.steps)!==JSON.stringify(unitSteps(unit)))throw Error('Invalid job route.');
 const next=recordUnit(fake,job.code,action,data);
 const h=next.history[0];const updated={...clone(job),index:next.units[0].index,started:next.units[0].started,version:next.version,
 history:[...job.history,{at:h.at,stage:h.stage,actor:h.actor,action:h.action,notes:h.notes,component:h.component,rework:h.rework||'',authUid:uid,revision:next.version}]};
 if(updated.history.length>550)throw Error('Job history limit reached. Ask the supervisor to review the job.');
 return updated;
}
// Manager-only combined view. Existing order snapshots remain compatible with older releases.
export function projectOrder(o,jobs){
 const out=clone(o);for(const u of out.units){const j=jobs[u.code];if(!j||j.orderId!==o.id)continue;
  u.index=j.index;u.started=j.started;u.jobVersion=j.version;u.assignedUids=[...j.assignedUids];
  for(const h of j.history)out.history.push({...h,jobEvent:true});
 }
 out.history.sort((a,b)=>String(a.at).localeCompare(String(b.at)));return out;
}
export function stripProjection(o){
 const out=clone(o);out.history=out.history.filter(h=>!h.jobEvent);for(const u of out.units){delete u.jobVersion;delete u.assignedUids}return out;
}
