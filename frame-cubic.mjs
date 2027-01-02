// Technical stock-volume snapshot only. No rates, costs, customer or quote data.
const labels=['Verticals','Top Sill','Threshold','Window 1 verticals','Window 1 horizontals','Window 2 verticals','Window 2 horizontals'];
const num=(v)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000;
const round4=v=>Math.round(v*10000)/10000;
export function sanitizeFrameCubic(b){
 if(!b||!Array.isArray(b.members)||b.members.length<2||b.members.length>7)return null;
 const members=[];
 for(const m of b.members){
  if(!m||!labels.includes(m.label)||!num(m.lengthFt)||!num(m.widthIn)||!num(m.depthIn)||!num(m.cft)||!Number.isInteger(m.nos)||m.nos<1||m.nos>2||m.lengthFt<=0||m.widthIn<=0||m.depthIn<=0||m.cft<=0)return null;
  members.push({label:m.label,lengthFt:m.lengthFt,widthIn:m.widthIn,depthIn:m.depthIn,nos:m.nos,cft:round4(m.cft)});
 }
 if(new Set(members.map(m=>m.label)).size!==members.length||!members.some(m=>m.label==='Verticals')||!members.some(m=>m.label==='Top Sill'))return null;
 if(![b.rawCft,b.wasteRate,b.wasteCft,b.totalCft].every(num)||b.rawCft<=0||b.totalCft<=0)return null;
 if(Math.abs(members.reduce((n,m)=>n+m.cft,0)-b.rawCft)>.001||Math.abs(b.rawCft+b.wasteCft-b.totalCft)>.001||Math.abs(b.rawCft*b.wasteRate/100-b.wasteCft)>.001)return null;
 return {members,rawCft:round4(b.rawCft),wasteRate:b.wasteRate,wasteCft:round4(b.wasteCft),totalCft:round4(b.totalCft)};
}
export function frameCubicFromQuote(item){
 const c=item?.calculation||{};
 if(c.frameBreakdown)return sanitizeFrameCubic(c.frameBreakdown);
 // Imported Excel quotes contain historical physical dimensions and cubic totals.
 // Never recalculate old quotes from a newer Master Data catalog; strip all price rows.
 const f=c.frame;
 if(!f||!Array.isArray(f.breakdown))return null;
 const members=f.breakdown.filter(m=>labels.includes(m.label)&&m.nos>0).map(m=>({label:m.label,lengthFt:m.length,widthIn:m.width,depthIn:m.depth,nos:m.nos,cft:m.quantity}));
 return sanitizeFrameCubic({members,rawCft:f.rawCft,wasteRate:f.wastagePercent,wasteCft:f.wastageCft,totalCft:f.cft});
}
export function frameMaterialSummary(units){
 const groups=new Map();let missing=0,covered=0,raw=0,waste=0,total=0;
 for(const u of units||[]){
  if(u.kind!=='FRAME')continue;
  const b=sanitizeFrameCubic(u.frameCubic);if(!b){missing++;continue;}
  covered++;raw+=b.rawCft;waste+=b.wasteCft;total+=b.totalCft;
  const k=String(u.item??u.code);let g=groups.get(k);
  if(!g){g={name:String(u.name||'Frame'),count:0,b,raw:0,waste:0,total:0};groups.set(k,g)}
  g.count++;g.raw+=b.rawCft;g.waste+=b.wasteCft;g.total+=b.totalCft;
 }
 return {groups:[...groups.values()].map(g=>({...g,raw:round4(g.raw),waste:round4(g.waste),total:round4(g.total)})),missing,covered,raw:round4(raw),waste:round4(waste),total:round4(total)};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(v,p=2)=>Number(v).toFixed(p);
export function frameCubicHtml(value){
 const b=sanitizeFrameCubic(value);
 if(!b)return '<div class="fw-cubic"><h4>Frame cubic calculation</h4><p class="notice">No approved frame cubic snapshot was saved with this component. Confirm timber requirements against the approved frame sheet.</p></div>';
 const tr=(m)=>'<tr><td>'+esc(m.label)+'</td>'+[m.lengthFt,m.widthIn,m.depthIn,m.nos,m.cft].map(v=>'<td class="numeric">'+f(v)+'</td>').join('')+'</tr>';
 const total=(label,v,cls='')=>'<tr class="'+cls+'"><th scope="row" colspan="5">'+esc(label)+'</th><td class="numeric">'+f(v)+'</td></tr>';
 return '<div class="fw-cubic"><h4>Frame cubic calculation</h4><div class="table-wrap"><table class="data-table fw-cubic-table"><thead><tr><th>Item Description</th><th class="numeric">L′ (ft)</th><th class="numeric">W″ (in)</th><th class="numeric">D″ (in)</th><th class="numeric">Nos.</th><th class="numeric">Qty (C.ft)</th></tr></thead><tbody>'+b.members.map(tr).join('')+total('Volume in Cubic feet (C.ft)',b.rawCft)+total('Wastage '+b.wasteRate+'%',b.wasteCft)+total('Total C.ft.',b.totalCft,'fw-cubic-total')+'</tbody></table></div><p class="fw-muted">Commercial stock sizes per frame · exact total '+f(b.totalCft,4)+' C.ft. Display rounded to two decimals. Confirm actual cutting dimensions from the approved frame sheet.</p></div>';
}
export function frameMaterialsHtml(units){
 const t=frameMaterialSummary(units);if(!t.covered&&!t.missing)return '';
 return '<section class="card-panel"><div class="panel-heading"><div><h2>Frame timber requirements</h2><p>Approved quotation snapshot · physical frames only</p></div></div>'+
 (t.covered?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Frame / item</th><th class="numeric">Frames</th><th class="numeric">Raw C.ft</th><th class="numeric">Wastage C.ft</th><th class="numeric">Total C.ft</th></tr></thead><tbody>'+t.groups.map(g=>'<tr><td>'+esc(g.name)+'</td><td class="numeric">'+g.count+'</td><td class="numeric">'+f(g.raw,4)+'</td><td class="numeric">'+f(g.waste,4)+'</td><td class="numeric">'+f(g.total,4)+'</td></tr>').join('')+'<tr class="fw-cubic-total"><td><b>Known total</b></td><td class="numeric">'+t.covered+'</td><td class="numeric">'+f(t.raw,4)+'</td><td class="numeric">'+f(t.waste,4)+'</td><td class="numeric">'+f(t.total,4)+'</td></tr></tbody></table></div>'+t.groups.map(g=>'<details class="fw-cubic-detail"><summary>'+esc(g.name)+' · '+g.count+' frame(s) · '+f(g.b.totalCft,4)+' C.ft per frame</summary>'+frameCubicHtml(g.b)+'</details>').join(''):'')+
 (t.missing?'<p class="notice">'+t.missing+' frame(s) lack a saved cubic snapshot; the known totals exclude them. Review the approved frame sheets before procurement.</p>':'')+'<p class="fw-muted">Frame timber only; excludes separate architrave and shutter materials.</p></section>';
}
export function frameCubicLabel(b){
 const v=sanitizeFrameCubic(b);return v?'Frame timber: '+f(v.rawCft,4)+' raw + '+f(v.wasteCft,4)+' waste ('+v.wasteRate+'%) = '+f(v.totalCft,4)+' C.ft':'Frame timber: see approved frame sheet';
}
