export const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
export const ftToM=ft=>ft*0.3048; export const sqftToSqm=v=>v*0.09290304; export const cumFromSqftIn=v=>v*0.09290304*0.0254;
export function polygonArea(pts:number[][]){let a=0;for(let i=0;i<pts:number[][].length;i++){const[x1,y1]=pts:number[][][i],[x2,y2]=pts:number[][][(i+1)%pts:number[][].length];a+=x1*y2-x2*y1}return Math.abs(a/2)}
export function areaWithDeductions(gross,deductions=[]){return Math.max(0,gross-deductions.reduce((s,d)=>s+d,0))}
export function linearLength(pts:number[][],slopeFactor=1){let l=0;for(let i=1;i<pts:number[][].length;i++)l+=Math.hypot(pts:number[][][i][0]-pts:number[][][i-1][0],pts:number[][][i][1]-pts:number[][][i-1][1]);return l*slopeFactor}
export function boqLine({quantity:number,wastePct?:number,rate:number}){const q=quantity*(1+wastePct/100);return{quantity:round2(q),amount:round2(q*rate)}}
export function rateBuildUp({material=0,labour=0,plant=0,subcontract=0,overheadPct=0,profitPct=0}){const base=material+labour+plant+subcontract;return round2(base*(1+overheadPct/100)*(1+profitPct/100))}
export function totals(lines,gstPct=18){const subtotal=round2(lines.reduce((s,l)=>s+l.amount,0));const gst=round2(subtotal*gstPct/100);return{subtotal,gst,total:round2(subtotal+gst)}}
export function revisionDiff(a,b){const m=new Map(a.map(x=>[x.code,x]));return b.map(x=>{const o=m.get(x.code);const dq=round2(x.quantity-(o?.quantity||0));return{code:x.code,status:!o?'added':dq===0?'unchanged':'modified',deltaQty:dq,deltaCost:round2(dq*x.rate),variancePct:o?round2(dq/o.quantity*100):100}}).concat(a.filter(x=>!b.find(y=>y.code===x.code)).map(x=>({code:x.code,status:'deleted',deltaQty:-x.quantity,deltaCost:round2(-x.quantity*x.rate),variancePct:-100})))}
export function carbon(lines){return round2(lines.reduce((s,l)=>s+l.quantity*(l.ef||0),0))}
