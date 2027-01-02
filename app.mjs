import {createLoginUI} from './login-ui.mjs';
import {createFactoryUI} from './factory-ui.mjs';
import {DataStore} from './store.mjs';
import {parseMasterFile,planImport} from './master-import.mjs';
import {number,optional,round,money,mm,ft,active,rate,group,byId,fixingInfo,generalFixId,estimate,calculateTotals,makeDescription} from './engine.mjs';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x)), uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const unique=a=>[...new Set(a.filter(x=>x!==null&&x!==undefined&&String(x).trim()!==''))];
const units=['MM','CM','INCH','FEET'], dateToday=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmtDate=s=>{if(!s)return '—';let [y,m,d]=String(s).slice(0,10).split('-');return d&&m?d+'/'+m+'/'+y:String(s)};
const addDate=(s,n)=>{const d=new Date(s+'T12:00:00');if(isNaN(d))return '';d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const get=(o,k)=>k.split('.').reduce((a,b)=>a?.[b],o), set=(o,k,v)=>{let p=k.split('.'),a=o;p.slice(0,-1).forEach(b=>{a[b]??={};a=a[b]});a[p.at(-1)]=v};
const objVal=(o,k)=>get(o,k)??'';
let factoryUI;
let seed,store,page='dashboard',quote=null,item=null,itemEdit=-1,step=1,dirty=false,toastTimer,masterPage=0,masterFilter='',masterSearch='',customerSearch='',quoteSearch='',quoteFilter='',modalData=null,saving=false,initialError='';
const titles={dashboard:'Dashboard',quotation:'Quotation Maker',register:'Quotation Register',customers:'Customer Master',masters:'Master Data',settings:'Settings',factory:'Work order tracking',scanner:'Workshop barcode scanner','factory-sales':'Sales & confirmation','factory-prep':'Parallel preparation','factory-production':'Manufacturing & finishing','factory-dispatch':'Dispatch & billing','factory-install':'Site installation & closure','factory-detail':'Work order details'};
const rows=()=>store.masters, gr=(t,c)=>group(rows(),t,c), opts=(t,c)=>unique(gr(t,c).map(r=>r.option));
const masterLabel=r=>{
 if(!r)return '—';
 if(r.master_type==='FRAME RATE')return [r.wood_material,[r.section_height,r.section_height_unit].filter(Boolean).join(' ')+' × '+[r.section_thickness,r.section_thickness_unit].filter(Boolean).join(' '),'Stock '+r.standard_frame_height+' '+(r.frame_height_unit||'FEET')].filter(Boolean).join(' · ');
 if(r.master_type==='ARCHITRAVE RATE')return [r.wood_material,r.position,r.section_height+' '+r.section_height_unit+' × '+r.section_thickness+' '+r.section_thickness_unit].filter(Boolean).join(' · ');
 if(r.master_type==='DOOR CORE RATE')return r.core_type+' · '+r.door_thickness+' '+r.door_thickness_unit;
 if(r.master_type==='LAMINATE')return [r.company_name,r.laminate_thickness+' '+r.laminate_thickness_unit,r.standard_frame_height&&r.standard_width?r.standard_frame_height+' × '+r.standard_width+' ft':'Size not set',r.laminate_code].filter(Boolean).join(' · ');
 if(r.master_type==='VENEER')return [r.veneer_type,r.finish_name_code].filter(Boolean).join(' · ');
 return [r.category,r.option,r.face_specification,r.finish_name_code].filter(x=>x!==null&&x!==undefined&&x!=='').join(' · ')||r.master_type;
};
const rateLabel=r=>r.rate_basis==='PERCENTAGE'?(rate(r)===null?'Not set':rate(r)+'%'):money(rate(r))+(r.rate_basis?' / '+r.rate_basis:'');
const statusTag=s=>'<span class="tag '+esc(String(s||'DRAFT').toLowerCase())+'">'+esc(s||'DRAFT')+'</span>';
const pair=(value,label)=>({value,label});
const selections=(a,v,placeholder='Select option')=>(placeholder!==null?'<option value="">'+esc(placeholder)+'</option>':'')+a.map(x=>typeof x==='object'?x:pair(x,x)).map(x=>'<option value="'+esc(x.value)+'"'+(String(v??'')===String(x.value)?' selected':'')+'>'+esc(x.label)+'</option>').join('');
function field(label,scope,k,value,options={}){
 const kind=options.type||'text', cls=options.span?' span-'+options.span:'', attrib='data-'+scope+'="'+esc(k)+'" id="'+esc(scope+'-'+k.replaceAll('.','-'))+'"';
 const lab='<label for="'+esc(scope+'-'+k.replaceAll('.','-'))+'">'+esc(label)+(options.required?' <span class="required">*</span>':'')+'</label>';
 const flags=(options.required?' required':'')+(options.readonly?' readonly':'')+(options.disabled?' disabled':'');
 let html=kind==='select'?'<select class="form-select" '+attrib+flags+'>'+selections(options.items||[],value,options.placeholder===undefined?'Select option':options.placeholder)+'</select>':kind==='textarea'?'<textarea class="form-control" '+attrib+' rows="'+(options.rows||3)+'"'+flags+'>'+esc(value)+'</textarea>':'<input class="form-control" '+attrib+' type="'+esc(kind)+'" value="'+esc(value??'')+'"'+flags+(options.min!==undefined?' min="'+options.min+'"':'')+(options.max!==undefined?' max="'+options.max+'"':'')+(kind==='number'?' step="any"':'')+(options.placeholder?' placeholder="'+esc(options.placeholder)+'"':'')+(options.list?' list="'+esc(options.list)+'"':'')+'>';
 return '<div class="field'+cls+'">'+lab+(options.before||'')+html+(options.hint?'<small>'+esc(options.hint)+'</small>':'')+'</div>';
}
const qf=(label,k,o={})=>field(label,'q',k,objVal(quote,k),o);
const iff=(label,k,o={})=>field(label,'i',k,objVal(item,k),o);
const sel=(items,more={})=>({type:'select',items,...more});
const nm=(more={})=>({type:'number',min:0,...more});
const ck=(label,k,scope='i',data=item)=>'<label class="check-field"><input type="checkbox" data-'+scope+'="'+esc(k)+'" '+(get(data,k)?'checked':'')+'> '+esc(label)+'</label>';
function dimension(label,key,unitKey,obj=item,scope='i'){
 return '<div class="field"><label>'+esc(label)+'</label><div class="input-pair"><input type="number" min="0" step="any" class="form-control" aria-label="'+esc(label)+'" data-'+scope+'="'+esc(key)+'" value="'+esc(get(obj,key)??'')+'"><select class="form-select" aria-label="'+esc(label+' unit')+'" data-'+scope+'="'+esc(unitKey)+'">'+selections(units,get(obj,unitKey),null)+'</select></div></div>';
}
const mOptions=(t,pred=()=>true)=>gr(t).filter(pred).map(r=>pair(r.id,masterLabel(r)+' — '+rateLabel(r)));
function toast(message,error=false){clearTimeout(toastTimer);const e=$('toast');e.textContent=message;e.style.background=error?'#923b3b':'#1b3b4a';e.hidden=false;toastTimer=setTimeout(()=>e.hidden=true,4800)}
function showModal(title,html,data){modalData=data||null;$('modalTitle').textContent=title;$('modalContent').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
function closeModal(){if($('modal').open)$('modal').close();modalData=null}
function go(p){if(!['dashboard','quotation','register','customers','masters','settings'].includes(p))return;factoryUI?.stopScan();page=p;if(p==='quotation'&&!quote)startNew(false);else render();$('sidebar').classList.remove('open');window.scrollTo(0,0)}
function updateTop(){
 $('pageTitle').textContent=titles[page];document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 $('topDate').textContent=new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
 $('financialYear').textContent='FY '+(store?.settings.financial_year||'');
 $('footerMode').textContent=store?.cloud?'Firebase workspace':'Local mode • stored in this browser';
}
function render(){if(!store)return;updateTop();factoryUI?.stopScan();factoryUI?.leave();const handlers={dashboard:renderDashboard,quotation:renderQuote,register:renderRegister,customers:renderCustomers,masters:renderMasters,settings:renderSettings};handlers[page]()}
function renderDashboard(){
 const qs=store.quotes, sum=(k,arr=qs)=>arr.reduce((s,q)=>s+number(q.totals?.[k]),0);
 const stats=[['Total quotations',qs.length,'bi-files'],['Draft quotations',qs.filter(q=>q.status==='DRAFT').length,'bi-pencil-square'],['Confirmed',qs.filter(q=>q.status==='CONFIRMED').length,'bi-check-circle'],['Pipeline subtotal',money(sum('subtotal')),'bi-graph-up'],['Total GST',money(sum('tax')),'bi-receipt'],['Grand total',money(sum('grand')),'bi-currency-rupee']];
 const statuses=['DRAFT','CONFIRMED','CANCELLED'];const statusRows=statuses.map(s=>{const a=qs.filter(q=>q.status===s);return '<tr><td>'+statusTag(s)+'</td><td class="numeric">'+a.length+'</td><td class="numeric">'+money(sum('subtotal',a))+'</td><td class="numeric">'+money(sum('tax',a))+'</td><td class="numeric strong">'+money(sum('grand',a))+'</td></tr>'}).join('');
 const recent=[...qs].sort((a,b)=>b.date.localeCompare(a.date)||b.no.localeCompare(a.no)).slice(0,8);
 $('content').innerHTML='<div class="panel-heading"><div><h2>Executive Quotation Dashboard</h2><p>Quotation pipeline and validity tracker · Financial Year '+esc(store.settings.financial_year)+'</p></div><button class="btn btn-outline-primary" data-page="register">Open quotation register</button></div><div class="card-panel"><div class="panel-heading"><div><h2>Send approved quotations to factory</h2><p>Issue work orders and print workshop labels from the quotation register. Production tracking is in the separate Order to Installation portal.</p></div><button class="btn btn-outline-primary" data-page="register">Open register</button></div></div><div class="kpi-grid">'+stats.map(([label,value,icon],i)=>'<div class="kpi"><div class="spread"><span class="label">'+label+'</span><i class="bi '+icon+'"></i></div><div class="value '+(i===5?'accent':'')+'">'+esc(value)+'</div></div>').join('')+'</div><section class="card-panel"><div class="panel-heading"><h2>Status-wise quotation analysis</h2></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Status</th><th class="numeric">Count</th><th class="numeric">Subtotal</th><th class="numeric">GST</th><th class="numeric">Grand total</th></tr></thead><tbody>'+statusRows+'</tbody></table></div></section><section class="card-panel"><div class="panel-heading"><h2>Recent quotations & validity</h2><button class="btn btn-primary btn-sm" data-action="new-quote">Create quotation</button></div>'+quoteTable(recent,false)+'</section>';
}
function quoteTable(qs,tools=true){
 const heads='<th>Quotation no.</th><th>Date</th><th>Customer / project</th><th>Validity</th><th>Status</th><th class="numeric">Grand total</th><th>Actions</th>';
 const body=qs.map(q=>'<tr><td class="strong nowrap">'+esc(q.no)+'</td><td>'+fmtDate(q.date)+'</td><td><b>'+esc(q.customerName)+'</b><div class="table-sub">'+esc(q.site||'')+'</div></td><td>'+fmtDate(q.validity||addDate(q.date,30))+'</td><td>'+statusTag(q.status)+'</td><td class="numeric strong">'+money(q.totals?.grand)+'</td><td><div class="actions"><button class="btn btn-light btn-sm" data-action="view-quote" data-id="'+esc(q.id)+'">View / Print</button>'+(tools?'<button class="btn btn-outline-primary btn-sm" data-action="factory-create" data-id="'+esc(q.id)+'">Send to factory / labels</button><button class="btn btn-light btn-sm" data-action="edit-quote" data-id="'+esc(q.id)+'">Edit</button><button class="btn btn-outline-primary btn-sm" data-action="copy-quote" data-id="'+esc(q.id)+'">Duplicate</button><button class="btn btn-outline-danger btn-sm" data-action="delete-quote" data-id="'+esc(q.id)+'">Delete</button>':'')+'</div></td></tr>').join('');
 return '<div class="table-wrap"><table class="data-table"><thead><tr>'+heads+'</tr></thead><tbody>'+(body||'<tr><td colspan="7" class="empty">No quotations found.</td></tr>')+'</tbody></table></div>';
}
function renderRegister(){
 let list=[...store.quotes].filter(q=>(!quoteFilter||q.status===quoteFilter)&&[q.no,q.customerName,q.site].join(' ').toLowerCase().includes(quoteSearch.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)||b.no.localeCompare(a.no));
 $('content').innerHTML='<section class="card-panel"><div class="panel-heading"><div><h2>Quotation Register</h2><p>'+list.length+' records · Imported and new quotations</p></div><button class="btn btn-primary" data-action="new-quote">+ New quotation</button></div><div class="toolbar mb"><input class="form-control" id="quoteSearch" value="'+esc(quoteSearch)+'" placeholder="Search quotation / customer"><select class="form-select" id="quoteFilter">'+selections(['DRAFT','CONFIRMED','CANCELLED'],quoteFilter,'All statuses')+'</select><button class="btn btn-light" data-action="export-quotes">Export CSV</button></div>'+quoteTable(list)+'</section>';
}
function newItem(){
 const ftype='SET',transport=gr('DOOR CHARGE','TRANSPORTATION')[0],packing=gr('DOOR CHARGE','PACKING')[0];
 return {type:ftype,doorName:'',height:'',heightUnit:'MM',width:'',widthUnit:'MM',qty:1,qtyUnit:'SETS',fixingId:generalFixId(rows(),ftype),fixingSource:'MASTER',manualFixing:'',marginEnabled:false,marginPct:0,priceMode:'ESTIMATE',manualBasic:'',reviewed:false,description:'',overrides:{},frame:{wood:unique(gr('FRAME RATE').map(r=>r.wood_material))[0]||'',sh:118,shUnit:'MM',st:68,stUnit:'MM',rebate:12,config:'WITHOUT THRESHOLD',polish:'WITH POLISH',finish:'PU',rateId:'',frontArchId:'',rearArchId:'',primer:true,transportation:true,packing:true,foam:false,anchor:false,other:false,glassBeading:false,beadRft:'',window1Height:'',window1Width:'',window1Unit:'MM',window2Height:'',window2Width:'',window2Unit:'MM'},door:{sizeMode:'AUTO',sizeHeight:'',sizeWidth:'',sizeUnit:'MM',coreType:'',coreId:'',doubleCore:false,leafType:'AUTO',face:'BOTH SIDE VENEER',veneerId:'',laminateId:'',sheetQty:'',doorFinalMargin:'',laminateFinalMargin:'',charges:[transport,packing].filter(Boolean).map(r=>({id:r.id,sides:1})),above40:false,grooves:false,grooveSides:2,vision:false,panelH:'',panelW:'',panelUnit:'MM',panelCount:1,infill:'GLASS'}};
}
function startNew(check=true){
 if(check&&dirty&&!confirm('Discard the current unsaved quotation?'))return;
 const s=store.settings;const date=dateToday();quote={id:null,no:store.previewNumber(),date,customerId:'',customerName:'',address:'',gstin:'',contact:'',mobile:'',site:'',siteAddress:'',state:'',stateCode:'',preparedBy:'',gstType:'CGST/SGST',gstRate:s.default_gst_rate??18,discountType:'NONE',discountValue:0,paymentMode:'FULL AMOUNT',taxPortionType:'FULL',taxPortionValue:100,roundMode:'AUTO',roundOff:0,status:'DRAFT',validity:addDate(date,parseInt(s.quotation_validity)||30),terms:s.terms_and_conditions||'',items:[]};
 item=newItem();itemEdit=-1;dirty=false;step=1;page='quotation';render();window.scrollTo(0,0);
}
function validCustomer(){
 if(!quote.date||!String(quote.customerName||'').trim()||!String(quote.address||'').trim()){toast('Please enter quotation date, customer name and customer address.',true);return false}return true;
}
function stepTo(n){
 if(n>1&&!validCustomer())return;
 if(n===3&&(quote.items.length===0||itemEdit>=0)){toast(itemEdit>=0?'Finish or cancel the item edit first.':'Add at least one quotation item.',true);return}
 step=n;renderQuote();window.scrollTo(0,0);
}
function renderQuote(){
 const label=quote.id?quote.no:'New quotation · '+quote.no;
 $('content').innerHTML='<div class="panel-heading"><div><h2>'+esc(label)+'</h2><p>'+esc(quote.customerName||'Enter customer details, add items and review the final amount.')+'</p></div><button class="btn btn-light" data-action="new-quote">Clear / New</button></div><div class="stepbar">'+['Customer details','Quotation items','Review & print'].map((s,i)=>'<button type="button" class="step '+(step===i+1?'active':step>i+1?'done':'')+'" data-action="step" data-step="'+(i+1)+'"><span class="step-num">'+(i+1)+'</span>'+s+'</button>').join('')+'</div><div id="quoteBody"></div>';
 if(step===1)renderCustomerStep();else if(step===2)renderItemStep();else renderReviewStep();
}
function renderCustomerStep(){
 const customers=store.customers.map(c=>pair(c.id,c.customer_name+(c.project_site_name?' · '+c.project_site_name:'')));
 $('quoteBody').innerHTML='<section class="card-panel"><div class="section-heading"><i class="bi bi-file-text"></i> Quotation details</div><div class="grid cols-4">'+qf('Quotation number','no',{readonly:true})+qf('Quotation date','date',{type:'date',required:true})+qf('Validity date','validity',{type:'date'})+qf('Status','status',sel(['DRAFT','CONFIRMED','CANCELLED'],{placeholder:null}))+qf('Prepared by','preparedBy')+qf('GST type','gstType',sel(['CGST/SGST','IGST','NONE'],{placeholder:null}))+qf('GST rate (%)','gstRate',nm())+qf('Payment mode','paymentMode',sel(['FULL AMOUNT','CASH','CHEQUE','CASH & CHEQUE'],{placeholder:null}))+qf('Tax portion type','taxPortionType',sel(['FULL','PERCENT','AMOUNT'],{placeholder:null}))+qf('Tax portion value','taxPortionValue',nm({hint:'When not Full; % or ₹'}))+qf('Discount type','discountType',sel(['NONE','PERCENT','AMOUNT'],{placeholder:null}))+qf('Discount value','discountValue',nm())+'</div></section><section class="card-panel"><div class="section-heading"><i class="bi bi-person-vcard"></i> Customer / project details</div><div class="grid cols-4">'+qf('Select customer from master','customerId',sel(customers,{span:2,placeholder:'New / select existing customer'}))+qf('Customer name','customerName',{span:2,required:true})+qf('Customer address','address',{type:'textarea',span:2,required:true})+qf('GSTIN','gstin')+qf('Mobile number','mobile')+qf('Contact person','contact')+qf('Project / site name','site')+qf('State','state')+qf('State code','stateCode')+qf('Site address','siteAddress',{type:'textarea',span:2})+'</div><div class="quote-footer"><button class="btn btn-outline-primary" data-action="save-quote-customer">Save customer to Master</button><button class="btn btn-primary" data-action="step" data-step="2">Continue to quotation items <i class="bi bi-arrow-right"></i></button></div></section>';
}
function fixingOptions(){
 return gr('FIXING RATE').map(r=>{const info=fixingInfo(rows(),r.id);return pair(r.id,(r.category?r.category+' · ':'')+r.option+' — '+money(info.rate)+(info.inherited?' (default)':''))});
}
function renderItemStep(){
 const doors=unique(seed.quotes.flatMap(q=>q.items.map(i=>i.doorName))).sort();
 $('quoteBody').innerHTML='<div class="quote-layout"><div class="quote-main"><section class="card-panel"><div class="panel-heading"><div><h2>'+(itemEdit<0?'New quotation item':'Edit quotation item')+'</h2><p>Item type, opening dimensions, specifications and applied rates</p></div>'+(itemEdit>=0?'<button class="btn btn-light btn-sm" data-action="cancel-item">Cancel edit</button>':'')+'</div><div class="grid cols-4">'+iff('Item type','type',sel(opts('DROPDOWN','ITEM TYPE'),{placeholder:null,required:true}))+iff('Door name','doorName',{required:true,list:'doorNames'})+dimension(item.type==='DOOR/SHUTTER'?'Opening / reference height':'Frame / opening height','height','heightUnit')+dimension(item.type==='DOOR/SHUTTER'?'Opening / reference width':'Frame / opening width','width','widthUnit')+iff('Quantity','qty',nm({required:true,min:.01}))+iff('Quantity unit','qtyUnit',sel(['SETS','NOS'],{placeholder:null}))+iff('Fixing rate source','fixingSource',sel(['MASTER','MANUAL'],{placeholder:null}))+iff('Fixing type','fixingId',sel(fixingOptions(),{span:1}))+ '<div class="field"><label>Master fixing rate (₹)</label><input class="form-control" id="masterFixing" readonly></div>'+iff('Applied fixing rate (₹)','manualFixing',nm({readonly:item.fixingSource==='MASTER',hint:item.fixingSource==='MASTER'?'Automatically from Master Data':'Manual per item; 0 if not charged'}))+iff('Negotiation / dealership margin','marginEnabled',sel([pair('false','No'),pair('true','Yes')],{placeholder:null}))+iff('Margin / commission (%)','marginPct',nm({readonly:!item.marginEnabled}))+'</div><datalist id="doorNames">'+doors.map(v=>'<option value="'+esc(v)+'"></option>').join('')+'</datalist><p id="fixingNotice" class="notice mt"></p><button class="btn btn-outline-primary btn-sm" data-action="manage-fixing">Manage fixing master rates</button>'+ (item.type!=='DOOR/SHUTTER'?frameForm():'')+(item.type!=='FRAME'?doorForm():'')+'<details class="details-block" id="rateDetails" open><summary>Master rates, manual overrides & detailed calculations</summary><div class="details-body"><p class="small">Review every applied rate. An empty override uses the selected master value.</p><div id="costTable"></div></div></details><div class="spec-section"><h3>Item description & pricing</h3><div class="grid cols-2">'+iff('Pricing mode','priceMode',sel([pair('ESTIMATE','Calculate from specifications'),pair('MANUAL','Reviewed manual basic rate')],{placeholder:null}))+ (item.priceMode==='MANUAL'?iff('Manual basic rate before commission (₹)','manualBasic',nm({required:true})): '<div class="field"><label>Calculated basic rate (₹)</label><input class="form-control" id="estimateBasic" readonly></div>')+iff('Description & specification','description',{type:'textarea',span:2,rows:5,before:'<div id="descriptionSizes" class="description-size-block" aria-live="polite"></div>',hint:'Dimensions above follow the sizing fields automatically. Use the text box for the remaining specifications.'})+'</div><button class="btn btn-outline-primary btn-sm mt" data-action="auto-description">Generate description from specifications</button><label class="review-check mt"><input type="checkbox" data-i="reviewed" '+(item.reviewed?'checked':'')+'> I have reviewed the item dimensions, specifications and applied rates. Approve this item for the quotation.</label><div class="quote-footer"><button class="btn btn-light" data-action="cancel-item">Clear item</button><button class="btn btn-primary" data-action="commit-item">'+(itemEdit<0?'+ Add quotation item':'Update quotation item')+'</button></div></div></section></div><aside class="price-side"><div class="summary"><div class="summary-head">Live item price summary</div><div class="summary-body" id="itemSummary"></div></div></aside></div><section class="card-panel"><div class="panel-heading"><div><h2>Added quotation items</h2><p>'+quote.items.length+' item(s) · '+esc(quote.customerName)+'</p></div><span class="strong">Subtotal <span id="itemsSubtotal">'+money(calculateTotals(quote.items,quote).subtotal)+'</span></span></div>'+itemTable(quote.items,true)+'<div class="quote-footer"><button class="btn btn-light" data-action="step" data-step="1">← Customer details</button><button class="btn btn-primary" data-action="step" data-step="3">Review final quotation →</button></div></section>';
 renderPrice();
}
function frameForm(){
 const f=item.frame,wood=unique(gr('FRAME RATE').map(r=>r.wood_material)),arch=(pos)=>mOptions('ARCHITRAVE RATE',r=>r.position===pos&&(!f.wood||r.wood_material===f.wood));
 const stock=mOptions('FRAME RATE',r=>!f.wood||r.wood_material===f.wood);
 const windows=number(String(f.config).match(/WITH (\d) WINDOW/)?.[1]);
 return '<section class="spec-section"><h3><i class="bi bi-bounding-box"></i> Frame specifications</h3><div class="grid cols-3">'+iff('Wood material','frame.wood',sel(wood))+dimension('Section height','frame.sh','frame.shUnit')+dimension('Section thickness','frame.st','frame.stUnit')+iff('Rebate depth (MM)','frame.rebate',nm())+iff('Frame configuration','frame.config',sel(opts('DROPDOWN','FRAME CONFIGURATION'),{placeholder:null}))+iff('Frame polish','frame.polish',sel(opts('DROPDOWN','POLISH'),{placeholder:null}))+ (f.polish==='WITH POLISH'?iff('Frame surface finish','frame.finish',sel(unique([...opts('FRAME CHARGE','FRAME POLISH FINISH'),...opts('FRAME CHARGE','SURFACE FINISH')]),{placeholder:null})):'')+iff('Stock rate from Master Data','frame.rateId',sel(stock,{span:2,placeholder:'Automatic commercial size lookup'}))+iff('Architrave front','frame.frontArchId',sel(arch('FRONT'),{placeholder:'No front architrave'}))+iff('Architrave rear','frame.rearArchId',sel(arch('REAR'),{placeholder:'No rear architrave'}))+'</div><div class="flex mt"><button class="btn btn-outline-primary btn-sm" data-action="add-master" data-type="FRAME RATE">+ Add frame section / rate</button><small>Architrave quotation length = 2 heights + width + 1 ft.</small></div>'+ (windows?'<div class="grid cols-3 mt">'+Array.from({length:windows},(_,i)=>{let n=i+1;return iff('Window '+n+' height','frame.window'+n+'Height',nm())+iff('Window '+n+' width','frame.window'+n+'Width',nm())+iff('Window '+n+' unit','frame.window'+n+'Unit',sel(units,{placeholder:null}))}).join('')+'</div>':'')+'<details class="details-block"><summary>Optional frame charges</summary><div class="details-body"><div class="checkbox-grid">'+[['Bituminous primer','primer'],['Transportation','transportation'],['Packing','packing'],['Foam','foam'],['Anchor fasteners','anchor'],['Other charges','other'],['Glass beading','glassBeading']].map(([l,k])=>ck(l,'frame.'+k)).join('')+'</div>'+(f.glassBeading?'<div class="grid cols-3 mt">'+iff('Glass beading length (R.ft)','frame.beadRft',nm())+'</div>':'')+'</div></details><div id="frameCubicTable" class="cubic-block" aria-live="polite"></div></section>';
}
function shutterSizeForm(){
 const d=item.door,manual=d.sizeMode==='MANUAL';
 const readonlySize=(label,id)=>'<div class="field"><label for="'+id+'">'+label+'</label><input class="form-control" id="'+id+'" type="number" readonly></div>';
 return '<div class="door-size-panel"><div class="grid cols-3">'+field('Door size source','i','door.sizeMode',manual?'MANUAL':'AUTO',sel([pair('AUTO',item.type==='SET'?'Auto from frame & rebate':'Use opening / reference size'),pair('MANUAL','Enter actual shutter size')],{placeholder:null,span:3}))+(manual?iff('Door height','door.sizeHeight',nm({required:true,min:.01}))+iff('Door width','door.sizeWidth',nm({required:true,min:.01}))+field('Unit','i','door.sizeUnit',d.sizeUnit||'MM',sel(units,{placeholder:null})):readonlySize('Door height (MM)','autoDoorHeight')+readonlySize('Door width (MM)','autoDoorWidth')+'<div class="field"><label>Unit</label><input class="form-control" value="MM" readonly></div>')+'</div><div class="door-size-readout" id="doorSizeReadout" aria-live="polite"></div><p class="small">Door costing uses these shutter dimensions. Choose Enter actual shutter size to override the suggested size.</p></div>';
}
function frameCubicHtml(b){
 if(!b)return '<h4>Frame cubic calculation</h4><p class="small">Enter positive frame opening and section dimensions to calculate the timber requirement.</p>';
 const fmt=v=>Number.isFinite(v)?Number(v).toFixed(2):'—',cells=(a)=>a.map((v,i)=>'<td'+(i?' class="numeric"':'')+'>'+esc(v)+'</td>').join('');
 const total=(label,value,cls='')=>'<tr class="'+cls+'"><th scope="row" colspan="5">'+esc(label)+'</th><td class="numeric">'+fmt(value)+'</td></tr>';
 return '<h4>Frame cubic calculation</h4><div class="table-wrap"><table class="data-table cubic-table"><thead><tr><th>Item Description</th><th class="numeric">L′ (ft)</th><th class="numeric">W″ (in)</th><th class="numeric">D″ (in)</th><th class="numeric">Nos.</th><th class="numeric">Qty (C.ft)</th></tr></thead><tbody>'+b.members.map(m=>'<tr>'+cells([m.label,fmt(m.lengthFt),fmt(m.widthIn),fmt(m.depthIn),fmt(m.nos),fmt(m.cft)])+'</tr>').join('')+total('Volume in Cubic feet (C.ft)',b.rawCft,'cubic-subtotal')+total('Wastage '+(b.wasteRate===null?'(rate not set)':b.wasteRate+'%'),b.wasteCft)+total('Total C.ft.',b.totalCft,'cubic-total')+'</tbody></table></div><p class="small cubic-note">Commercial stock sizes · per frame. Exact costing cubic: <b>'+b.totalCft.toFixed(4)+'</b> C.ft. Displayed figures are rounded to 2 decimals; totals use the existing 4-decimal engine calculation.</p>';
}
// Use the saved geometry snapshot for existing quotations, not current master data.
function shutterDimensions(i,c=i.calculation||{}){
 const h=optional(c.doorH??c.door?.heightMm??i.original?.calculatedDoorHeightMm??i.register?.calculated_door_height_mm);
 const w=optional(c.doorW??c.door?.widthMm??i.original?.calculatedDoorWidthMm??i.register?.calculated_door_width_mm);
 return i.type!=='FRAME'&&c.doorSizeValid!==false&&h>0&&w>0?h+' × '+w+' MM':'';
}
function savedShutter(i){
 const size=shutterDimensions(i);
 return size?'<br><span class="table-sub">Shutter: '+esc(size)+'</span>':'';
}
function descriptionSizeHtml(i,c=i.calculation||{},live=false){
 const h=optional(i.height),w=optional(i.width);
 const size=h>0&&w>0&&i.heightUnit&&i.widthUnit?h+' '+i.heightUnit+' × '+w+' '+i.widthUnit:'';
 const openingLabel=i.type==='DOOR/SHUTTER'?'Opening / reference size (H × W)':'Frame / opening size (H × W)';
 const shutter=shutterDimensions(i,c);
 const row=(label,value)=>'<div class="description-size-line"><b>'+esc(label)+':</b> '+esc(value)+'</div>';
 return row(openingLabel,size||(live?'Enter opening height and width':'Not recorded'))+
  (i.type!=='FRAME'?row('Door / shutter size (H × W)',shutter||(live?'Enter valid shutter dimensions':'Not recorded')):'');
}
function doorForm(){
 const d=item.door,coreTypes=unique(gr('DOOR CORE RATE').map(r=>r.core_type)),core=mOptions('DOOR CORE RATE',r=>!d.coreType||r.core_type===d.coreType),faces=unique(gr('FACE SPECIFICATION').map(r=>r.face_specification));
 const selectedFace=gr('FACE SPECIFICATION').find(r=>r.face_specification===d.face),side=[selectedFace?.side_1_type,selectedFace?.side_2_type];
 const available=gr('DOOR CHARGE').filter(r=>!['SMALL QUANTITY SURCHARGE','DOUBLE LEAF SURCHARGE','DOUBLE CORE','ABOVE 40MM SURCHARGE'].includes(r.category));
 return '<section class="spec-section"><h3><i class="bi bi-door-open"></i> Door / shutter specifications</h3>'+shutterSizeForm()+'<div class="grid cols-3">'+iff('Core type','door.coreType',sel(coreTypes,{placeholder:'Select core type'}))+iff('Door thickness & core rate','door.coreId',sel(core,{span:2}))+iff('Door leaf type','door.leafType',sel(['AUTO','SINGLE LEAF','DOUBLE LEAF'],{placeholder:null}))+iff('Face specification','door.face',sel([...faces,'NONE'],{placeholder:null,span:2}))+ (side.includes('VENEER')?iff('Veneer type & code','door.veneerId',sel(mOptions('VENEER'),{span:3})):'')+(side.includes('LAMINATE')?iff('Laminate material & size','door.laminateId',sel(mOptions('LAMINATE'),{span:2}))+iff('Sheet quantity override','door.sheetQty',nm({hint:'Blank = calculate from stock size'}))+iff('Laminate final margin (%)','door.laminateFinalMargin',nm()):'')+iff('Door final margin (%)','door.doorFinalMargin',nm({required:true,hint:'Enter reviewed margin percentage'}))+'</div><div class="checkbox-grid mt">'+ck('Double core','door.doubleCore')+ck('Above 40 mm surcharge','door.above40')+ck('Grooves','door.grooves')+ck('Vision panel','door.vision')+'</div>'+(d.grooves?'<div class="grid cols-3 mt">'+iff('Groove sides','door.grooveSides',nm({min:1,max:2}))+'</div>':'')+(d.vision?'<div class="grid cols-3 mt">'+iff('Vision panel height','door.panelH',nm())+iff('Vision panel width','door.panelW',nm())+iff('Unit','door.panelUnit',sel(units,{placeholder:null}))+iff('Panel quantity','door.panelCount',nm({min:1}))+iff('Infill type','door.infill',sel(['GLASS','ALUMINIUM LOUVER','NONE'],{placeholder:null}))+'</div>':'')+'<details class="details-block"><summary>Door charges, lipping, finishes & packing</summary><div class="details-body"><div class="grid cols-3"><div class="field span-2"><label>Master charge</label><select class="form-select" id="addChargeSelect">'+selections(available.map(r=>pair(r.id,masterLabel(r)+' — '+rateLabel(r))),'','Select master charge')+'</select></div><div class="field"><label>&nbsp;</label><button class="btn btn-outline-primary full" data-action="add-charge">+ Apply charge</button></div></div><div class="table-wrap mt"><table class="data-table"><thead><tr><th>Charge</th><th>Multiplier / sides</th><th>Rate</th><th></th></tr></thead><tbody>'+((d.charges||[]).map((c,i)=>{let r=byId(rows(),c.id);return '<tr><td>'+esc(masterLabel(r))+'</td><td><input type="number" min="1" step="1" class="form-control" data-i="door.charges.'+i+'.sides" value="'+esc(c.sides)+'"></td><td>'+esc(r?rateLabel(r):'Not set')+'</td><td><button class="btn btn-outline-danger btn-sm" data-action="remove-charge" data-index="'+i+'">Remove</button></td></tr>'}).join('')||'<tr><td colspan="4" class="empty">No additional charges selected.</td></tr>')+'</tbody></table></div></div></details></section>';
}
const summaryRow=(label,val,cls='')=>'<div class="summary-row '+cls+'"><span>'+esc(label)+'</span><b>'+esc(typeof val==='number'?money(val):val??'Not set')+'</b></div>';
function renderPrice(){
 if(!$('itemSummary'))return;
 const c=estimate(item,rows()),info=c.fixingInfo;
 const specSizes=$('descriptionSizes');if(specSizes)specSizes.innerHTML=descriptionSizeHtml(item,c,true);
 const cubic=$('frameCubicTable');if(cubic)cubic.innerHTML=frameCubicHtml(c.frameBreakdown);
 const autoH=$('autoDoorHeight'),autoW=$('autoDoorWidth');if(autoH)autoH.value=c.doorH>0?c.doorH:'';if(autoW)autoW.value=c.doorW>0?c.doorW:'';
 const size=$('doorSizeReadout');if(size)size.innerHTML=(c.doorSizeValid&&c.doorH>0&&c.doorW>0?'<b>'+esc(c.doorH)+' × '+esc(c.doorW)+' MM</b> · '+esc(c.area.toFixed(4))+' Sq.ft · '+esc(c.perimeter.toFixed(4))+' R.ft':'<b>Enter valid shutter dimensions</b>')+(c.doorSizeSource==='MANUAL'?' <span class="table-sub">Suggested: '+esc(c.suggestedDoorH)+' × '+esc(c.suggestedDoorW)+' MM</span>':'')+c.warnings.map(w=>'<div class="notice warn">'+esc(w)+'</div>').join('');

 $('masterFixing').value=info.rate===null?'':info.rate.toFixed(2);
 const applied=document.querySelector('[data-i="manualFixing"]');if(item.fixingSource==='MASTER')applied.value=c.fixing===null?'':c.fixing.toFixed(2);
 const notice=$('fixingNotice');notice.textContent=info.rate===null?(item.fixingSource==='MANUAL'?'Master rate not configured. Reviewed manual fixing rate will be used.':'Master rate not configured. Choose manual rate or edit Master Data.'):(info.inherited?info.base+' default '+money(info.rate)+' per item; this detailed rate is blank.':'Master rate: '+money(info.rate)+' per item.');
 notice.className='notice mt'+(info.rate===null?' warn':'');
 if($('estimateBasic'))$('estimateBasic').value=c.estimateBasic.toFixed(2);
 const pending=item.priceMode==='ESTIMATE'&&c.issues.length>0;
 $('itemSummary').innerHTML='<div class="stats-strip"><div class="stat"><span>Frame R.ft</span><b>'+c.frameRft.toFixed(3)+'</b></div><div class="stat"><span>Frame C.ft</span><b>'+c.frameCft.toFixed(3)+'</b></div><div class="stat"><span>Door Sq.ft</span><b>'+c.area.toFixed(2)+'</b></div></div>'+(item.type!=='FRAME'?'<p class="small">'+(c.doorSizeSource==='MANUAL'?'Entered shutter: ':'Calculated shutter: ')+c.doorH+' × '+c.doorW+' mm · '+c.leaf+' leaf(s)</p>':'')+summaryRow('Basic frame price',c.frameTotal)+summaryRow('Front architrave',c.archFront)+summaryRow('Rear architrave',c.archRear)+summaryRow('Door / shutter',c.doorTotal)+summaryRow('Included laminate',c.laminateTotal)+summaryRow('Calculated basic',c.estimateBasic)+summaryRow('Applied basic before margin',pending?'Pending rates':c.basicBefore)+summaryRow('Negotiation margin',pending?'Pending':c.margin)+summaryRow('Basic rate after margin',pending?'Pending':c.basic)+summaryRow('Fixing rate',c.fixing)+summaryRow('Total rate per item',pending?'Pending':c.totalRate,'total')+summaryRow('Quantity',String(c.qty)+' '+item.qtyUnit)+summaryRow('Amount',pending?'Pending':c.amount,'grand')+'<div class="notice '+(c.issues.length?'warn':'')+' mt">'+(c.issues.length?'<b>'+c.issues.length+' calculation input(s) to review</b><ul>'+c.issues.slice(0,7).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+(c.issues.length>7?'<small>Additional missing values appear in the cost table.</small>':''):'All rate inputs are populated. Review the calculated estimate against the original workbook.')+'</div>';
 const tbl=$('costTable');if(!tbl)return;
 const factorRows=[['Frame','frameWastage','Frame wastage',gr('FRAME CHARGE','WASTAGE')[0]],...['front','rear'].filter(p=>item.frame?.[p+'ArchId']).map(p=>[p+' architrave',p+'Wastage','Wastage',null])].filter(x=>item.type!=='DOOR/SHUTTER');
 const factors=factorRows.map(([sec,key,label,r])=>{let v=key==='frameWastage'?rate(r):optional(byId(rows(),item.frame[key.replace('Wastage','ArchId')])?.arch_wastage);return '<tr><td>'+esc(sec+' · '+label)+'</td><td>%</td><td>'+esc(v??'Not set')+'</td><td><input aria-label="'+esc(label)+'" class="form-control" type="number" min="0" step="any" data-override="'+esc(key)+'" value="'+esc(item.overrides[key]??'')+'" placeholder="Master"></td><td>'+esc(item.overrides[key]??v??'Not set')+'</td><td>—</td></tr>'}).join('');
 let last='';const lines=c.lines.map(l=>{const groupRow=l.section!==last?'<tr class="rate-group"><td colspan="6">'+esc(l.section)+'</td></tr>':'';last=l.section;return groupRow+'<tr><td><b>'+esc(l.label)+'</b>'+(l.meta?'<div class="table-sub">'+esc(l.meta)+'</div>':'')+'</td><td class="numeric">'+esc(l.quantity)+' '+esc(l.unit)+'</td><td class="numeric">'+(l.master===null?'Not set':esc(l.master.toFixed(2)))+'</td><td><input aria-label="'+esc(l.section+' '+l.label+' manual rate')+'" class="form-control" type="number" min="0" step="any" data-override="'+esc(l.key)+'" value="'+esc(item.overrides[l.key]??'')+'" placeholder="Master"></td><td class="numeric">'+(l.applied===null?'Not set':esc(l.applied.toFixed(2)))+'</td><td class="numeric">'+(l.applied===null?'—':money(l.amount))+'</td></tr>'}).join('');
 tbl.innerHTML='<div class="table-wrap"><table class="data-table"><thead><tr><th>Cost component</th><th>Qty / unit</th><th class="numeric">Master rate</th><th>Manual override</th><th class="numeric">Applied rate</th><th class="numeric">Amount</th></tr></thead><tbody>'+factors+lines+'</tbody></table></div>';
}
function itemTable(list,edit=false){
 return '<div class="table-wrap"><table class="data-table"><thead><tr><th>S no.</th><th>Door name & size</th><th>Item</th><th>Description & specification</th><th class="numeric">Basic rate</th><th class="numeric">Fixing rate</th><th>Qty / unit</th><th class="numeric">Total rate</th><th class="numeric">Amount</th>'+(edit?'<th>Action</th>':'')+'</tr></thead><tbody>'+(list.map((i,n)=>'<tr><td>'+(n+1)+'</td><td><b>'+esc(i.doorName)+'</b><br>'+esc(i.height)+' '+esc(i.heightUnit)+' × '+esc(i.width)+' '+esc(i.widthUnit)+savedShutter(i)+'</td><td>'+esc(i.type)+'</td><td class="description">'+esc(i.description)+'</td><td class="numeric">'+money(i.basic)+'</td><td class="numeric">'+money(i.fixing)+'</td><td>'+esc(i.qty)+' '+esc(i.qtyUnit)+'</td><td class="numeric">'+money(i.rate)+'</td><td class="numeric strong">'+money(i.amount)+'</td>'+(edit?'<td><div class="actions"><button class="btn btn-light btn-sm" data-action="item-breakdown" data-index="'+n+'">Details</button><button class="btn btn-light btn-sm" data-action="edit-item" data-index="'+n+'">Edit</button><button class="btn btn-outline-danger btn-sm" data-action="remove-item" data-index="'+n+'">×</button></div></td>':'')+'</tr>').join('')||'<tr><td colspan="'+(edit?10:9)+'" class="empty">No items added.</td></tr>')+'</tbody></table></div>';
}
function commitItem(){
 const c=estimate(item,rows());
 if(!String(item.doorName).trim()||number(item.height)<=0||number(item.width)<=0||number(item.qty)<=0){toast('Enter door name, positive height, width and quantity.',true);return}
 if(item.type!=='FRAME'&&!c.doorSizeValid){toast('Enter valid positive door / shutter height and width.',true);return}
 if(!item.reviewed){toast('Please review and approve this item before adding it.',true);return}
 if(c.fixing===null||c.fixing<0||!c.fixingInfo.row||c.marginPct===null||c.marginPct<0){toast('Please enter a valid fixing rate, fixing type and margin.',true);return}
 if(item.priceMode==='ESTIMATE'&&c.issues.length){toast('Resolve the missing inputs and rates, or select a reviewed manual basic rate.',true);return}
 if(Object.values(item.overrides).some(v=>optional(v)!==null&&number(v)<0)){toast('Manual rate overrides must be non-negative.',true);return}
 if(c.basicBefore===null||c.basicBefore<0||c.amount===null){toast('Enter a valid reviewed basic rate.',true);return}
 const copy=clone(item), i={id:itemEdit>=0?quote.items[itemEdit].id:uid(),source:'app',config:copy,doorName:copy.doorName,type:copy.type,height:number(copy.height),heightUnit:copy.heightUnit,width:number(copy.width),widthUnit:copy.widthUnit,qty:number(copy.qty),qtyUnit:copy.qtyUnit,
 description:copy.description.trim()||makeDescription(copy,rows()),basicBefore:c.basicBefore,marginPct:c.marginPct,basic:c.basic,fixing:c.fixing,rate:c.totalRate,amount:c.amount,fixingSource:copy.fixingSource,fixingType:infoLabel(c.fixingInfo.row),calculation:c,priceMode:copy.priceMode,reviewed:true};
 if(itemEdit>=0)quote.items[itemEdit]=i;else quote.items.push(i);
 item=newItem();itemEdit=-1;dirty=true;renderItemStep();toast('Quotation item saved.');
}
function infoLabel(r){return r?[r.category,r.option].filter(Boolean).join(' · '):''}
function fromItem(i){
 if(i.config){const config=clone(i.config);config.description=i.description;config.reviewed=false;return config}
 const x=newItem(), f=i.original?.frame||{},d=i.original?.door||{};
 Object.assign(x,{type:i.type,doorName:i.doorName,height:i.height,heightUnit:i.heightUnit,width:i.width,widthUnit:i.widthUnit,qty:i.qty,qtyUnit:i.qtyUnit,description:i.description,marginEnabled:number(i.marginPct)>0,marginPct:number(i.marginPct),priceMode:'MANUAL',manualBasic:i.basicBefore,fixingSource:'MANUAL',manualFixing:i.fixing,fixingId:gr('FIXING RATE').find(r=>r.option===i.fixingType&&!r.category)?.id||generalFixId(rows(),i.type)});
 function split(s){const a=String(s||'').split('|||');return [optional(a[0]),a[1]||'MM']}
 const [sh,shu]=split(f.sectionHeight),[st,stu]=split(f.sectionThickness);
 Object.assign(x.frame,{wood:f.woodMaterial||x.frame.wood,sh:sh??x.frame.sh,shUnit:shu,st:st??x.frame.st,stUnit:stu,config:f.configuration||x.frame.config,polish:f.polish||x.frame.polish,finish:f.surfaceFinish||x.frame.finish,rebate:parseFloat(f.rebateDepth)||12,primer:f.primer==='YES',transportation:f.transportation==='YES',packing:f.packing==='YES',foam:f.foam==='YES',anchor:f.anchorFasteners==='YES',other:f.otherCharges==='YES',glassBeading:f.glassBeading==='YES'});
 for(const [p,pos] of [['front','FRONT'],['rear','REAR']]){const up=p[0].toUpperCase()+p.slice(1),[h,hu]=split(f['arch'+up+'Height']),[t,tu]=split(f['arch'+up+'Thickness']);if(f['arch'+up]==='YES')x.frame[p+'ArchId']=gr('ARCHITRAVE RATE').find(r=>r.position===pos&&Math.abs(mm(r.section_height,r.section_height_unit)-mm(h,hu))<.01&&Math.abs(mm(r.section_thickness,r.section_thickness_unit)-mm(t,tu))<.01)?.id||''}
 const [th,tunit]=split(d.thickness);
 x.door.coreType=d.coreType||'';x.door.coreId=gr('DOOR CORE RATE').find(r=>r.core_type===d.coreType&&Math.abs(mm(r.door_thickness,r.door_thickness_unit)-mm(th,tunit))<.01)?.id||'';
 x.door.doubleCore=d.doubleCore==='YES';x.door.face=d.faceSpecification||x.door.face;x.door.leafType=d.leafType||'AUTO';
 x.door.veneerId=gr('VENEER').find(r=>r.finish_name_code===d.veneerCode)?.id||'';x.door.laminateId=gr('LAMINATE').find(r=>r.company_name===d.laminateCompany&&String(d.laminateThickness||'').startsWith(String(r.laminate_thickness)+'|||'))?.id||'';
 const savedH=optional(i.calculation?.door?.heightMm??i.original?.calculatedDoorHeightMm),savedW=optional(i.calculation?.door?.widthMm??i.original?.calculatedDoorWidthMm);
 if(i.type!=='FRAME'&&savedH>0&&savedW>0){Object.assign(x.door,{sizeMode:'MANUAL',sizeHeight:savedH,sizeWidth:savedW,sizeUnit:'MM'})}
 x.door.doorFinalMargin=optional(i.calculation?.door?.finalMarginPercent)??'';x.door.laminateFinalMargin=optional(i.calculation?.door?.laminate?.finalMarginPercent)??'';
 x.door.charges=(d.charges||[]).filter(c=>c.selected==='YES').map(c=>({id:gr('DOOR CHARGE',c.category).find(r=>String(r.option)===String(c.option))?.id,sides:number(c.sides,1)})).filter(c=>c.id);
 return x;
}
function renderReviewStep(){
 $('quoteBody').innerHTML='<div class="quote-layout"><div class="quote-main"><section class="card-panel"><div class="panel-heading"><div><h2>Final quotation review</h2><p>'+esc(quote.no)+' · '+esc(quote.customerName)+'</p></div></div>'+itemTable(quote.items,false)+'</section><section class="card-panel"><h3>Terms & conditions / notes</h3>'+qf('Quotation remarks','terms',{type:'textarea',rows:9})+'</section><section class="card-panel"><h3>Tax, discount & status</h3><div class="grid cols-3">'+qf('GST type','gstType',sel(['CGST/SGST','IGST','NONE'],{placeholder:null}))+qf('GST rate (%)','gstRate',nm())+qf('Payment mode','paymentMode',sel(['FULL AMOUNT','CASH','CHEQUE','CASH & CHEQUE'],{placeholder:null}))+qf('Tax portion basis','taxPortionType',sel(['FULL','PERCENT','AMOUNT'],{placeholder:null}))+qf('Tax portion value','taxPortionValue',nm())+qf('Discount type','discountType',sel(['NONE','PERCENT','AMOUNT'],{placeholder:null}))+qf('Discount value','discountValue',nm())+qf('Round off','roundMode',sel([pair('AUTO','Nearest whole rupee'),pair('MANUAL','Manual')],{placeholder:null}))+qf('Manual round off (₹)','roundOff',{type:'number',readonly:quote.roundMode!=='MANUAL'})+qf('Status','status',sel(['DRAFT','CONFIRMED','CANCELLED'],{placeholder:null}))+'</div><p class="small mt">Review the applicable GST and tax portion before issuing the quotation. Payment by cash or cheque does not automatically change the tax basis.</p></section></div><aside class="price-side"><div class="summary"><div class="summary-head">Quotation total summary</div><div class="summary-body" id="quoteSummary"></div><div class="summary-body"><button class="btn btn-primary full" data-action="save-quote">Save quotation</button><button class="btn btn-outline-primary full mt" data-action="preview-current">Preview / Print</button><button class="btn btn-light full mt" data-action="step" data-step="2">← Back to items</button></div></div></aside></div>';
 refreshQuoteTotal();
}
function totalsHtml(t){return summaryRow('Subtotal',t.subtotal)+summaryRow('Discount',t.discount)+summaryRow('Taxable amount',t.taxable)+(t.cgst?summaryRow('CGST',t.cgst):'')+(t.sgst?summaryRow('SGST',t.sgst):'')+(t.igst?summaryRow('IGST',t.igst):'')+summaryRow('Tax amount',t.tax)+summaryRow('Round off',t.roundOff)+summaryRow('Grand total',t.grand,'grand')}
function refreshQuoteTotal(){if($('quoteSummary'))$('quoteSummary').innerHTML=totalsHtml(calculateTotals(quote.items,quote))}
const hasWorkOrder=id=>store.orders.some(o=>o.quotationId===id&&(!o.sourceWorkspace||o.sourceWorkspace===(store.uid||'LOCAL')));
function openExisting(id,duplicate=false){
 if(dirty&&!confirm('Discard the current unsaved quotation?'))return;
 const source=store.quotes.find(q=>q.id===id);if(!source)return;
 if(!duplicate&&hasWorkOrder(id)){toast('This quotation has a workshop order. Duplicate it for a new revision; the confirmed order stays unchanged.',true);return;}
 quote=clone(source);if(duplicate){quote.id=null;quote.no=store.previewNumber();quote.date=dateToday();quote.validity=addDate(quote.date,parseInt(store.settings.quotation_validity)||30);quote.status='DRAFT';quote.source='app';delete quote.workOrderId;delete quote.confirmedAt;}
 quote.roundMode??='MANUAL';quote.taxPortionType??='FULL';quote.discountValue??=0;
 item=newItem();itemEdit=-1;dirty=duplicate;step=1;page='quotation';render();window.scrollTo(0,0);
}
async function saveQuote(){
 if(quote.id&&hasWorkOrder(quote.id)){toast('This quotation already has a workshop order. Duplicate it before revising.',true);return;}
 if(!validCustomer()||!quote.items.length){toast('Customer details and at least one item are required.',true);return}
 if(saving)return;saving=true;
 try{
  if(number(quote.gstRate)<0||number(quote.discountValue)<0)throw Error('GST and discount values must be non-negative.');
  if(!quote.id){quote.no=await store.allocateNumber();quote.id=quote.no.replaceAll('/','-')}
  const out={...quote,source:'app',totals:calculateTotals(quote.items,quote),updatedAt:new Date().toISOString()};
  await store.save('quotes',out.id,out);quote=out;dirty=false;
  toast('Quotation '+quote.no+' saved successfully.');renderQuote();
 }catch(e){toast('Could not save: '+e.message,true)}finally{saving=false}
}
const customerFields=[['Customer name','customer_name'],['Customer ID','customer_id'],['Address','address'],['GSTIN','gstin'],['Contact person','contact_person'],['Mobile number','mobile_number'],['Project / site name','project_site_name'],['Site address','site_address'],['State','state'],['State code','state_code'],['Status','status'],['Remarks','remarks']];
function renderCustomers(){
 const list=store.customers.filter(c=>[c.customer_name,c.contact_person,c.mobile_number,c.gstin,c.address].join(' ').toLowerCase().includes(customerSearch.toLowerCase()));
 $('content').innerHTML='<section class="card-panel"><div class="panel-heading"><div><h2>Customer Master</h2><p>Saved customer and project records</p></div><button class="btn btn-primary" data-action="add-customer">+ Add customer</button></div><div class="toolbar mb"><input class="form-control" id="customerSearch" value="'+esc(customerSearch)+'" placeholder="Search customer or GSTIN"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Address / site</th><th>Contact</th><th>Mobile</th><th>GSTIN</th><th>Status</th><th>Action</th></tr></thead><tbody>'+(list.map(c=>'<tr><td><b>'+esc(c.customer_name)+'</b><div class="table-sub">'+esc(c.customer_id||'')+'</div></td><td>'+esc(c.address||c.customer_address||'')+'<div class="table-sub">'+esc(c.project_site_name||'')+'</div></td><td>'+esc(c.contact_person||'')+'</td><td>'+esc(c.mobile_number||'')+'</td><td>'+esc(c.gstin||'')+'</td><td>'+esc(c.status||'ACTIVE')+'</td><td><div class="actions"><button class="btn btn-light btn-sm" data-action="edit-customer" data-id="'+esc(c.id)+'">Edit</button><button class="btn btn-outline-danger btn-sm" data-action="delete-customer" data-id="'+esc(c.id)+'">Delete</button></div></td></tr>').join('')||'<tr><td colspan="7" class="empty">No customers found.</td></tr>')+'</tbody></table></div></section>';
}
function editCustomer(id){
 const c=id?clone(store.customers.find(x=>x.id===id)): {id:uid(),customer_id:'CUST-'+String(store.customers.length+1).padStart(3,'0'),status:'ACTIVE'};
 if(!c)return;
 showModal(id?'Edit customer':'New customer','<div class="grid cols-3">'+customerFields.map(([label,k])=>field(label,'modal',k,c[k]??'',k==='status'?sel(['ACTIVE','INACTIVE'],{placeholder:null}):['address','site_address','remarks'].includes(k)?{type:'textarea',span:2}:{required:k==='customer_name'})).join('')+'</div><div class="quote-footer"><button class="btn btn-light" data-action="close-modal">Cancel</button><button class="btn btn-primary" data-action="save-customer">Save customer</button></div>',{kind:'customer',data:c});
}
const masterGroups=[
 ['Identification',[['Master ID','master_id'],['Master type','master_type'],['Category','category'],['Option','option'],['Status','status'],['Sequence','sequence'],['Remarks','remarks']]],
 ['Frame / architrave dimensions',[['Wood material','wood_material'],['Position','position'],['Section height','section_height'],['Section height unit','section_height_unit'],['Section thickness','section_thickness'],['Section thickness unit','section_thickness_unit'],['Standard frame height','standard_frame_height'],['Frame height unit','frame_height_unit'],['Standard width','standard_width'],['Standard width unit','standard_width_unit']]],
 ['Door / face / material specifications',[['Door thickness','door_thickness'],['Door thickness unit','door_thickness_unit'],['Core type','core_type'],['Face specification','face_specification'],['Side 1 type','side_1_type'],['Side 2 type','side_2_type'],['Veneer type','veneer_type'],['Finish name / code','finish_name_code'],['Laminate thickness','laminate_thickness'],['Laminate thickness unit','laminate_thickness_unit'],['Company name','company_name'],['Laminate code','laminate_code'],['Paint type','paint_type'],['Extra spec name','extra_spec_name'],['Glass thickness','glass_thickness'],['Glass thickness unit','glass_thickness_unit']]],
 ['Rates and margins',[['Purchase rate','purchase_rate'],['Margin %','margin'],['Work %','work'],['Margin amount','margin_amount'],['Work amount','work_amount'],['Final rate','final_rate'],['Rate basis','rate_basis'],['Rate multiplier','rate_multiplier'],['Polish purchase rate','polish_purchase_rate'],['Polish margin %','polish_margin'],['Polish work %','polish_work'],['Polish margin amount','polish_margin_amount'],['Polish work amount','polish_work_amount'],['Polish final rate','polish_final_rate']]],
 ['Architrave / laminate processing',[['Arch wastage %','arch_wastage'],['Arch seasoning rate / CFT','arch_seasoning_rate_cft'],['Arch chemical rate / CFT','arch_chemical_treatment_rate_cft'],['Arch making rate / RFT','arch_making_rate_rft'],['Laminate pressing cost / side','laminate_pressing_cost_side'],['Laminate pressing one side / leaf','laminate_pressing_one_side_leaf'],['Laminate pressing both sides / leaf','laminate_pressing_both_sides_leaf']]]];
const numericKeys=new Set(['sequence','section_height','section_thickness','standard_frame_height','standard_width','door_thickness','laminate_thickness','glass_thickness','purchase_rate','margin','work','margin_amount','work_amount','final_rate','rate_multiplier','polish_purchase_rate','polish_margin','polish_work','polish_margin_amount','polish_work_amount','polish_final_rate','arch_wastage','arch_seasoning_rate_cft','arch_chemical_treatment_rate_cft','arch_making_rate_rft','laminate_pressing_cost_side','laminate_pressing_one_side_leaf','laminate_pressing_both_sides_leaf']);
const masterTypes=()=>unique(store.masters.map(r=>r.master_type)).sort();
function renderMasters(){
 const list=store.masters.filter(r=>(!masterFilter||r.master_type===masterFilter)&&[r.master_id,r.id,r.master_type,masterLabel(r),r.rate_basis].join(' ').toLowerCase().includes(masterSearch.toLowerCase()));
 const size=25,max=Math.max(0,Math.ceil(list.length/size)-1);masterPage=Math.min(masterPage,max);const shown=list.slice(masterPage*size,(masterPage+1)*size);
 $('content').innerHTML='<section class="card-panel"><div class="panel-heading"><div><h2>Master Data</h2><p>'+store.masters.length+' source records · Dropdown options and pricing masters from your workbook</p></div><div class="actions"><button class="btn btn-outline-primary" data-action="upload-master"><i class="bi bi-file-earmark-excel"></i> Upload Master Data</button><button class="btn btn-primary" data-action="add-master">+ Add master row</button></div></div><div class="toolbar mb"><select class="form-select" id="masterFilter">'+selections(masterTypes(),masterFilter,'All master types')+'</select><input class="form-control" id="masterSearch" value="'+esc(masterSearch)+'" placeholder="Search master data"><button class="btn btn-light" data-action="manage-fixing">Fixing rates</button><button class="btn btn-light" data-action="export-masters">Export CSV</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Master ID</th><th>Master type</th><th>Category / specification</th><th>Basis</th><th class="numeric">Purchase rate</th><th class="numeric">Final rate</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+(shown.map(r=>'<tr><td>'+esc(r.master_id||('Excel row '+(r.excel_row||'new')))+'</td><td>'+esc(r.master_type)+'</td><td><b>'+esc(masterLabel(r))+'</b></td><td>'+esc(r.rate_basis||'—')+'</td><td class="numeric">'+(optional(r.purchase_rate)===null?'—':esc(r.purchase_rate.toFixed?r.purchase_rate.toFixed(2):r.purchase_rate))+'</td><td class="numeric">'+esc(r.rate_basis?rateLabel(r):'—')+'</td><td>'+esc(r.status||'Not specified')+'</td><td><button class="btn btn-light btn-sm" data-action="edit-master" data-id="'+esc(r.id)+'">Edit</button></td></tr>').join('')||'<tr><td colspan="8" class="empty">No matching master records.</td></tr>')+'</tbody></table></div><div class="pager"><span>Showing '+(list.length?masterPage*size+1:0)+'–'+Math.min((masterPage+1)*size,list.length)+' of '+list.length+'</span><div class="actions"><button class="btn btn-light btn-sm" data-action="master-prev" '+(masterPage===0?'disabled':'')+'>Previous</button><button class="btn btn-light btn-sm" data-action="master-next" '+(masterPage>=max?'disabled':'')+'>Next</button></div></div></section>';
}
function editMaster(id,type){
 const r=id?clone(store.masters.find(x=>x.id===id)):{id:uid(),master_type:type||masterFilter||'FRAME RATE',status:'ACTIVE',sequence:1};
 if(!r)return;
 if(!id&&r.master_type==='FRAME RATE'){r.category='FRAME RATE';r.rate_basis='CFT';r.wood_material=item?.frame?.wood||'TEAK';r.section_height=item?.frame?.sh||'';r.section_height_unit=item?.frame?.shUnit||'MM';r.section_thickness=item?.frame?.st||'';r.section_thickness_unit=item?.frame?.stUnit||'MM';r.frame_height_unit='FEET'}
 const masterField=([l,k])=>field(l,'modal',k,r[k]??'',k==='master_type'?sel(masterTypes(),{placeholder:null,required:true}):k==='status'?sel(['ACTIVE','INACTIVE'],{placeholder:null}):k==='rate_basis'?sel(['CFT','RFT','SQFT','FIXED','PERCENTAGE','SIDE','SHEET','LEAF'],{placeholder:'No basis'}):k.endsWith('_unit')?sel(units,{placeholder:'Select unit'}):k==='position'?sel(['FRONT','REAR'],{placeholder:'Not applicable'}):numericKeys.has(k)?nm():{});
 const html=masterGroups.map(([label,fields],index)=>'<details class="details-block" '+(index===0||index===3||(r.master_type==='FRAME RATE'&&index===1)?'open':'')+'><summary>'+esc(label)+'</summary><div class="details-body grid cols-3">'+fields.map(masterField).join('')+(index===3?'<div class="field span-3"><button class="btn btn-outline-primary btn-sm" data-action="calc-master-final">Calculate final rates from purchase, margin & work %</button></div>':'')+'</div></details>').join('');
 showModal(id?'Edit Master Data row':'Add Master Data row','<p class="small">Leave an unknown rate blank. Enter 0 only when it is explicitly a zero rate. Changes apply to future calculations; already saved quotations retain their prices.</p>'+html+'<div class="quote-footer"><button class="btn btn-light" data-action="close-modal">Cancel</button><button class="btn btn-primary" data-action="save-master">Save Master Data</button></div>',{kind:'master',data:r});
}
function uploadMaster(){
 const data={kind:'master-upload',parsed:null,plan:null,mode:'MERGE',busy:false,baseline:JSON.stringify(store.masters)};
 showModal('Upload Master Data','<div class="notice"><b>Only Master Data will be changed.</b> Customers, saved quotations, pricing snapshots and company settings will remain unchanged. New or edited quotation items use the updated rates and dropdown options after approval.</div><div class="grid cols-2 mt"><div class="field span-2"><label for="masterUploadFile">Choose the company Excel Quote Maker (.xlsx) or Master Data CSV</label><input type="file" class="form-control" id="masterUploadFile" accept=".xlsx,.csv"><small>The application reads the Master_Data worksheet, or a single-sheet master workbook. Keep its original column headings.</small></div><div class="field span-2"><button class="btn btn-primary" data-action="preview-master-upload"><i class="bi bi-search"></i> Validate & preview file</button> <button class="btn btn-light" data-action="export-masters">Download current Master Data CSV</button></div></div><div id="uploadMasterStatus" class="mt" aria-live="polite"></div><div id="uploadMasterPreview" class="mt"></div>',data);
}
function uploadStatus(message,error=false){
 const el=$('uploadMasterStatus');if(!el)return;el.className=message?'notice mt'+(error?' error':''):'mt';el.textContent=message||'';
}
function uploadPreview(){
 if(modalData?.kind!=='master-upload'||!modalData.parsed)return;
 const data=modalData,parsed=data.parsed,mode=data.mode,plan=planImport(store.masters,parsed.records,mode,uid);data.plan=plan;
 const c=plan.counts,changes=plan.changes.filter(r=>r.kind!=='UNCHANGED'),notReady=mode==='REPLACE'&&plan.incomplete.length>0;
 const blanks=parsed.records.filter(r=>r.rate_basis&&r.final_rate===undefined&&r.purchase_rate===undefined).length;
 const nochange=!changes.length;
 const typeSummary=Object.entries(parsed.records.reduce((m,r)=>(m[r.master_type]=(m[r.master_type]||0)+1,m),{})).sort((a,b)=>a[0].localeCompare(b[0]));
 const cards=[['Rows in file',parsed.records.length],['New',c.add],['Changed',c.update],['Removed',c.remove],['Unchanged',c.unchanged],['After upload',plan.rows.length]];
 const rowLabel=r=>masterLabel(r)||r.master_type;
 $('uploadMasterPreview').innerHTML='<section class="spec-section"><div class="panel-heading"><div><h3>Review import</h3><p>'+esc(parsed.filename)+' · '+esc(parsed.sheet)+' · '+esc(parsed.format)+'</p></div></div><div class="grid cols-2"><div class="field span-2"><label for="masterUploadMode">Import mode</label><select id="masterUploadMode" class="form-select"><option value="MERGE" '+(mode==='MERGE'?'selected':'')+'>Update matching rows and add new rows (recommended)</option><option value="REPLACE" '+(mode==='REPLACE'?'selected':'')+'>Replace entire Master Data catalog</option></select><small>Merge keeps existing rows that are not in the uploaded file. Replace removes absent rows from future dropdowns.</small></div></div><div class="upload-stats mt">'+cards.map(([label,value])=>'<div class="stat"><span>'+esc(label)+'</span><b>'+value+'</b></div>').join('')+'</div><p class="small mt">'+typeSummary.map(([t,n])=>esc(t)+': '+n).join(' · ')+'</p>'+(blanks?'<p class="notice warn">'+blanks+' pricing rows have no configured purchase/final rate. Blank rates remain blank, not zero; use a reviewed manual override if required.</p>':'')+(parsed.unsupported.length?'<p class="notice warn">These new master types will be stored but are not recognized by the current costing rules: '+esc(parsed.unsupported.join(', '))+'.</p>':'')+(plan.ambiguous.length?'<p class="notice warn">'+plan.ambiguous.length+' duplicate specification matches were resolved in workbook order. Review the changes and master IDs before applying.</p>':'')+(notReady?'<p class="notice error">Full replacement is blocked because the upload lacks these essential active master types: '+esc(plan.incomplete.join(', '))+'. Use Update matching rows instead.</p>':'')+(mode==='REPLACE'&&c.remove?'<p class="notice warn">'+c.remove+' existing master rows will be removed. Existing quotation snapshots are safe, but editing a quotation item may require reselecting removed specifications.</p>':'')+(nochange?'<p class="notice">No changes detected. The uploaded data already matches your Master Data.</p>':'<div class="table-wrap"><table class="data-table"><thead><tr><th>Action</th><th>Master type / specification</th><th>Old rate</th><th>New rate</th></tr></thead><tbody>'+changes.slice(0,50).map(ch=>'<tr><td><span class="tag '+(ch.kind==='REMOVE'?'cancelled':ch.kind==='UPDATE'?'draft':'')+'">'+esc(ch.kind)+'</span></td><td><b>'+esc(ch.row.master_type)+'</b><div class="table-sub">'+esc(rowLabel(ch.row))+'</div></td><td class="numeric">'+(ch.oldRate===null?'Not set':esc(ch.oldRate))+'</td><td class="numeric">'+(ch.newRate===null?'Not set':esc(ch.newRate))+'</td></tr>').join('')+'</tbody></table></div><p class="small mt">Showing '+Math.min(changes.length,50)+' of '+changes.length+' changes. <button class="btn btn-light btn-sm" data-action="download-master-changes">Export complete change list</button></p>')+'<div class="quote-footer"><button class="btn btn-light" data-action="close-modal">Cancel</button><button class="btn btn-primary" data-action="apply-master-upload" '+(notReady||nochange?'disabled':'')+'>Apply Master Data update</button></div></section>';
}
async function previewMasterUpload(){
 const data=modalData;if(data?.kind!=='master-upload'||data.busy)return;
 const file=$('masterUploadFile')?.files?.[0];if(!file){uploadStatus('Please select an .xlsx or .csv file.',true);return}
 data.busy=true;data.parsed=null;data.plan=null;$('uploadMasterPreview').innerHTML='';uploadStatus('Reading and validating Master_Data…');
 try{const parsed=await parseMasterFile(file);if(modalData!==data||$('masterUploadFile')?.files?.[0]!==file)return;data.parsed=parsed;data.baseline=JSON.stringify(store.masters);uploadStatus('File validated successfully. Review the proposed changes before applying.');uploadPreview();}
 catch(error){if(modalData===data)uploadStatus(error.message,true)}finally{data.busy=false}
}
async function applyMasterUpload(){
 const data=modalData;if(data?.kind!=='master-upload'||!data.plan||data.busy)return;
 const {plan}=data;if(plan.mode==='REPLACE'&&plan.incomplete.length)throw Error('A partial master file cannot replace the entire catalog.');
 if(JSON.stringify(store.masters)!==data.baseline){data.baseline=JSON.stringify(store.masters);uploadPreview();throw Error('Master Data changed after preview. Review the refreshed changes before applying.')}
 const c=plan.counts;if(!c.add&&!c.update&&!c.remove)return;
 if(!confirm('Apply Master Data update? '+c.add+' new, '+c.update+' updated, '+c.remove+' removed. Saved quotations will not be repriced.'))return;
 data.busy=true;const btn=document.querySelector('[data-action="apply-master-upload"]');if(btn)btn.disabled=true;uploadStatus('Saving the reviewed Master Data catalog…');
 try{await store.replaceMasterCatalog(plan.rows);if(item)item.reviewed=false;closeModal();refreshAfterMaster();toast('Master Data uploaded. '+plan.rows.length+' rows available for future quotations.')}
 catch(error){if(modalData===data){uploadStatus(error.message,true);if(btn)btn.disabled=false}else toast(error.message,true)}finally{data.busy=false}
}
function manageFixing(){
 const list=gr('FIXING RATE');
 showModal('Fixing rates · Excel Master Data','<p class="notice">General rates may be inherited by detailed leaf / threshold types when their own rate is blank. Enter 0 explicitly for free fixing.</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Category</th><th>Fixing type</th><th>Configured fixed rate (₹)</th><th>Effective rate</th></tr></thead><tbody>'+list.map(r=>{const info=fixingInfo(rows(),r.id);return '<tr><td>'+esc(r.category||'General')+'</td><td><b>'+esc(r.option)+'</b></td><td><input type="number" min="0" step="any" class="form-control" data-fixing-master="'+esc(r.id)+'" value="'+esc(rate(r)??'')+'" placeholder="Not set"></td><td>'+esc(money(info.rate)+(info.inherited?' (default)':''))+'</td></tr>'}).join('')+'</tbody></table></div><div class="quote-footer"><button class="btn btn-light" data-action="close-modal">Close</button><button class="btn btn-primary" data-action="save-fixing">Save fixing rates</button></div>',{kind:'fixing'});
}
const settingFields=[['Company name','company_name'],['Company address','company_address'],['GSTIN','company_gstin'],['State','company_state'],['State code','company_state_code'],['Company mobile','company_mobile'],['Email','company_email'],['Quotation prefix','quotation_prefix'],['Financial year','financial_year'],['Last quotation number','last_quotation_number'],['Default GST rate (%)','default_gst_rate'],['Quotation validity','quotation_validity'],['Bank details','bank_details'],['Terms & conditions','terms_and_conditions']];
function renderSettings(){
 const s=store.settings;
 $('content').innerHTML='<section class="card-panel"><div class="panel-heading"><div><h2>Company settings</h2><p>Imported from the workbook Settings tab.</p></div><button class="btn btn-primary" data-action="save-settings">Save settings</button></div><div class="grid cols-3">'+settingFields.map(([l,k])=>field(l,'s',k,s[k]??'', ['company_address','bank_details','terms_and_conditions'].includes(k)?{span:3,type:'textarea',rows:k==='terms_and_conditions'?7:3}:['last_quotation_number','default_gst_rate'].includes(k)?nm():{})).join('')+'</div></section><section class="card-panel"><div class="panel-heading"><h2>Data & connection</h2></div><p><b>Source:</b> '+esc(seed.source)+' · '+seed.masterRows.length+' master rows · '+seed.quotes.length+' saved quotations · '+seed.quotes.reduce((n,q)=>n+q.items.length,0)+' quotation items</p><p><b>Connection:</b> '+(store.cloud?'Firebase (authenticated user workspace)':'Local storage (this browser)')+'</p><div class="notice warn">The workbook contains private customer and pricing data. Keep this package on a trusted computer; do not publish excel-data.json to a public website. Read README.txt before using Firebase or public hosting.</div><div class="toolbar mt"><button class="btn btn-outline-primary" data-action="upload-master">Upload Master Data</button><button class="btn btn-light" data-action="backup">Download workspace backup</button><button class="btn btn-light" data-action="export-customers">Export customers CSV</button></div></section>';
}
function paper(q){
 const s=store.settings,t=q.totals||calculateTotals(q.items,q),unitSummary=Object.entries(q.items.reduce((a,i)=>(a[i.qtyUnit]=(a[i.qtyUnit]||0)+number(i.qty),a),{})).map(([k,v])=>v+' '+k).join(' · ');
 return '<article class="quote-paper"><div class="paper-head"><div class="paper-company"><h2>'+esc(s.company_name)+'</h2><div>'+esc(s.company_address)+'</div><div><b>GSTIN:</b> '+esc(s.company_gstin)+' &nbsp; | &nbsp; <b>Mobile:</b> '+esc(s.company_mobile)+' &nbsp; | &nbsp; <b>Email:</b> '+esc(s.company_email)+'</div></div><div class="paper-title"><h2>QUOTATION</h2><b>'+esc(q.no)+'</b></div></div><div class="paper-info"><div><div class="paper-label">QUOTATION DETAILS</div><div class="paper-grid"><b>Quotation No.</b><span>'+esc(q.no)+'</span><b>Quotation Date</b><span>'+fmtDate(q.date)+'</span><b>Validity</b><span>'+fmtDate(q.validity)+'</span><b>Status</b><span>'+esc(q.status)+'</span><b>Payment Mode</b><span>'+esc(q.paymentMode)+'</span></div></div><div><div class="paper-label">CUSTOMER / PROJECT DETAILS</div><div class="paper-grid"><b>Customer Name</b><span>'+esc(q.customerName)+'</span><b>Address</b><span>'+esc(q.address)+'</span><b>Contact</b><span>'+esc([q.contact,q.mobile].filter(Boolean).join(' · '))+'</span><b>GSTIN</b><span>'+esc(q.gstin)+'</span><b>Project / Site</b><span>'+esc([q.site,q.siteAddress].filter(Boolean).join(' · '))+'</span></div></div></div><table class="paper-items"><colgroup><col style="width:4%"><col style="width:12%"><col style="width:7%"><col style="width:33%"><col style="width:10%"><col style="width:8%"><col style="width:7%"><col style="width:9%"><col style="width:10%"></colgroup><thead><tr><th>S NO</th><th>DOOR NAME & SIZE</th><th>ITEM</th><th>DESCRIPTION & SPECIFICATION</th><th>BASIC RATE</th><th>FIXING RATE</th><th>QTY WITH UNIT</th><th>TOTAL RATE</th><th>AMOUNT</th></tr></thead><tbody>'+q.items.map((i,n)=>'<tr><td class="center">'+(n+1)+'</td><td><b>'+esc(i.doorName)+'</b><br>SIZE — '+esc(i.height)+' '+esc(i.heightUnit)+' × '+esc(i.width)+' '+esc(i.widthUnit)+savedShutter(i)+'</td><td>'+esc(i.type)+'</td><td class="paper-desc">'+esc(i.description)+'</td><td class="amt">'+money(i.basic)+'</td><td class="amt">'+money(i.fixing)+'</td><td class="center">'+esc(i.qty)+' '+esc(i.qtyUnit)+'</td><td class="amt">'+money(i.rate)+'</td><td class="amt"><b>'+money(i.amount)+'</b></td></tr>').join('')+'<tr><td colspan="9"><b>TOTAL QTY: '+esc(unitSummary)+'</b></td></tr></tbody></table><div class="paper-totals-wrap"><div class="paper-notes"><b>TERMS & CONDITIONS / NOTES</b><br>'+esc(q.terms||s.terms_and_conditions||'')+'</div><div class="paper-totals"><b>TOTAL SUMMARY</b>'+totalsHtml(t)+'</div></div>'+(s.bank_details?'<div class="paper-bank"><b>Bank details</b><br>'+esc(s.bank_details)+'</div>':'')+'<div class="paper-sign"><span>PREPARED BY: '+esc(q.preparedBy||'')+'</span><span>AUTHORIZED SIGNATORY<br>For '+esc(s.company_name)+'</span></div></article>';
}
function preview(q,allowPrint=true){
 const html=paper(q);$('printRoot').innerHTML=html;showModal('Quotation preview · '+q.no,'<div class="spread mb"><span class="small">'+(allowPrint?'Excel-style A4 landscape quotation':'Unsaved preview — save before printing')+'</span><button class="btn btn-primary" data-action="print" '+(allowPrint?'':'disabled')+'><i class="bi bi-printer"></i> Print / Save PDF</button></div><div style="overflow:auto;min-width:0">'+html+'</div>',{kind:'print',allowPrint});
}
function breakdown(index){
 const i=quote.items[index];if(!i)return;const c=i.calculation||{},l=i.source==='excel'?[...(c.frame?.breakdown||[]).map(x=>({...x,section:'Frame'})),...(c.frame?.archFront?.breakdown||[]).map(x=>({...x,section:'Front architrave'})),...(c.frame?.archRear?.breakdown||[]).map(x=>({...x,section:'Rear architrave'})),...(c.door?.breakdown||[]).map(x=>({...x,section:'Door'}))]:(c.lines||[]);
 showModal(i.doorName+' · Cost breakdown','<p class="notice">'+(i.source==='excel'?'Original Excel calculation snapshot. The stored item prices have been preserved.':'Saved calculation breakdown and applied rates for this quotation.')+'</p>'+(c.frameBreakdown?'<div class="cubic-block">'+frameCubicHtml(c.frameBreakdown)+'</div>':'')+'<div class="grid cols-3"><div class="stat"><span>Basic before commission</span><b>'+money(i.basicBefore)+'</b></div><div class="stat"><span>Basic after commission</span><b>'+money(i.basic)+'</b></div><div class="stat"><span>Fixing / item</span><b>'+money(i.fixing)+'</b></div></div><div class="table-wrap mt"><table class="data-table"><thead><tr><th>Section</th><th>Component</th><th>Qty</th><th>Unit</th><th>Rate</th><th>Amount</th></tr></thead><tbody>'+l.map(x=>'<tr><td>'+esc(x.section||'')+'</td><td>'+esc(x.label||'')+'</td><td>'+esc(x.quantity??'')+'</td><td>'+esc(x.unit||'')+'</td><td>'+esc(x.applied??x.rate??'')+'</td><td class="numeric">'+(optional(x.amount)===null?'—':money(x.amount))+'</td></tr>').join('')+'</tbody></table></div><div class="summary-row grand"><span>Saved item amount</span><b>'+money(i.amount)+'</b></div>',{kind:'breakdown'});
}
function csv(rows){
 const keys=unique(rows.flatMap(Object.keys)),safe=x=>{let t=String(x??'');if(typeof x==='string'&&/^[=+@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};
 return '\uFEFF'+keys.map(safe).join(',')+'\r\n'+rows.map(r=>keys.map(k=>safe(r[k])).join(',')).join('\r\n');
}
function download(name,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
function rerenderKeep(id,fn){const el=$(id),at=el?.selectionStart;fn();const next=$(id);if(next&&at!==null&&at!==undefined){next.focus();next.setSelectionRange(at,at)}}
function modalFields(){
 const out=clone(modalData?.data||{});
 document.querySelectorAll('[data-modal]').forEach(e=>{const k=e.dataset.modal,v=e.value;
  if(numericKeys.has(k)){if(v==='')delete out[k];else out[k]=number(v)}
  else if(v==='')delete out[k];else out[k]=v;
 });return out;
}
function refreshAfterMaster(){if(page==='quotation'&&step===2){item.reviewed=false;renderItemStep()}else render()}
async function action(e){
 const b=e.target.closest('[data-action],[data-page]');if(!b)return;
 if(b.dataset.page){go(b.dataset.page);return}
 const a=b.dataset.action,id=b.dataset.id,index=Number(b.dataset.index);
 try{if(a.startsWith('factory-')){if(!['factory-create','factory-issue','factory-labels'].includes(a))throw Error('Open the separate Order to Installation portal.');await factoryUI.action(a,b);return;}switch(a){
  case 'new-quote':startNew();break;
  case 'step':stepTo(Number(b.dataset.step));break;
  case 'commit-item':commitItem();break;
  case 'cancel-item':item=newItem();itemEdit=-1;renderItemStep();break;
  case 'auto-description':item.description=makeDescription(item,rows());document.querySelector('[data-i="description"]').value=item.description;dirty=true;break;
  case 'add-charge':{const id=$('addChargeSelect')?.value;if(!id){toast('Select a master charge.',true);break}if(item.door.charges.some(c=>c.id===id)){toast('This charge is already included.',true);break}item.door.charges.push({id,sides:1});item.reviewed=false;renderItemStep();document.querySelectorAll('.details-block').forEach(d=>{if(d.textContent.includes('Door charges, lipping'))d.open=true});break}
  case 'remove-charge':item.door.charges.splice(index,1);item.reviewed=false;renderItemStep();break;
  case 'edit-item':if(itemEdit>=0&&!confirm('Discard unsaved item changes?'))break;item=fromItem(quote.items[index]);itemEdit=index;renderItemStep();window.scrollTo(0,0);break;
  case 'remove-item':if(confirm('Remove this quotation item?')){quote.items.splice(index,1);item=newItem();itemEdit=-1;dirty=true;renderItemStep()}break;
  case 'item-breakdown':breakdown(index);break;
  case 'save-quote':await saveQuote();break;
  case 'view-quote':{let q=store.quotes.find(q=>q.id===id);if(q)preview(q);break}
  case 'preview-current':preview({...quote,totals:calculateTotals(quote.items,quote)},Boolean(quote.id&&!dirty));break;
  case 'print':if(modalData?.allowPrint)window.print();break;
  case 'edit-quote':openExisting(id,false);break;
  case 'copy-quote':openExisting(id,true);break;
  case 'delete-quote':if(hasWorkOrder(id)){toast('This quotation is linked to a workshop work order and cannot be deleted.',true);break;}if(confirm('Delete this quotation from your register?')){await store.save('quotes',id,null);if(quote?.id===id){quote=null;dirty=false}render();toast('Quotation removed.')}break;
  case 'save-quote-customer':{if(!validCustomer())break;const existing=store.customers.find(c=>c.id===quote.customerId)||store.customers.find(c=>String(c.customer_name||'').toLowerCase()===String(quote.customerName).trim().toLowerCase()&&String(c.mobile_number||'')===String(quote.mobile||''));if(existing&&!confirm('Update this existing customer master record?'))break;const c={...(existing||{}),id:existing?.id||uid(),customer_id:existing?.customer_id||'CUST-'+String(store.customers.length+1).padStart(3,'0'),customer_name:quote.customerName,address:quote.address,customer_address:quote.address,gstin:quote.gstin||'',contact_person:quote.contact||'',mobile_number:quote.mobile||'',project_site_name:quote.site||'',site_address:quote.siteAddress||'',state:quote.state||'',state_code:quote.stateCode||'',status:'ACTIVE'};await store.save('customers',c.id,c);quote.customerId=c.id;renderCustomerStep();toast('Customer saved to Master Data.');break}
  case 'add-customer':editCustomer();break;
  case 'edit-customer':editCustomer(id);break;
  case 'save-customer':{let c=modalFields();if(!String(c.customer_name||'').trim()){toast('Customer name is required.',true);break}if(c.address)c.customer_address=c.address;await store.save('customers',c.id,c);closeModal();render();toast('Customer saved.');break}
  case 'delete-customer':if(confirm('Remove this customer from Master Data? Previously saved quotations are unchanged.')){await store.save('customers',id,null);render();toast('Customer removed.')}break;
  case 'add-master':editMaster(null,b.dataset.type);break;
  case 'edit-master':editMaster(id);break;
  case 'master-prev':masterPage--;renderMasters();break;
  case 'master-next':masterPage++;renderMasters();break;
  case 'calc-master-final':{let out=modalFields();for(const p of ['','polish_']){const base=optional(out[p+'purchase_rate']);if(base!==null){const m=round(base*number(out[p+'margin'])/100),w=round(base*number(out[p+'work'])/100);for(const [k,v] of [[p+'margin_amount',m],[p+'work_amount',w],[p+'final_rate',round(base+m+w)]])document.querySelector('[data-modal="'+k+'"]').value=v}}break}
  case 'save-master':{let r=modalFields();if(!r.master_type)throw Error('Master type is required.');if(r.master_type==='FIXING RATE'&&!r.option)throw Error('Fixing type is required.');if(r.master_type==='FRAME RATE'&&(!r.wood_material||!r.section_height||!r.section_thickness||!r.standard_frame_height))throw Error('Wood, section height/thickness and stock height are required.');for(const k of numericKeys)if(optional(r[k])!==null&&number(r[k])<0)throw Error('Master rates and dimensions cannot be negative.');await store.save('masters',r.id,r);closeModal();refreshAfterMaster();toast('Master Data saved.');break}
  case 'upload-master':uploadMaster();break;
  case 'preview-master-upload':await previewMasterUpload();break;
  case 'apply-master-upload':await applyMasterUpload();break;
  case 'download-master-changes':if(modalData?.plan)download('master-data-upload-changes.csv',csv(modalData.plan.changes.filter(c=>c.kind!=='UNCHANGED').map(c=>({action:c.kind,master_id:c.row.master_id||'',type:c.row.master_type,specification:masterLabel(c.row),old_rate:c.oldRate,new_rate:c.newRate,previous_row:c.previous?JSON.stringify(c.previous):'',imported_row:JSON.stringify(c.row)}))),'text/csv;charset=utf-8');break;
  case 'manage-fixing':manageFixing();break;
  case 'save-fixing':{const entries=[...document.querySelectorAll('[data-fixing-master]')];for(const el of entries){if(el.validity.badInput||number(el.value)<0)throw Error('Enter non-negative fixing rates or leave blank.');}for(const el of entries){const r=clone(rows().find(r=>r.id===el.dataset.fixingMaster));const v=optional(el.value);if(v===rate(r))continue;if(v===null){delete r.purchase_rate;delete r.final_rate}else{r.purchase_rate=v;r.final_rate=v}await store.save('masters',r.id,r)}closeModal();refreshAfterMaster();toast('Fixing master rates saved.');break}
  case 'save-settings':{const s={...store.settings};document.querySelectorAll('[data-s]').forEach(el=>s[el.dataset.s]=el.type==='number'?number(el.value):el.value);if(!s.company_name||!s.financial_year||!s.quotation_prefix)throw Error('Company name, financial year and quotation prefix are required.');if(s.quotation_prefix.includes('/')||s.financial_year.includes('/'))throw Error('Prefix and year must not contain slashes.');await store.save('settings','company',s);render();toast('Settings saved.');break}
  case 'backup':download('casador-workspace-backup.json',JSON.stringify(store.backup(),null,2),'application/json');break;
  case 'export-quotes':download('quotation-register.csv',csv(store.quotes.map(q=>({quotation_no:q.no,date:q.date,customer:q.customerName,project:q.site,status:q.status,validity:q.validity,...q.totals}))),'text/csv;charset=utf-8');break;
  case 'export-customers':download('customer-master.csv',csv(store.customers),'text/csv;charset=utf-8');break;
  case 'export-masters':download('master-data.csv',csv(store.masters),'text/csv;charset=utf-8');break;
  case 'close-modal':closeModal();break;
 }}catch(err){console.error(err);toast(err.message||'An error occurred.',true)}
}
function formValue(el){return el.type==='checkbox'?el.checked:el.value}
function handleItemInput(el,change){
 const k=el.dataset.i;if(!item||!k)return;
 if(el.tagName==='SELECT'&&!change)return;
 let v=formValue(el);
 if(k==='marginEnabled')v=v==='true';
 if(change&&k==='door.sizeMode'&&v==='MANUAL'){const c=estimate(item,rows());Object.assign(item.door,{sizeHeight:c.doorH>0?c.doorH:'',sizeWidth:c.doorW>0?c.doorW:'',sizeUnit:'MM'})}
 set(item,k,v);dirty=true;
 if(k!=='reviewed'&&k!=='description'){item.reviewed=false;const approve=document.querySelector('[data-i="reviewed"]');if(approve)approve.checked=false}
 const rerender=['type','fixingSource','marginEnabled','priceMode','frame.wood','frame.config','frame.polish','frame.glassBeading','door.coreType','door.face','door.vision','door.grooves','door.sizeMode'];
 if(change&&k==='type'){item.fixingId=generalFixId(rows(),item.type);item.qtyUnit=item.type==='SET'?'SETS':'NOS';item.manualFixing='';item.manualBasic='';item.overrides={};Object.assign(item.door,{sizeMode:'AUTO',sizeHeight:'',sizeWidth:'',sizeUnit:'MM'})}
 if(change&&k==='frame.wood'){item.frame.rateId='';item.frame.frontArchId='';item.frame.rearArchId=''}
 if(change&&k==='door.coreType')item.door.coreId='';
 if(change&&k==='fixingSource'&&v==='MANUAL')item.manualFixing=fixingInfo(rows(),item.fixingId).rate??'';
 if(change&&k==='fixingId'&&item.fixingSource==='MANUAL')item.manualFixing='';
 if(change&&rerender.includes(k)){const open=[...document.querySelectorAll('.details-block')].filter(d=>d.open).map(d=>d.querySelector('summary')?.textContent);renderItemStep();document.querySelectorAll('.details-block').forEach(d=>{if(open.includes(d.querySelector('summary')?.textContent))d.open=true});return}
 if(k!=='description'&&k!=='reviewed')renderPrice();
}
function handleQuoteInput(el,change){
 if(!quote)return;const k=el.dataset.q;
 if(el.tagName==='SELECT'&&!change)return;
 set(quote,k,formValue(el));dirty=true;
 if(change&&k==='customerId'&&quote.customerId){const c=store.customers.find(c=>c.id===quote.customerId);if(c){Object.assign(quote,{customerName:c.customer_name,address:c.address||c.customer_address||'',gstin:c.gstin||'',contact:c.contact_person||'',mobile:c.mobile_number||'',site:c.project_site_name||'',siteAddress:c.site_address||'',state:c.state||'',stateCode:c.state_code||''});renderCustomerStep();return}}
 if(change&&k==='date'){quote.validity=addDate(quote.date,parseInt(store.settings.quotation_validity)||30);const v=document.querySelector('[data-q="validity"]');if(v)v.value=quote.validity}
 if(step===3){if(change&&k==='roundMode'){renderReviewStep();return}refreshQuoteTotal()}
}
document.addEventListener('click',action);
document.addEventListener('input',e=>{
 const el=e.target;if(el.dataset.i&&el.type!=='checkbox')handleItemInput(el,false);else if(el.dataset.q)handleQuoteInput(el,false);
 if(el.id==='masterSearch'){masterSearch=el.value;masterPage=0;rerenderKeep('masterSearch',renderMasters)}
 if(el.id==='quoteSearch'){quoteSearch=el.value;rerenderKeep('quoteSearch',renderRegister)}
 if(el.id==='customerSearch'){customerSearch=el.value;rerenderKeep('customerSearch',renderCustomers)}
});
document.addEventListener('change',e=>{
 const el=e.target;if(el.dataset.i)handleItemInput(el,true);else if(el.dataset.q)handleQuoteInput(el,true);
 if(el.dataset.override!==undefined){const k=el.dataset.override;if(el.value==='')delete item.overrides[k];else item.overrides[k]=el.value;item.reviewed=false;dirty=true;const ck=document.querySelector('[data-i="reviewed"]');if(ck)ck.checked=false;renderPrice()}
 if(el.id==='masterUploadMode'&&modalData?.kind==='master-upload'){modalData.mode=el.value;uploadPreview()}
 if(el.id==='masterUploadFile'&&modalData?.kind==='master-upload'){modalData.parsed=null;modalData.plan=null;if($('uploadMasterPreview'))$('uploadMasterPreview').innerHTML='';uploadStatus('File selected. Click Validate & preview file.')}
 if(el.id==='masterFilter'){masterFilter=el.value;masterPage=0;renderMasters()}
 if(el.id==='quoteFilter'){quoteFilter=el.value;renderRegister()}
});
$('menuBtn').onclick=()=>$('sidebar').classList.toggle('open');$('closeModal').onclick=closeModal;
const loginView=createLoginUI(()=>store);
$('loginSignOut').onclick=async()=>{try{await store.logout()}catch(err){loginView.status(store?.authBlocked?'blocked':'error',err.message)}};
$('logoutBtn').onclick=async()=>{if(dirty&&!confirm('Discard the unsaved quotation and sign out?'))return;try{await store.logout()}catch(err){toast(err.message,true)}};
window.addEventListener('pagehide',()=>factoryUI?.stopScan());
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
async function boot(){
 try{
  const response=await fetch('./excel-data.json');if(!response.ok)throw Error('Excel data could not be loaded. Extract the ZIP and run START_CASADOR.bat.');
  seed=await response.json();
  store=new DataStore(seed,(user,error)=>{
   if(store.cloud&&!user){factoryUI?.stopScan();closeModal();$('printRoot').innerHTML='';$('content').innerHTML='';loginView.resetPassword();$('login').hidden=false;$('app').hidden=true;quote=null;item=null;dirty=false;loginView.status(store.authBlocked?'blocked':error?'error':'ready',error?.message||'');return}
   loginView.resetPassword();loginView.status('ready','');$('login').hidden=true;$('app').hidden=false;$('logoutBtn').hidden=!store.cloud;$('connectionLabel').textContent=store.cloud?'Firebase • signed in':'Local workspace';
   page='dashboard';render();
  },'sales');
  store.onAuthStatus=(kind,message)=>{
   // Hide any previous account's content while the new session is checked.
   factoryUI?.stopScan();closeModal();$('printRoot').innerHTML='';$('content').innerHTML='';
   $('app').hidden=true;$('login').hidden=false;quote=null;item=null;dirty=false;
   loginView.status(kind,message);
  };
  factoryUI=createFactoryUI({store,go,showModal,closeModal,toast,salesOnly:true});
  if(store.cloud){$('app').hidden=true;$('login').hidden=false}
  await store.init();
 }catch(e){console.error(e);$('app').hidden=true;$('login').hidden=false;loginView.status('blocked','Unable to start: '+e.message+' Open through START_CASADOR.bat, check internet and reload.');}
}
boot();
