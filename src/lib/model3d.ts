// @ts-nocheck
// 2D -> editable 3D model generation + Revit-style transforms. Deterministic.
// Honest: image/PDF plans are NOT auto-read accurately; generation uses traced/
// seeded geometry or DXF entities and every element is verify-first.
export const snap=(v,step=0.05)=>step>0?Math.round(v/step)*step:v;
const r2=n=>Math.round(n*100)/100;
let seq=0; const nid=p=>p+'-'+(++seq)+'-'+Date.now().toString(36);
export function elementQuantity(e){
  if(e.type==='door'||e.type==='window')return{qty:1,unit:'nr'};
  if(e.type==='floor')return{qty:r2(e.w*e.d),unit:'m²'};
  return{qty:r2(e.w*e.h*e.d),unit:'m³'}; // wall/slab/column/beam volume
}
export const DG_FOR={wall:'dg1',slab:'dg2',floor:'dg3',door:'dg4',window:'dg5',column:'dg2',beam:'dg2'};
export function seededPlanModel(){
  const W=(name,x,z,w,d,rot=0)=>({id:nid('wall'),type:'wall',name,x,z,y:0,w,d,h:3,rot,material:'Brick 230',level:'Ground',source:'seeded-plan',verified:false});
  return[
   W('External Wall North',6,0,12,0.23),W('External Wall South',6,8.5,12,0.23),
   W('External Wall West',0,4.25,8.5,0.23,90),W('External Wall East',12,4.25,8.5,0.23,90),
   W('Internal Wall Living/Bed',6.6,4.25,8.5,0.11,90),W('Internal Wall Kitchen',3.3,6.1,6.6,0.11),
   W('Internal Wall Bedrooms',9.3,4.25,5.4,0.11),
   {id:nid('slab'),type:'slab',name:'Ground Slab 150',x:6,z:4.25,y:-0.15,w:12,d:8.5,h:0.15,rot:0,material:'RCC M25',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('floor'),type:'floor',name:'Floor Finish',x:6,z:4.25,y:0,w:11.5,d:8,h:0.02,rot:0,material:'Tiles 600×600',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('door'),type:'door',name:'Door D1 900×2100',x:2,z:8.5,y:0,w:0.9,d:0.1,h:2.1,rot:0,material:'Timber',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('door'),type:'door',name:'Door D1 900×2100',x:6.6,z:2,y:0,w:0.9,d:0.1,h:2.1,rot:90,material:'Timber',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('window'),type:'window',name:'Window W1 1500×1200',x:4,z:0,y:1,w:1.5,d:0.1,h:1.2,rot:0,material:'Aluminium',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('window'),type:'window',name:'Window W1 1500×1200',x:9,z:8.5,y:1,w:1.5,d:0.1,h:1.2,rot:0,material:'Aluminium',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('column'),type:'column',name:'Column C1 300×450',x:0,z:0,y:0,w:0.3,d:0.45,h:3,rot:0,material:'RCC M25',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('column'),type:'column',name:'Column C2 300×450',x:12,z:0,y:0,w:0.3,d:0.45,h:3,rot:0,material:'RCC M25',level:'Ground',source:'seeded-plan',verified:false},
   {id:nid('beam'),type:'beam',name:'Beam B1 230×450',x:6,z:0,y:2.55,w:12,d:0.23,h:0.45,rot:0,material:'RCC M25',level:'Ground',source:'seeded-plan',verified:false},
  ];
}
// Traced 2D (canvas units, scale m/unit, origin offset) -> 3D elements.
export function modelFromTraced(polys:any[]=[],marks:any[]=[],scale=0.025){
  const els=[];
  polys.forEach((p,i)=>{const xs=p.pts.map(q=>q[0]*scale),zs=p.pts.map(q=>q[1]*scale);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    if(maxX-minX<0.2||maxZ-minZ<0.2)return;
    els.push({id:nid('floor'),type:'floor',name:'Traced Room/Floor '+(i+1),x:r2((minX+maxX)/2),z:r2((minZ+maxZ)/2),y:0,
      w:r2(maxX-minX),d:r2(maxZ-minZ),h:0.02,rot:0,material:'Tiles 600×600',level:'Ground',source:'traced-2d',verified:false});
    // perimeter walls around traced rectangle (verify-first)
    const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,W=maxX-minX,D=maxZ-minZ;
    [[cx,minZ,W,0],[cx,maxZ,W,0],[minX,cz,D,90],[maxX,cz,D,90]].forEach(([x,z,len,rot],j)=>
      els.push({id:nid('wall'),type:'wall',name:'Traced Wall '+(i+1)+'.'+(j+1),x:r2(x),z:r2(z),y:0,w:r2(len),d:0.23,h:3,rot,material:'Brick 230',level:'Ground',source:'traced-2d',verified:false}));
  });
  marks.forEach((m,i)=>{const isDoor=/D|dg4/i.test(m.label||m.dg||'');
    els.push({id:nid(isDoor?'door':'window'),type:isDoor?'door':'window',name:(isDoor?'Door D1 900×2100':'Window W1 1500×1200')+' #'+(i+1),
      x:r2(m.x*scale),z:r2(m.y*scale),y:isDoor?0:1,w:isDoor?0.9:1.5,d:0.1,h:isDoor?2.1:1.2,rot:0,
      material:isDoor?'Timber':'Aluminium',level:'Ground',source:'traced-2d',verified:false})});
  return els;
}
// DXF entities (drawing units assumed metres if extent plausible) -> walls from long lines.
export function modelFromDxf(ents:any[]=[]){
  const els=[];let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  ents.forEach(e=>(e.points||[]).forEach(p=>{minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1])}));
  if(!isFinite(minX))return els;
  const ext=Math.max(maxX-minX,maxY-minY)||1, k=ext>200?0.001:ext>60?0.025:1; // mm / canvas-ish / m heuristic, verify
  ents.forEach(e=>{const pts=e.points||[];for(let i=0;i<pts.length-1;i++){
    const[a,b]=[pts[i],pts[i+1]];const len=Math.hypot(b[0]-a[0],b[1]-a[1])*k;if(len<0.8)continue;
    const rot=Math.round(Math.atan2(-(b[1]-a[1]),b[0]-a[0])*180/Math.PI);
    els.push({id:nid('wall'),type:'wall',name:'DXF Wall '+(els.length+1),x:r2(((a[0]+b[0])/2-minX)*k),z:r2((maxY-(a[1]+b[1])/2)*k),
      y:0,w:r2(len),d:0.23,h:3,rot,material:'Brick 230',level:'Ground',source:'dxf',verified:false});
    if(els.length>=120)break;}});
  if(els.length)els.push({id:nid('slab'),type:'slab',name:'Slab from DXF extent',x:r2((maxX-minX)*k/2),z:r2((maxY-minY)*k/2),y:-0.15,
    w:r2((maxX-minX)*k),d:r2((maxY-minY)*k),h:0.15,rot:0,material:'RCC M25',level:'Ground',source:'dxf',verified:false});
  return els;
}
export const moveEl=(e,dx,dz,dy=0,step=0.05)=>({...e,x:r2(snap(e.x+dx,step)),z:r2(snap(e.z+dz,step)),y:r2(snap((e.y||0)+dy,step))});
export const rotateEl=(e,deg)=>({...e,rot:((e.rot||0)+deg)%360});
export const resizeEl=(e,patch)=>({...e,...Object.fromEntries(Object.entries(patch).map(([k,v])=>[k,Math.max(0.02,r2(+v||0.02))]))});
export const mirrorEl=(e,axis='x')=>axis==='x'?{...e,rot:-(e.rot||0)}:{...e,rot:180-(e.rot||0)};
export const duplicateEl=(e,off=0.5)=>({...e,id:nid(e.type),name:e.name+' copy',x:r2(e.x+off),z:r2(e.z+off),verified:false});
export function alignEls(els,ids,mode){const sel=els.filter(e=>ids.includes(e.id));if(!sel.length)return els;
  const tx=mode==='left'?Math.min(...sel.map(e=>e.x-e.w/2)):mode==='right'?Math.max(...sel.map(e=>e.x+e.w/2)):null;
  const tz=mode==='top'?Math.min(...sel.map(e=>e.z-e.d/2)):mode==='bottom'?Math.max(...sel.map(e=>e.z+e.d/2)):null;
  const cx=sel.reduce((s,e)=>s+e.x,0)/sel.length,cz=sel.reduce((s,e)=>s+e.z,0)/sel.length;
  return els.map(e=>{if(!ids.includes(e.id))return e;
    if(mode==='left')return{...e,x:r2(tx+e.w/2)};if(mode==='right')return{...e,x:r2(tx-e.w/2)};
    if(mode==='top')return{...e,z:r2(tz+e.d/2)};if(mode==='bottom')return{...e,z:r2(tz-e.d/2)};
    if(mode==='centerX')return{...e,x:r2(cx)};if(mode==='centerZ')return{...e,z:r2(cz)};return e})}
export function modelQuantities(els){const by={};els.forEach(e=>{const dg=DG_FOR[e.type];if(!dg)return;const q=elementQuantity(e);
  by[dg]=by[dg]||{qty:0,unit:q.unit,count:0};by[dg].qty=r2(by[dg].qty+q.qty);by[dg].count++});return by}
