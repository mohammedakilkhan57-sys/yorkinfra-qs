// @ts-nocheck

// Deterministic takeoff/BOQ engine. NEVER use an LLM for totals.
export const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
export const ftToM=ft=>ft*0.3048; export const sqftToSqm=v=>v*0.09290304;
export function polygonArea(pts){let a=0;for(let i=0;i<pts.length;i++){const[x1,y1]=pts[i],[x2,y2]=pts[(i+1)%pts.length];a+=x1*y2-x2*y1}return Math.abs(a/2)}
export function perimeter(pts,closed=true){let l=0;const n=closed?pts.length:pts.length-1;for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%pts.length];l+=Math.hypot(b[0]-a[0],b[1]-a[1])}return l}
export function areaWithDeductions(gross,deductions=[]){return Math.max(0,gross-deductions.reduce((s,d)=>s+d,0))}
export function linearLength(pts,slopeFactor=1){return perimeter(pts,false)*slopeFactor}
export function volume(area,depth,deductions=[]){return round2(areaWithDeductions(area,deductions)*depth)}
export function countItems(marks,deductions=0){return Math.max(0,marks.length-deductions)}
// Calibration: known real length for a measured pixel/drawing distance -> units per drawing unit. Lock X/Y aspect.
export function calibrate(measured,knownReal){if(!measured)throw new Error('calibration measured length must be > 0');return knownReal/measured}
export function scaledLength(pts,scale,slopeFactor=1){return linearLength(pts,slopeFactor)*scale}
export function scaledArea(pts,scale,deductions=[]){return areaWithDeductions(polygonArea(pts)*scale*scale,deductions)}
export function boqLine({quantity,wastePct=0,rate}){const q=quantity*(1+wastePct/100);return{quantity:round2(q),amount:round2(q*rate)}}
export function rateBuildUp({material=0,labour=0,plant=0,subcontract=0,overheadPct=0,profitPct=0}={}){const base=material+labour+plant+subcontract;return round2(base*(1+overheadPct/100)*(1+profitPct/100))}
// Dimension groups accumulate measurements live into BOQ quantities (CostX-style).
export function dimensionGroupTotal(group){return round2((group.measurements||[]).reduce((s,m)=>s+(m.sign??1)*m.quantity,0))}
export function autoBoq(groups,rateLibrary){return groups.map(g=>{const r=rateLibrary[g.rateCode]||{};const rate=r.rate??rateBuildUp(r);const line=boqLine({quantity:dimensionGroupTotal(g),wastePct:g.wastePct||0,rate});return{code:g.code,desc:g.desc||r.desc||g.code,unit:g.unit||r.unit||'nr',quantity:line.quantity,rate,amount:line.amount,ef:r.ef||0,sourceType:g.sourceType||'2D',drawingId:g.drawingId||null,rev:g.rev||null,confidence:g.confidence??1,verifiedBy:g.verifiedBy||null}})}
export function totals(lines,gstPct=18){const subtotal=round2(lines.reduce((s,l)=>s+l.amount,0));const gst=round2(subtotal*gstPct/100);return{subtotal,gst,total:round2(subtotal+gst)}}
export function summary(lines,{prelimsPct=0,contingencyPct=0,discountPct=0,gstPct=18}={}){const t=totals(lines,0);const prelims=round2(t.subtotal*prelimsPct/100);const contingency=round2((t.subtotal+prelims)*contingencyPct/100);const discount=round2((t.subtotal+prelims+contingency)*discountPct/100);const taxable=round2(t.subtotal+prelims+contingency-discount);const gst=round2(taxable*gstPct/100);return{subtotal:t.subtotal,prelims,contingency,discount,taxable,gst,total:round2(taxable+gst)}}
export function revisionDiff(a,b){const m=new Map(a.map(x=>[x.code,x]));return b.map(x=>{const o=m.get(x.code);const dq=round2(x.quantity-(o?.quantity||0));return{code:x.code,status:!o?'added':dq===0?'unchanged':'modified',deltaQty:dq,deltaCost:round2(dq*x.rate),variancePct:o&&o.quantity?round2(dq/o.quantity*100):100}}).concat(a.filter(x=>!b.find(y=>y.code===x.code)).map(x=>({code:x.code,status:'deleted',deltaQty:-x.quantity,deltaCost:round2(-x.quantity*x.rate),variancePct:-100})))}
// Drawing overlay comparison: compare measurement sets by id.
export function overlayCompare(revA,revB){return revisionDiff(revA.map(m=>({code:m.id,quantity:m.quantity,rate:m.rate||0})),revB.map(m=>({code:m.id,quantity:m.quantity,rate:m.rate||0})))}
export function carbon(lines){return round2(lines.reduce((s,l)=>s+l.quantity*(l.ef||0),0))}
