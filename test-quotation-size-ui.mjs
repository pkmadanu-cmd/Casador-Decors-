// DOM-light smoke test for the actual quotation form renderers and input handler.
// Does not log in or connect to Firebase.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {estimate,generalFixId,group,rate} from './engine.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('./excel-data.json',import.meta.url)));
const rows=seed.masterRows;
const base=fileURLToPath(new URL('.',import.meta.url));
let source=fs.readFileSync(new URL('./app.mjs',import.meta.url),'utf8').split("document.addEventListener('click',action);")[0];
source=source.replace(/from '\.\/([^']+)'/g,(_,f)=>"from '"+pathToFileURL(path.join(base,f)).href+"'");
source+="\nexport {frameForm,doorForm,renderItemStep,renderReviewStep,renderPrice,handleItemInput,itemTable,paper,commitItem,breakdown};export function init(s,i,q){seed=s;store={masters:s.masterRows,settings:s.settings};item=i;quote=q;itemEdit=-1;} export function current(){return item;}";
const ui=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const el={};const node=k=>el[k]??={innerHTML:'',value:'',textContent:'',checked:false,open:false,querySelector(){return null}};
globalThis.document={getElementById:node,querySelector:node,querySelectorAll:()=>[]};
const core=group(rows,'DOOR CORE RATE').find(r=>r.door_thickness===38&&rate(r)!==null);
const item={type:'SET',doorName:'MD',height:2100,heightUnit:'MM',width:1050,widthUnit:'MM',qty:1,qtyUnit:'SETS',fixingId:generalFixId(rows,'SET'),fixingSource:'MASTER',priceMode:'ESTIMATE',overrides:{},frame:{wood:'TEAK',sh:118,shUnit:'MM',st:68,stUnit:'MM',rebate:12,config:'WITH THRESHOLD',polish:'WITHOUT POLISH'},door:{coreId:core.id,leafType:'AUTO',face:'NONE',doorFinalMargin:0,charges:[],sizeMode:'AUTO',sizeHeight:'',sizeWidth:'',sizeUnit:'MM'}};
ui.init(seed,item,{items:[],no:'TRAINING'});
assert(ui.frameForm().includes('frameCubicTable'));assert(ui.doorForm().includes('Enter actual shutter size'));
ui.renderItemStep();assert(node('quoteBody').innerHTML.includes('Description &amp; specification'));assert(node('quoteBody').innerHTML.includes('id="descriptionSizes"'));assert(node('descriptionSizes').innerHTML.includes('2100 MM × 1050 MM'));assert(node('descriptionSizes').innerHTML.includes('1988 × 938 MM'));assert.equal(node('autoDoorHeight').value,1988);assert.equal(node('autoDoorWidth').value,938);assert(node('frameCubicTable').innerHTML.includes('2.41'));assert(node('frameCubicTable').innerHTML.includes('Threshold'));
ui.handleItemInput({dataset:{i:'door.sizeMode'},tagName:'SELECT',value:'MANUAL'},true);
assert.equal(item.door.sizeHeight,1988);assert.equal(item.door.sizeWidth,938);assert(ui.doorForm().includes('data-i="door.sizeHeight"'));
ui.handleItemInput({dataset:{i:'door.sizeHeight'},tagName:'INPUT',value:'2000'},false);
ui.handleItemInput({dataset:{i:'door.sizeWidth'},tagName:'INPUT',value:'900'},false);
assert(node('doorSizeReadout').innerHTML.includes('2000 × 900 MM'));assert(node('itemSummary').innerHTML.includes('Entered shutter: 2000 × 900 mm'));
const out=estimate(item,rows);
const saved={...item,description:'Custom finish & <special> note',calculation:out};
assert(node('descriptionSizes').innerHTML.includes('2000 × 900 MM'));
const descCell=(html,cls)=>html.match(new RegExp('<td class="'+cls+'">([\\s\\S]*?)</td>'))?.[1]||'';
const frame={...saved,type:'FRAME'},door={...saved,type:'DOOR/SHUTTER'};
// Both the editable Added quotation items and read-only Final quotation
// review keep the dimensions in the left-hand column.
for(const i of [saved,frame,door]){
 for(const edit of [true,false]){
 const html=ui.itemTable([i],edit);
 assert.equal(descCell(html,'description'),'Custom finish &amp; &lt;special&gt; note');
 assert(!html.includes('class="description-size-block"'));
 const left=html.match(/<td><b>MD<\/b><br>([\s\S]*?)<\/td>/)?.[1]||'';
 assert(left.includes('2100 MM × 1050 MM'));
 if(i.type==='FRAME')assert(!left.includes('Shutter:'));
 else assert(left.includes('Shutter: 2000 × 900 MM'));
 assert.equal(html.includes('data-action="edit-item"'),edit);
 }
}
// Both preview and print call the same paper renderer. Keep dimensions in
// the left-hand column, not the customer-facing specification cell.
for(const i of [saved,frame,door]){
 const html=ui.paper({...seed.quotes[0],items:[i]});
 const cell=descCell(html,'paper-desc');
 assert.equal(cell,'Custom finish &amp; &lt;special&gt; note');
 assert(!html.includes('class="description-size-block"'));
 const left=html.match(/<td><b>MD<\/b><br>SIZE — ([\s\S]*?)<\/td>/)?.[1]||'';
 assert(left.includes('2100 MM × 1050 MM'));
 if(i.type==='FRAME')assert(!left.includes('Shutter:'));
 else assert(left.includes('Shutter: 2000 × 900 MM'));
}
ui.init(seed,item,{...seed.quotes[0],items:[saved]});
ui.renderReviewStep();
const review=node('quoteBody').innerHTML;
assert(review.includes('Final quotation review'));
assert.equal(descCell(review,'description'),'Custom finish &amp; &lt;special&gt; note');
assert(!review.includes('class="description-size-block"'));
assert(review.includes('2100 MM × 1050 MM'));
assert(review.includes('Shutter: 2000 × 900 MM'));
ui.init(seed,item,{items:[],no:'TRAINING'});
for(const q of seed.quotes){
 for(const i of q.items){
  for(const edit of [true,false]){
  const added=ui.itemTable([i],edit);
  assert(!added.includes('class="description-size-block"'));
  assert(descCell(added,'description')===String(i.description??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  assert(added.includes(i.height+' '+i.heightUnit+' × '+i.width+' '+i.widthUnit));
  if(i.type!=='FRAME')assert(added.includes('Shutter: '+i.calculation.door.heightMm+' × '+i.calculation.door.widthMm+' MM'));
  }
  const paper=ui.paper({...q,items:[i]});
  assert(!paper.includes('class="description-size-block"'));
  assert(descCell(paper,'paper-desc')===String(i.description??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  assert(paper.includes('SIZE — '+i.height+' '+i.heightUnit+' × '+i.width+' '+i.widthUnit));
  if(i.type!=='FRAME')assert(paper.includes('Shutter: '+i.calculation.door.heightMm+' × '+i.calculation.door.widthMm+' MM'));
 }
}
ui.handleItemInput({dataset:{i:'door.sizeHeight'},tagName:'INPUT',value:'',},false);
assert(node('descriptionSizes').innerHTML.includes('Enter valid shutter dimensions'));
assert(!node('descriptionSizes').innerHTML.includes('2000 × 900 MM'));
ui.handleItemInput({dataset:{i:'door.sizeHeight'},tagName:'INPUT',value:'2000'},false);

ui.handleItemInput({dataset:{i:'door.sizeMode'},tagName:'SELECT',value:'AUTO'},true);
assert.equal(node('autoDoorHeight').value,1988);assert.equal(node('autoDoorWidth').value,938);assert(node('descriptionSizes').innerHTML.includes('1988 × 938 MM'));
console.log('PASS: actual form HTML + DOM-light live table, auto/manual height/width events, live Description & specification sizes, clean Added quotation items, clean Final quotation review, and clean customer preview/print cells, all imported quotes, custom descriptions, invalid sizes and auto reset.');
