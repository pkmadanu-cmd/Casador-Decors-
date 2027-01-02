// Local-only XLSX/CSV Master_Data reader. Does not access customer or quote sheets.
// Browser XLSX decompression uses the standard DecompressionStream API.
const array=v=>v===undefined||v===null?[]:Array.isArray(v)?v:[v];
const norm=s=>String(s??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
const attr=(node,k)=>node?._attributes?.[k];
const text=node=>node===null||node===undefined?'':typeof node==='string'||typeof node==='number'?String(node):Array.isArray(node)?node.map(text).join(''):String(node._text??node._cdata??'');
const rich=node=>text(node?.t)+array(node?.r).map(r=>text(r.t)).join('');
const numeric=new Set(['sequence','section_height','section_thickness','standard_frame_height','standard_width','door_thickness','laminate_thickness','glass_thickness','purchase_rate','margin','work','margin_amount','work_amount','final_rate','rate_multiplier','polish_purchase_rate','polish_margin','polish_work','polish_margin_amount','polish_work_amount','polish_final_rate','arch_wastage','arch_seasoning_rate_cft','arch_chemical_treatment_rate_cft','arch_making_rate_rft','laminate_pressing_cost_side','laminate_pressing_one_side_leaf','laminate_pressing_both_sides_leaf']);
export const knownTypes=['DROPDOWN','FACE SPECIFICATION','ARCHITRAVE RATE','FIXING RATE','DOOR CHARGE','DOOR CORE RATE','DOOR EXTRA SPEC','FRAME CHARGE','FRAME RATE','FRAME WIDTH','LAMINATE','VENEER'];
const identityFields=['master_type','category','option','wood_material','position','section_height','section_height_unit','section_thickness','section_thickness_unit','standard_frame_height','frame_height_unit','standard_width','standard_width_unit','door_thickness','door_thickness_unit','core_type','face_specification','side_1_type','side_2_type','veneer_type','finish_name_code','laminate_thickness','laminate_thickness_unit','company_name','laminate_code','paint_type','extra_spec_name','glass_thickness','glass_thickness_unit'];
const MAX_FILE=25*1024*1024, MAX_XML=32*1024*1024;
function zipReader(buffer){
 const bytes=new Uint8Array(buffer),dv=new DataView(buffer);
 const u16=p=>dv.getUint16(p,true),u32=p=>dv.getUint32(p,true);
 let end=-1;
 for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--){if(u32(p)===0x06054b50&&p+22+u16(p+20)===bytes.length){end=p;break}}
 if(end<0)throw Error('Not a valid .xlsx file. Please select an Excel workbook (.xlsx).');
 if(u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('Multi-part ZIP files are not supported.');
 const count=u16(end+10),start=u32(end+16),size=u32(end+12);
 if(count===65535||start===0xffffffff||count>10000||start+size>end)throw Error('Unsupported or damaged XLSX archive.');
 const entries=new Map();let p=start;
 for(let i=0;i<count;i++){
  if(p+46>bytes.length||u32(p)!==0x02014b50)throw Error('Damaged Excel ZIP directory.');
  const flags=u16(p+8),method=u16(p+10),packed=u32(p+20),unpacked=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42);
  if(p+46+nl+xl+cl>bytes.length)throw Error('Damaged Excel ZIP directory entry.');
  const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nl));
  entries.set(name,{flags,method,packed,unpacked,offset});p+=46+nl+xl+cl;
 }
 return {has:name=>entries.has(name),async read(name){
  const e=entries.get(name);
  if(!e)throw Error('Excel is missing '+name+'.');
  if(e.unpacked>MAX_XML||e.packed>MAX_FILE||e.flags&1)throw Error('Encrypted or oversized Excel XML is not supported.');
  if(e.offset+30>bytes.length||u32(e.offset)!==0x04034b50)throw Error('Damaged Excel file.');
  const begin=e.offset+30+u16(e.offset+26)+u16(e.offset+28);
  if(begin+e.packed>bytes.length)throw Error('Damaged Excel file data.');
  let data=bytes.subarray(begin,begin+e.packed);
  if(e.method===8){
   if(typeof DecompressionStream!=='function')throw Error('This browser cannot read XLSX locally. Please use recent Chrome/Edge/Firefox or upload CSV.');
   let stream;try{stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))}catch{throw Error('This browser cannot decompress XLSX. Please upload CSV or use a current browser.')}
   const r=stream.getReader(),parts=[];let total=0;
   for(;;){const {value,done}=await r.read();if(done)break;total+=value.length;if(total>MAX_XML||total>e.unpacked){await r.cancel();throw Error('Excel XML exceeds its declared size.')}parts.push(value)}
   data=new Uint8Array(total);let n=0;for(const part of parts){data.set(part,n);n+=part.length}
  }else if(e.method!==0)throw Error('Unsupported Excel ZIP compression.');
  if(data.length!==e.unpacked)throw Error('Excel XML length does not match the archive.');
  return new TextDecoder('utf-8').decode(data);
 }};
}
const colIndex=ref=>{let n=0;for(const c of String(ref).match(/^[A-Z]+/i)?.[0].toUpperCase()||'')n=n*26+c.charCodeAt(0)-64;return n-1};
function targetPath(target){
 const base=target.startsWith('/')?[]:['xl'];
 for(const x of target.replace(/^\//,'').split('/')){if(!x||x==='.')continue;if(x==='..')base.pop();else base.push(x)}
 return base.join('/');
}
function parseXml(s,parse){if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('Unsupported XML declarations in workbook.');return parse(s,{compact:true,ignoreComment:true,nativeType:false});}
export async function readXlsx(buffer,parse=globalThis.xml2js){
 if(typeof parse!=='function')throw Error('Excel parser could not load. Please reopen the application.');
 const zip=zipReader(buffer);
 const wb=parseXml(await zip.read('xl/workbook.xml'),parse),rel=parseXml(await zip.read('xl/_rels/workbook.xml.rels'),parse);
 const sheets=array(wb.workbook?.sheets?.sheet);
 let sheet=sheets.find(s=>norm(attr(s,'name'))==='master_data');
 if(!sheet&&sheets.length===1)sheet=sheets[0];
 if(!sheet)throw Error('No Master_Data worksheet found. Use the Quote Maker workbook, or a workbook containing only the Master_Data sheet.');
 const relationships=array(rel.Relationships?.Relationship),rid=attr(sheet,'r:id'),link=relationships.find(r=>attr(r,'Id')===rid);
 if(!link||attr(link,'TargetMode')==='External')throw Error('Cannot locate the Master_Data worksheet.');
 const sharedRel=relationships.find(r=>String(attr(r,'Type')).endsWith('/sharedStrings')),sharedPath=sharedRel?targetPath(attr(sharedRel,'Target')):'xl/sharedStrings.xml';
 let strings=[];
 if(zip.has(sharedPath)){const xml=parseXml(await zip.read(sharedPath),parse);strings=array(xml.sst?.si).map(rich)}
 const sheetPath=targetPath(attr(link,'Target')),data=parseXml(await zip.read(sheetPath),parse),rows=array(data.worksheet?.sheetData?.row);
 if(!rows.length)throw Error('The Master_Data worksheet is empty.');
 const matrix=[];
 for(const r of rows){
  const cells=[],formulaMissing=[];
  for(const c of array(r.c)){
   const index=colIndex(attr(c,'r'));if(index<0||index>200)continue;
   const type=attr(c,'t')||'n',v=text(c.v);
   if(c.f!==undefined&&v.trim()===''&&c.is===undefined){formulaMissing.push(index);continue}
   if(type==='e'){if(v)cells[index]={error:v};continue}
   if(type==='s'){if(v!==''&&strings[Number(v)]!==undefined)cells[index]=strings[Number(v)];else if(v!=='')throw Error('Invalid shared string in '+attr(c,'r'));}
   else if(type==='inlineStr')cells[index]=rich(c.is);
   else if(type==='str')cells[index]=v;
   else if(type==='b')cells[index]=v==='1';
   else if(v!=='')cells[index]=Number.isFinite(Number(v))?Number(v):v;
  }
  matrix.push({cells,row:Number(attr(r,'r'))||matrix.length+1,formulaMissing});
 }
 return {matrix,sheet:attr(sheet,'name'),format:'XLSX'};
}
function csvMatrix(s){
 s=s.replace(/^\uFEFF/,'');const first=s.split(/\r?\n/)[0]||'';
 const counts=[',',';','\t'].map(d=>[d,first.split(d).length]);counts.sort((a,b)=>b[1]-a[1]);const delim=counts[0][0];
 const result=[],line=[];let field='',quoted=false,i=0;
 function finish(){line.push(field);field=''}function row(){finish();result.push({cells:[...line],row:result.length+1,formulaMissing:[]});line.length=0}
 while(i<s.length){const c=s[i++];if(quoted){if(c==='"'){if(s[i]==='"'){field+='"';i++}else quoted=false}else field+=c;continue}
  if(c==='"'&&field===''){quoted=true;continue}if(c===delim){finish();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&s[i]==='\n')i++;row();continue}field+=c
 }
 if(quoted)throw Error('CSV contains an unclosed quoted field.');if(field!==''||line.length)row();
 return {matrix:result,sheet:'CSV Master Data',format:'CSV'};
}
function convertNumeric(raw,key,row){
 if(typeof raw==='number'&&Number.isFinite(raw)&&raw>=0)return raw;
 const t=String(raw??'').trim();
 if(!t)return undefined;
 if(!/^(?:₹\s*)?(?:\d+(?:,\d+)*\.?\d*|\.\d+)(?:\s*%)?$/.test(t))throw Error('Row '+row+': invalid non-negative numeric value in '+key.replaceAll('_',' ')+'.');
 const value=Number(t.replace(/[₹,%\s]/g,''));
 if(!Number.isFinite(value)||value<0)throw Error('Row '+row+': invalid numeric value in '+key+'.');
 return value;
}
export function recordsFromMatrix(result){
 const {matrix}=result;const headerAt=matrix.slice(0,20).findIndex(r=>r.cells.map(norm).includes('master_type'));
 if(headerAt<0)throw Error('Missing MASTER TYPE header. Upload the Excel Master_Data worksheet or its exported CSV.');
 const headers=matrix[headerAt].cells.map(norm),known=new Set(headers.filter(Boolean));
 if(known.size!==headers.filter(Boolean).length)throw Error('Duplicate Master Data column headers.');
 if(!headers.includes('category')&&!headers.includes('option')&&!headers.includes('section_height'))throw Error('Master Data is missing its specification columns.');
 const records=[],missingFormula=[],unsupported=new Set();
 for(const r of matrix.slice(headerAt+1)){
  const values={};
  for(let i=0;i<headers.length;i++){
   const k=headers[i],v=r.cells[i];if(!k||v===undefined||v===null||String(v).trim()==='')continue;
   if(typeof v==='object'&&v.error)throw Error('Excel error '+v.error+' in Master Data row '+r.row+', '+k.replaceAll('_',' ')+'. Recalculate the workbook.');
   if(numeric.has(k)){const n=convertNumeric(v,k,r.row);if(n!==undefined)values[k]=n;}
   else if(k==='id')values.import_id=String(v);else if(k!=='excel_row'&&k!=='import_id')values[k]=typeof v==='string'?v:v;
  }
  if(!values.master_type){if(Object.keys(values).length)throw Error('Row '+r.row+': data exists but Master Type is blank.');continue}
  for(const i of r.formulaMissing||[]){if(headers[i]&&headers[i]!=='id'&&headers[i]!=='excel_row')missingFormula.push('row '+r.row+' '+headers[i])}
  values.master_type=String(values.master_type).trim().toUpperCase();if(values.category!==undefined)values.category=String(values.category).trim().toUpperCase();
  if(values.status!==undefined){values.status=String(values.status).trim().toUpperCase();if(!['ACTIVE','INACTIVE'].includes(values.status))throw Error('Row '+r.row+': Status must be ACTIVE or INACTIVE.')}
  if(!knownTypes.includes(values.master_type))unsupported.add(values.master_type);
  for(const k of ['rate_basis','section_height_unit','section_thickness_unit','door_thickness_unit','frame_height_unit','standard_width_unit','laminate_thickness_unit','glass_thickness_unit','position','wood_material','core_type'])if(values[k]!==undefined)values[k]=String(values[k]).trim().toUpperCase();
  const requiredByType={
   'DROPDOWN':['category','option'],'FIXING RATE':['option'],'FRAME RATE':['wood_material','section_height','section_thickness','standard_frame_height'],
   'ARCHITRAVE RATE':['position','wood_material','section_height','section_thickness'],'DOOR CORE RATE':['core_type','door_thickness'],
   'FACE SPECIFICATION':['face_specification','side_1_type','side_2_type'],'FRAME CHARGE':['category'],'DOOR CHARGE':['category'],
   'DOOR EXTRA SPEC':['category'],'FRAME WIDTH':['standard_width'],'LAMINATE':['company_name','laminate_thickness'],'VENEER':['veneer_type','finish_name_code']
  };
  for(const k of requiredByType[values.master_type]||[]){if(values[k]===undefined||values[k]===null||String(values[k]).trim()==='')throw Error('Row '+r.row+': '+values.master_type+' needs '+k.replaceAll('_',' ')+'. Keep complete master rows in the upload.');}
  values.excel_row=r.row;
  records.push(values);
 }
 if(missingFormula.length)throw Error('Some formulas in Master_Data have no saved result ('+missingFormula.slice(0,4).join(', ')+'). Open the workbook in Excel, calculate, save, and upload again.');
 if(!records.length)throw Error('No usable Master Data rows found.');
 if(records.length>12000)throw Error('Master upload exceeds 12,000 records. Split a large partial update into smaller files.');
 return {records,sheet:result.sheet,format:result.format,unsupported:[...unsupported]};
}
export async function parseMasterFile(file,parse=globalThis.xml2js){
 if(!file||!file.size||file.size>MAX_FILE)throw Error('Select a non-empty .xlsx or .csv file up to 25 MB.');
 const name=String(file.name||'').toLowerCase();
 const result=name.endsWith('.csv')?csvMatrix(await file.text()):name.endsWith('.xlsx')?await readXlsx(await file.arrayBuffer(),parse):null;
 if(!result)throw Error('Select an .xlsx or .csv file. Save older .xls files as .xlsx first.');
 return {...recordsFromMatrix(result),filename:file.name};
}
const scalar=v=>String(v??'').trim().toUpperCase();
const key=r=>identityFields.map(k=>scalar(r[k])).join('\u001f');
const masterKey=r=>r.master_id?scalar(r.master_type)+'\u001f'+scalar(r.master_id):'';
const comparable=r=>JSON.stringify(Object.keys(r).filter(k=>!['id','excel_row','import_id'].includes(k)&&r[k]!==undefined&&r[k]!==null&&String(r[k]).trim()!=='').sort().map(k=>[k,typeof r[k]==='number'?String(r[k]):String(r[k]).trim()]));
const equals=(a,b)=>comparable(a)===comparable(b);
const rowRate=r=>r?.final_rate??r?.purchase_rate??null;
export function planImport(existing,incoming,mode='MERGE',createId=()=>globalThis.crypto.randomUUID()){
 const used=new Set(),existingById=new Map(existing.map(r=>[r.id,r])),out=[],changes=[],ambiguous=[];
 const bucket=(a,fn)=>{const m=new Map();for(const r of a){const k=fn(r);if(!k)continue;if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m};
 const oldIds=bucket(existing,masterKey),newIds=bucket(incoming,masterKey),oldKeys=bucket(existing,key);
 const matched=new Map();
 // Stable exported IDs and unique workbook master IDs take precedence.
 for(const r of incoming){
  let match=r.import_id?existingById.get(r.import_id):null;
  if(match&&(scalar(match.master_type)!==scalar(r.master_type)||used.has(match.id)))match=null;
  const mk=masterKey(r);
  if(!match&&mk&&oldIds.get(mk)?.length===1&&newIds.get(mk)?.length===1){const c=oldIds.get(mk)[0];if(!used.has(c.id))match=c}
  if(match){matched.set(r,match);used.add(match.id)}
 }
 // Preserve identical rows in duplicate-key groups before matching changed rows.
 for(const r of incoming){if(matched.has(r))continue;const candidates=(oldKeys.get(key(r))||[]).filter(x=>!used.has(x.id));const same=candidates.find(x=>equals(x,r));if(same){matched.set(r,same);used.add(same.id)}}
 for(const r of incoming){
  let previous=matched.get(r);
  if(!previous){const candidates=(oldKeys.get(key(r))||[]).filter(x=>!used.has(x.id));
   // Match a duplicate group by its original row only when possible; otherwise
   // expose ambiguity and choose a stable first match for the reviewed preview.
   if(candidates.length>1)ambiguous.push({type:r.master_type,option:r.option||r.master_id||r.excel_row});
   previous=candidates.find(x=>x.excel_row===r.excel_row)||candidates[0];
   if(previous)used.add(previous.id);
  }
  const nr={...r,id:previous?.id||'IMPORT-'+createId()};delete nr.import_id;
  if(previous&&equals(previous,nr)){out.push(previous);changes.push({kind:'UNCHANGED',row:previous,previous});}
  else {out.push(nr);changes.push({kind:previous?'UPDATE':'ADD',row:nr,previous,oldRate:rowRate(previous),newRate:rowRate(nr)});}
 }
 const missing=existing.filter(r=>!used.has(r.id));
 if(mode==='MERGE')out.push(...missing);
 else for(const r of missing)changes.push({kind:'REMOVE',row:r,previous:r,oldRate:rowRate(r),newRate:null});
 const required=['DROPDOWN','FIXING RATE','FRAME RATE','DOOR CORE RATE','FRAME CHARGE','DOOR CHARGE','FACE SPECIFICATION','ARCHITRAVE RATE','VENEER','LAMINATE'];
 const incomplete=required.filter(t=>!incoming.some(r=>r.master_type===t&&r.status!=='INACTIVE'));
 return {rows:out,changes,ambiguous,incomplete,missing:missing.length,mode,counts:{add:changes.filter(c=>c.kind==='ADD').length,update:changes.filter(c=>c.kind==='UPDATE').length,remove:changes.filter(c=>c.kind==='REMOVE').length,unchanged:changes.filter(c=>c.kind==='UNCHANGED').length}};
}
