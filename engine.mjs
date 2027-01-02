// CASADOR quotation engine. Geometry and rate-basis calculations reconstructed
// from the saved Excel item/calculation JSON. New estimates require review.
export const number=(v,f=0)=>v===null||v===undefined||String(v).trim()===''||!Number.isFinite(Number(v))?f:Number(v);
export const optional=v=>v===null||v===undefined||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
export const round=(v,p=2)=>Math.round((v+Number.EPSILON)*10**p)/10**p;
export const money=v=>v===null||v===undefined?'Not set':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
export const mm=(v,u='MM')=>number(v)*({MM:1,CM:10,INCH:25.4,INCHES:25.4,FEET:304.8,FT:304.8}[u]??1);
export const ft=(v,u='MM')=>mm(v,u)/304.8;
export const active=rows=>rows.filter(r=>String(r.status||'ACTIVE').toUpperCase()==='ACTIVE');
export const rate=r=>optional(r?.final_rate)??optional(r?.purchase_rate);
export const group=(rows,t,c)=>active(rows).filter(r=>r.master_type===t&&(c===undefined||r.category===c));
export const byId=(rows,id)=>active(rows).find(r=>r.id===id);
export const ceilStep=(x,s)=>Math.ceil((x-1e-8)/s)*s;
export function fixingInfo(rows,id){
 const all=group(rows,'FIXING RATE'), r=all.find(x=>x.id===id);
 if(!r)return {rate:null,row:null};
 const own=rate(r),base=r.category?all.find(x=>!x.category&&x.option===r.category):null;
 return {row:r,rate:own??rate(base),inherited:own===null&&rate(base)!==null,base:base?.option};
}
export const generalFixId=(rows,type)=>group(rows,'FIXING RATE').find(x=>!x.category&&x.option===type)?.id||'';
export function commercialFrame(f,h,w){
 const sh=mm(f.sh,f.shUnit),st=mm(f.st,f.stUnit);
 return {sh,st,hi:ceilStep(sh/25.4+.01,.5),ti:ceilStep(st/25.4+.01,.5),h:ceilStep(h+.25,.25),w:ceilStep(w+.125,.25)};
}
export function chooseFrameRate(rows,f,h,w){
 if(f.rateId)return byId(rows,f.rateId);
 const c=commercialFrame(f,h,w); 
 const list=group(rows,'FRAME RATE').filter(r=>r.wood_material===f.wood&&rate(r)!==null);
 const candidates=list.map(r=>({r,sh:mm(r.section_height,r.section_height_unit||'INCH')/25.4,st:mm(r.section_thickness,r.section_thickness_unit||'INCH')/25.4,h:ft(r.standard_frame_height,r.frame_height_unit||'FEET')}))
 .filter(x=>x.sh+.001>=c.hi&&x.st+.001>=c.ti&&x.h+.001>=c.h)
 .sort((a,b)=>((a.sh-c.hi)+(a.st-c.ti))*100+(a.h-c.h)-(((b.sh-c.hi)+(b.st-c.ti))*100+(b.h-c.h)));
 return candidates[0]?.r;
}
export function estimate(item,rows){
 const lines=[],warnings=[],issues=[],over=item.overrides||{},f=item.frame||{},d=item.door||{};
 const type=item.type,hasFrame=type!=='DOOR/SHUTTER',hasDoor=type!=='FRAME';
 let H=ft(item.height,item.heightUnit),W=ft(item.width,item.widthUnit);
 if(H<=0||W<=0){issues.push('Enter positive opening height and width.');H=Math.max(H,0);W=Math.max(W,0)}
 const add=(section,key,label,qty,unit,master,basis='linear',meta='')=>{
  const v=optional(over[key]), applied=v??optional(master),valid=applied!==null&&applied>=0;
  const amount=valid?round(basis==='percent'?qty*applied/100:qty*applied):0;
  if(!valid)issues.push(label+': rate is not configured. Enter an override or use reviewed manual basic rate.');
  lines.push({section,key,label,quantity:round(qty,4),unit,master:optional(master),applied:valid?applied:null,amount,meta,overridden:v!==null});
  return amount;
 };
 const m=(t,c,o)=>group(rows,t,c).find(r=>o===undefined||String(r.option)===String(o));
 const charge=(r,quantities)=>{const b=r?.rate_basis||'FIXED';return {qty:quantities[b]??1,unit:b,mode:b==='PERCENTAGE'?'percent':'linear',multiplier:number(r?.rate_multiplier,1)}};
 let frameTotal=0,archTotal=0,doorTotal=0,doorH=H,doorW=W,frameRft=0,frameCft=0,frameSqft=0,archFront=0,archRear=0;
 let frameStock=null,frameArea=0,leaf=1,laminateTotal=0,doorSubtotal=0,frameBreakdown=null;
 if(hasFrame&&H>0&&W>0){
  const c=commercialFrame(f,H,W);const sill=f.config==='WITH THRESHOLD'?2:1;
  if(c.sh<=0||c.st<=0)issues.push('Enter a valid frame section height and thickness.');
  if(!f.wood)issues.push('Select wood material.');
  const windows=Math.min(2,Math.max(0,number(String(f.config).match(/WITH (\d) WINDOW/)?.[1])));
  const pieces=[{label:'Verticals',actual:H,stock:c.h,n:2},{label:'Top Sill',actual:W,stock:c.w,n:sill}];
  for(let i=1;i<=windows;i++){
   const wh=ft(f['window'+i+'Height'],f['window'+i+'Unit']||'MM'),ww=ft(f['window'+i+'Width'],f['window'+i+'Unit']||'MM');
   if(wh<=0||ww<=0)issues.push('Window '+i+' height and width are required.');
   pieces.push({label:'Window '+i+' verticals',actual:wh,stock:ceilStep(wh+.25,.25),n:2},{label:'Window '+i+' horizontals',actual:ww,stock:ceilStep(ww+.125,.25),n:2});
  }
  frameRft=round(pieces.reduce((s,p)=>s+p.actual*p.n,0),4);
  const rawCft=round(pieces.reduce((s,p)=>s+round(p.stock*c.hi*c.ti*p.n/144,4),0),4);
  const wasteRate=optional(over.frameWastage)??rate(m('FRAME CHARGE','WASTAGE'));
  if(wasteRate===null||wasteRate<0)issues.push('Frame wastage rate is missing or invalid.');
  const waste=round(rawCft*number(wasteRate)/100,4);frameCft=round(rawCft+waste,4);
  // Display individual frame members without changing the original grouped commercial rounding.
  const member=(label,p,n)=>({label,lengthFt:p.stock,widthIn:c.hi,depthIn:c.ti,nos:n,cft:p.stock*c.hi*c.ti*n/144});
  const members=[member('Verticals',pieces[0],2),member('Top Sill',pieces[1],1)];
  if(sill===2)members.push(member('Threshold',pieces[1],1));
  for(const p of pieces.slice(2))members.push(member(p.label,p,p.n));
  if(c.sh>0&&c.st>0)frameBreakdown={members,rawCft,wasteRate,wasteCft:waste,totalCft:frameCft};

  frameSqft=round(frameRft*(c.sh+2*c.st)/304.8,4);
  frameStock=chooseFrameRate(rows,f,H,W);
  const frameWood=add('Frame','frameWood','Frame wood',frameCft,'CFT',rate(frameStock),'linear',frameStock?'Stock '+frameStock.section_height+'×'+frameStock.section_thickness+' '+frameStock.section_height_unit+'; '+frameStock.standard_frame_height+' ft':'No matching stock rate');
  const seasoning=add('Frame','seasoning','Seasoning',frameCft,'CFT',rate(m('FRAME CHARGE','SEASONING')));
  const chem=add('Frame','frameChemical','Chemical treatment',frameCft,'CFT',rate(m('FRAME CHARGE','CHEMICAL TREATMENT')));
  const making=add('Frame','frameMaking','Frame making',frameRft,'RFT',rate(m('FRAME CHARGE','FRAME MAKING')));
  const base=round(frameWood+seasoning+chem+making);
  frameTotal=base+add('Frame','frameOverhead','Margin & overheads',base,'%',rate(m('FRAME CHARGE','MARGIN & OVERHEADS')),'percent');
  if(f.polish==='WITH POLISH'){
   const row=m('FRAME CHARGE','FRAME POLISH FINISH',f.finish)||m('FRAME CHARGE','SURFACE FINISH',f.finish);
   const qty=row?.rate_basis==='RFT'?frameRft:frameSqft;
   frameTotal+=add('Frame','framePolish','Frame surface finish · '+f.finish,qty,row?.rate_basis||'SQFT',rate(row)??optional(frameStock?.polish_final_rate));
  }
  for(const [key,cat] of [['primer','BITUMINOUS PRIMER'],['transportation','TRANSPORTATION'],['packing','PACKING'],['foam','FOAM'],['anchor','ANCHOR FASTENERS'],['other','OTHER CHARGES']]){
   if(!f[key])continue;const row=m('FRAME CHARGE',cat);const q=charge(row,{CFT:frameCft,RFT:frameRft,SQFT:frameSqft,FIXED:1});
   frameTotal+=add('Frame','f_'+key,cat,q.qty*q.multiplier,q.unit,rate(row),q.mode);
  }
  // Architraves: use their own material/processing costs; quote at reference RFT + 1 ft.
  for(const pos of ['front','rear']){
   const a=byId(rows,f[pos+'ArchId']);if(!a)continue;
   const ah=mm(a.section_height,a.section_height_unit||'MM'),at=mm(a.section_thickness,a.section_thickness_unit||'MM');
   const h=H+(pos==='front'?ah/304.8:0),w=W+(pos==='front'?2*ah/304.8:0);
   const length=round(2*h+w,4),ref=round(2*H+W,4),quoteRft=ref+1;
   const ch=ceilStep(h+.125,.25),cw=ceilStep(w+.125,.25),ahi=ceilStep(ah/25.4+.125,.25),ati=ceilStep(at/25.4+.125,.25);
   const raw=round(round(2*ch*ahi*ati/144,4)+round(cw*ahi*ati/144,4),4);
   const wastage=optional(over[pos+'Wastage'])??optional(a.arch_wastage);
   if(wastage===null||wastage<0)issues.push(pos+' architrave wastage is blank or invalid.');
   const cft=round(raw+round(raw*number(wastage)/100,4),4);
   const area=round(length*(ah+2*at)/304.8,4);
   const label=pos==='front'?'Front architrave':'Rear architrave';
   const wood=add(label,pos+'Wood','Wood',cft,'CFT',optional(a.purchase_rate),'linear',quoteRft.toFixed(4)+' quotation R.ft');
   const season=add(label,pos+'Season','Seasoning',cft,'CFT',optional(a.arch_seasoning_rate_cft));
   const chemical=add(label,pos+'Chemical','Chemical treatment',cft,'CFT',optional(a.arch_chemical_treatment_rate_cft)??0);
   const make=add(label,pos+'Making','Making',length,'RFT',optional(a.arch_making_rate_rft));
   const basic=wood+season+chemical+make,margin=add(label,pos+'Margin','Margin',basic,'%',optional(a.margin)??0,'percent'),
   work=add(label,pos+'Work','Work',basic,'%',optional(a.work)??0,'percent');
   let total=round((basic+margin+work)/ref*quoteRft);
   if(f.polish==='WITH POLISH'){
    const pol=add(label,pos+'Polish','Polish',area,'SQFT',optional(a.polish_purchase_rate));
    const pm=add(label,pos+'PolishMargin','Polish margin',pol,'%',optional(a.polish_margin)??optional(a.margin)??0,'percent');
    const pw=add(label,pos+'PolishWork','Polish work',pol,'%',optional(a.polish_work)??optional(a.work)??0,'percent');
    total+=round((pol+pm+pw)/ref*quoteRft);
   }
   if(pos==='front')archFront=round(total);else archRear=round(total);
   archTotal+=total;
  }
  if(f.glassBeading){
   const qty=number(f.beadRft);if(qty<=0)issues.push('Enter glass beading R.ft.');
   frameTotal+=add('Frame','glassBeading','Glass beading',qty,'RFT',null);
  }
  const rebate=mm(f.rebate??12,'MM'),loss=c.st-rebate;if(rebate<0||loss<0)issues.push('Rebate depth must be between zero and the frame section thickness.');
  if(type==='SET'){doorH=H-sill*loss/304.8;doorW=W-2*loss/304.8}
  
  frameTotal=round(frameTotal);archTotal=round(archTotal);
 }
 const suggestedDoorH=Number.isFinite(doorH)?round(doorH*304.8,2):0,suggestedDoorW=Number.isFinite(doorW)?round(doorW*304.8,2):0;
 const doorSizeSource=hasDoor&&d.sizeMode==='MANUAL'?'MANUAL':'AUTO';
 if(doorSizeSource==='MANUAL'){
  doorH=ft(d.sizeHeight,d.sizeUnit||'MM');doorW=ft(d.sizeWidth,d.sizeUnit||'MM');
  if(type==='SET'&&(doorH>H+1e-8||doorW>W+1e-8))warnings.push('Entered shutter size is larger than the opening. Verify the actual dimensions.');
 }
 const doorSizeValid=!hasDoor||(doorH>0&&doorW>0&&Number.isFinite(doorH)&&Number.isFinite(doorW)&&round(doorH*304.8,2)>0&&round(doorW*304.8,2)>0);
 if(!doorSizeValid)issues.push(doorSizeSource==='MANUAL'?'Enter positive door / shutter height and width.':'Derived shutter dimensions are non-positive. Check frame section and opening.');
 let area=round(Math.max(doorH,0)*Math.max(doorW,0),4),perimeter=round(2*(Math.max(doorH,0)+Math.max(doorW,0)),4);
 if(hasDoor&&area>0){
  leaf=d.leafType==='DOUBLE LEAF'?2:d.leafType==='SINGLE LEAF'?1:doorW*304.8>1220?2:1;
  const core=byId(rows,d.coreId);if(!core)issues.push('Select a door core and thickness from Master_Data.');
  const coreAmount=add('Door','doorCore','Door core',area,'SQFT',rate(core));
  let base=coreAmount;
  const small=number(item.qty)>0&&number(item.qty)<5?add('Door','smallQty','Small quantity surcharge',coreAmount,'%',rate(m('DOOR CHARGE','SMALL QUANTITY SURCHARGE')),'percent'):0;
  base+=small;
  if(leaf===2)base+=add('Door','doubleLeaf','Double leaf surcharge',coreAmount+small,'%',rate(m('DOOR CHARGE','DOUBLE LEAF SURCHARGE')),'percent');
  if(d.doubleCore)base+=add('Door','doubleCore','Double core',area,'SQFT',rate(m('DOOR CHARGE','DOUBLE CORE')));
  if(number(core?.door_thickness)>40&&d.above40)base+=add('Door','above40','Above 40 mm surcharge',coreAmount,'%',rate(m('DOOR CHARGE','ABOVE 40MM SURCHARGE')),'percent');
  const face=group(rows,'FACE SPECIFICATION').find(r=>r.face_specification===d.face);
  const sideTypes=[face?.side_1_type,face?.side_2_type];
  if(!face&&d.face!=='NONE')issues.push('Select a face specification.');
  const veneerSides=sideTypes.filter(x=>x==='VENEER').length,lamSides=sideTypes.filter(x=>x==='LAMINATE').length,paintSides=sideTypes.filter(x=>x==='PAINT').length;
  if(veneerSides){
   const v=byId(rows,d.veneerId);if(!v)issues.push('Select the veneer type/code.');
   const twice=/TWO SIDE|BOTH SIDE/i.test(v?.finish_name_code||'')&&veneerSides===2;
   base+=add('Door','veneer','Veneer · '+(v?.finish_name_code||'select'),area*(twice?1:veneerSides),'SQFT',rate(v));
  }
  if(paintSides)base+=add('Door','paint','Paint face',area*paintSides,'SQFT',null);
  for(const c of d.charges||[]){
   const r=byId(rows,c.id), sides=Math.max(1,number(c.sides,1));if(!r){issues.push('A selected door charge no longer exists.');continue;}
   const q=charge(r,{SQFT:area,RFT:perimeter,CFT:area*mm(core?.door_thickness,'MM')/304.8,FIXED:1,SIDE:leaf,PERCENTAGE:coreAmount});
   base+=add('Door','doorCharge_'+r.id,r.category+' '+(r.option??''),q.qty*sides*q.multiplier,q.unit,rate(r),q.mode);
  }
  if(d.grooves)base+=add('Door','grooves','Grooves',area*Math.max(1,number(d.grooveSides,1)),'SQFT',rate(m('DOOR EXTRA SPEC','GROOVES')));
  if(d.vision){
   const a=ft(d.panelH,d.panelUnit)*ft(d.panelW,d.panelUnit)*number(d.panelCount,1);
   if(a<=0)issues.push('Enter valid vision panel dimensions and count.');
   base+=add('Door','panel','Vision panel',a,'SQFT',null);
   if(d.infill!=='NONE')base+=add('Door','infill','Vision panel '+d.infill,a,'SQFT',null);
  }
  doorSubtotal=round(base);
  doorTotal=round(base+add('Door','doorFinalMargin','Door final margin',base,'%',optional(d.doorFinalMargin),'percent'));
  if(lamSides){
   const lam=byId(rows,d.laminateId);if(!lam)issues.push('Select a laminate material and size.');
   const stockW=ft(lam?.standard_width,lam?.standard_width_unit||'FEET'),stockH=ft(lam?.standard_frame_height,lam?.frame_height_unit||'FEET');
   const leafW=doorW/leaf;
   let sheets=optional(d.sheetQty);
   if(sheets===null){
    if(stockH>0&&stockW>0&&doorH<=stockH+.0001&&leafW<=stockW+.0001){const across=Math.max(1,Math.floor(stockW/leafW+.00001));sheets=Math.ceil(leaf/across)*lamSides;}
    else{issues.push('Laminate dimensions exceed or lack stock dimensions; enter the required sheet quantity.');sheets=0;}
   }
   if(sheets<=0)issues.push('Laminate sheet quantity must be positive.');
   const material=add('Laminate','laminateMaterial','Laminate material · '+(lam?.company_name||''),sheets,'SHEET',optional(lam?.purchase_rate)??rate(lam));
   const matMargin=add('Laminate','laminateMaterialMargin','Laminate material margin',material,'%',optional(lam?.margin)??0,'percent');
   const pressRate=lamSides===2?optional(lam?.laminate_pressing_both_sides_leaf):optional(lam?.laminate_pressing_one_side_leaf);
   const pressing=add('Laminate','laminatePressing','Pressing · '+lamSides+' side(s)',leaf,'LEAF',pressRate);
   const lamBase=material+matMargin+pressing;
   laminateTotal=round(lamBase+add('Laminate','laminateFinalMargin','Laminate final margin',lamBase,'%',optional(d.laminateFinalMargin),'percent'));
   doorTotal+=laminateTotal;
  }
 }
 const estimateBasic=round(frameTotal+archTotal+doorTotal);
 const manual=item.priceMode==='MANUAL';const manualBasic=optional(item.manualBasic);
 let basicBefore=manual?manualBasic:estimateBasic;
 if(manual&&(manualBasic===null||manualBasic<0))issues.push('Enter a non-negative reviewed manual basic rate.');
 const marginPct=item.marginEnabled?optional(item.marginPct):0;
 if(marginPct===null||marginPct<0)issues.push('Enter a non-negative margin percentage.');
 const margin=basicBefore===null?null:round(basicBefore*number(marginPct)/100);
 const basic=basicBefore===null?null:round(basicBefore+margin);
 const info=fixingInfo(rows,item.fixingId);
 const fixing=item.fixingSource==='MANUAL'?optional(item.manualFixing):info.rate;
 if(!info.row)issues.push('Select a fixing type.');
 if(fixing===null||fixing<0)issues.push('Fixing rate is blank. Use a master rate or enter a manual amount (0 if no charge).');
 const qty=number(item.qty);
 if(qty<=0)issues.push('Quantity must be positive.');
 const totalRate=basic===null||fixing===null?null:round(basic+fixing);
 const amount=totalRate===null?null:round(totalRate*qty);
 return {lines,issues:[...new Set(issues)],warnings,frameTotal,archTotal,archFront,archRear,doorTotal,laminateTotal,estimateBasic,basicBefore,marginPct,margin,basic,fixing,totalRate,amount,qty,frameStock,frameRft,frameCft,frameSqft,frameBreakdown,doorSizeSource,doorSizeValid,suggestedDoorH,suggestedDoorW,doorH:round(doorH*304.8,2),doorW:round(doorW*304.8,2),area,perimeter,leaf,doorSubtotal,fixingInfo:info};
}
export function calculateTotals(items,q){
 const subtotal=round(items.reduce((s,i)=>s+number(i.amount),0));
 const dv=Math.max(0,number(q.discountValue));
 const discount=round(Math.min(subtotal,q.discountType==='PERCENT'?subtotal*dv/100:q.discountType==='AMOUNT'?dv:0));
 const net=round(subtotal-discount);
 // Payment method does not change the tax base. Apply partial-tax values only
 // when the operator explicitly selects that basis; do not assume cash is exempt.
 const tp=number(q.taxPortionValue,100);
 const taxable=round(q.taxPortionType==='PERCENT'?net*Math.min(100,Math.max(0,tp))/100:q.taxPortionType==='AMOUNT'?Math.min(net,Math.max(0,tp)):net);
 const taxRate=q.gstType==='NONE'?0:Math.max(0,number(q.gstRate));
 const half=q.gstType==='CGST/SGST'?round(taxable*taxRate/200):0;
 const igst=q.gstType==='IGST'?round(taxable*taxRate/100):0;
 const tax=round(2*half+igst);const beforeRound=round(net+tax);
 const roundOff=q.roundMode==='MANUAL'?round(number(q.roundOff)):round(Math.round(beforeRound)-beforeRound);
 return {subtotal,discount,net,taxable,cgst:half,sgst:half,igst,tax,beforeRound,roundOff,grand:round(beforeRound+roundOff)};
}
export function makeDescription(item,rows){
 const f=item.frame||{},d=item.door||{},parts=[];
 if(item.type!=='DOOR/SHUTTER'){
  const arch=['front','rear'].map(p=>{const a=byId(rows,f[p+'ArchId']);return a?p.toUpperCase()+' ARCHITRAVE '+a.section_height+' × '+a.section_thickness+' '+a.section_height_unit:''}).filter(Boolean);
  parts.push('FRAME:\n'+[f.wood,'SECTION '+f.sh+' '+f.shUnit+' × '+f.st+' '+f.stUnit,f.config,f.polish,f.polish==='WITH POLISH'?f.finish:'',...arch,...[['primer','PRIMER'],['transportation','TRANSPORTATION'],['packing','PACKING'],['foam','FOAM'],['anchor','ANCHOR FASTENERS'],['other','OTHER CHARGES']].filter(([k])=>f[k]).map(([,v])=>v)].filter(Boolean).join(', '));
 }
 if(item.type!=='FRAME'){
  const core=byId(rows,d.coreId),ven=byId(rows,d.veneerId),lam=byId(rows,d.laminateId);
  parts.push('DOOR / SHUTTER:\n'+[core?core.door_thickness+' '+core.door_thickness_unit+' '+core.core_type:'',d.doubleCore?'DOUBLE CORE':'',d.face,ven?.finish_name_code,lam?lam.company_name+' '+lam.laminate_thickness+' '+lam.laminate_thickness_unit:'',d.leafType,...(d.charges||[]).map(c=>{const r=byId(rows,c.id);return r?[r.category,r.option].filter(Boolean).join(' '):''}),d.grooves?'GROOVES':'',d.vision?'VISION PANEL '+d.infill:''].filter(Boolean).join(', '));
 }
 return parts.join('\n\n');
}
