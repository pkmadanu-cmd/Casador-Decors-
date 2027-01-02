/* Code 128-B: standard module-width patterns, checksum and stop. */
const PAT=['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
export function encode128(s){
 if(!s||s.length>90||/[^\x20-\x7e]/.test(s))throw Error('Invalid Code 128 identifier.');
 const vals=[104,...Array.from(s,c=>c.charCodeAt(0)-32)];
 let sum=104;vals.slice(1).forEach((v,i)=>sum+=v*(i+1));vals.push(sum%103,106);
 return vals.map(v=>PAT[v]).join('');
}
export function barcodeSVG(s){
 const runs=encode128(s),w=[...runs].reduce((a,b)=>a+Number(b),0)+24;
 let x=12,rect='';[...runs].forEach((v,i)=>{if(i%2===0)rect+='<rect x="'+x+'" y="0" width="'+v+'" height="44"/>';x+=Number(v)});
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' 44" preserveAspectRatio="none" role="img" aria-label="Code 128 barcode"><rect width="'+w+'" height="44" fill="white"/><g fill="black">'+rect+'</g></svg>';
}
function match(a,start,count,limit){
 const r=a.slice(start,start+count);if(r.length<count)return -1;
 const total=r.reduce((s,n)=>s+n,0),module=total/(count===7?13:11);
 if(module<.8)return -1;
 let best=.25,id=-1;
 for(let k=0;k<PAT.length;k++){if(PAT[k].length!==count||k>limit)continue;
 const err=r.reduce((s,v,j)=>s+Math.abs(v/module-Number(PAT[k][j])),0)/count;
 if(err<best){best=err;id=k}}
 return id;
}
export function decodeRuns(runs){
 // Scan candidate black starts, with checksum verification. Supports our Code 128-B labels.
 for(let st=0;st+19<runs.length;st+=2){
 if(match(runs,st,6,104)!==104)continue;
 let vals=[],i=st+6;
 while(i+7<=runs.length&&vals.length<=100){
 if(match(runs,i,7,106)===106){
 if(vals.length<2)break;
 const check=vals.pop();let sum=104;vals.forEach((v,j)=>sum+=v*(j+1));
 if(sum%103===check&&vals.every(v=>v<95))return String.fromCharCode(...vals.map(v=>v+32));break;
 }
 const v=match(runs,i,6,102);if(v<0)break;vals.push(v);i+=6;
 }}
 return null;
}
export function decodeLine(values){
 if(values.length<40)return null;
 let lo=255,hi=0;for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v)}if(hi-lo<65)return null;
 const th=(hi+lo)/2;
 for(const line of [values,Array.from(values).reverse()]){
 const runs=[];let inBar=false,len=0,started=false;
 for(const v of line){const bar=v<th;if(!started){if(!bar)continue;started=true;inBar=true;len=1;continue}if(bar===inBar)len++;else{runs.push(len);len=1;inBar=bar}}
 if(started)runs.push(len);
 const decoded=decodeRuns(runs);if(decoded)return decoded;
 }
 return null;
}
export function decodeImage(image){
 const {width:w,height:h,data}=image;
 // Sample several horizontal and vertical scanlines; keep labels flat and level.
 for(const frac of [.5,.4,.6,.3,.7,.2,.8]){
  for(const vertical of [false,true]){
   const length=vertical?h:w,pos=Math.min((vertical?w:h)-1,Math.floor((vertical?w:h)*frac)),line=[];
   for(let i=0;i<length;i++){const j=4*(vertical?i*w+pos:pos*w+i);line.push((data[j]*.299+data[j+1]*.587+data[j+2]*.114))}
   const value=decodeLine(line);if(value?.startsWith('WO-'))return value;
  }
 }return null;
}
