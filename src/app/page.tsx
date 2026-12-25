'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {parseDxf} from '../lib/importers/dxf';
import {parseIfc} from '../lib/ifc';
import {seededPlanModel,modelFromTraced,modelFromDxf,moveEl,rotateEl,resizeEl,duplicateEl,mirrorEl,alignEls,elementQuantity,modelQuantities} from '../lib/model3d';
const IfcViewer=dynamic(()=>import('../components/IfcViewer'),{ssr:false});
type Tool='select'|'pan'|'calibrate'|'linear'|'area'|'perimeter'|'count'|'volume'|'void';
type Meas={id:string;label:string;qty:number;sign:number;drawing:string;rev:string;source?:string};
type DG={id:string;code:string;name:string;color:string;unit:string;rate:number;waste:number;ef:number;depth:number;visible:boolean;meas:Meas[]};
const COLORS=['#e11d48','#2563eb','#16a34a','#f59e0b','#9333ea','#0891b2','#db2777','#65a30d'];
const seedDG:DG[]=[
{id:'dg1',code:'DG01',name:'Brickwork 230mm external walls',color:COLORS[0],unit:'m³',rate:6800,waste:5,ef:180,depth:.23,visible:true,meas:[{id:'m1',label:'North wall 12.0×3.0×0.23',qty:8.28,sign:1,drawing:'A-101',rev:'B'},{id:'m2',label:'South wall',qty:8.28,sign:1,drawing:'A-101',rev:'B'},{id:'m3',label:'East+West walls',qty:11.04,sign:1,drawing:'A-101',rev:'B'},{id:'m4',label:'Less openings',qty:3.1,sign:-1,drawing:'A-101',rev:'B'}]},
{id:'dg2',code:'DG02',name:'RCC M25 slab 150mm',color:COLORS[1],unit:'m³',rate:9200,waste:3,ef:320,depth:.15,visible:true,meas:[{id:'m5',label:'Slab 96m² × 0.15',qty:14.4,sign:1,drawing:'S-201',rev:'B'},{id:'m6',label:'Less stair void',qty:1.2,sign:-1,drawing:'S-201',rev:'B'}]},
{id:'dg3',code:'DG03',name:'Floor tiling 600×600',color:COLORS[2],unit:'m²',rate:1450,waste:10,ef:28,depth:0,visible:true,meas:[{id:'m7',label:'Living+bedrooms',qty:78.5,sign:1,drawing:'A-101',rev:'B'},{id:'m8',label:'Kitchen',qty:12.4,sign:1,drawing:'A-101',rev:'B'}]},
{id:'dg4',code:'DG04',name:'Doors D1 900×2100',color:COLORS[3],unit:'nr',rate:18500,waste:0,ef:45,depth:0,visible:true,meas:[{id:'m9',label:'Count D1',qty:6,sign:1,drawing:'A-102',rev:'B'}]},
{id:'dg5',code:'DG05',name:'Windows W1 aluminium',color:COLORS[4],unit:'nr',rate:14200,waste:0,ef:60,depth:0,visible:true,meas:[{id:'m10',label:'Count W1',qty:8,sign:1,drawing:'A-102',rev:'B'}]},
{id:'dg6',code:'DG06',name:'Internal plaster 12mm',color:COLORS[5],unit:'m²',rate:320,waste:5,ef:6,depth:0,visible:true,meas:[{id:'m11',label:'Plaster both sides',qty:214,sign:1,drawing:'A-101',rev:'B'},{id:'m12',label:'Less openings',qty:18,sign:-1,drawing:'A-101',rev:'B'}]}];
const seedIfc=[
{globalId:'2f$WallN01',type:'IfcWall',name:'External Wall North',storey:'Ground',material:'Brick 230',quantity:8.28,unit:'m³',x:4,z:-0.1,w:10,h:3,d:.23},
{globalId:'2f$WallS01',type:'IfcWall',name:'External Wall South',storey:'Ground',material:'Brick 230',quantity:8.28,unit:'m³',x:4,z:7.1,w:10,h:3,d:.23},
{globalId:'2f$Slab001',type:'IfcSlab',name:'Ground Slab 150',storey:'Ground',material:'RCC M25',quantity:13.2,unit:'m³',x:4,z:3.5,w:10,h:.2,d:7.4},
{globalId:'2f$Col0001',type:'IfcColumn',name:'Column C1 300×450',storey:'Ground',material:'RCC M25',quantity:0.41,unit:'m³',x:0,z:0,w:.3,h:3,d:.45},
{globalId:'2f$Col0002',type:'IfcColumn',name:'Column C2 300×450',storey:'Ground',material:'RCC M25',quantity:0.41,unit:'m³',x:8,z:0,w:.3,h:3,d:.45},
{globalId:'2f$Beam001',type:'IfcBeam',name:'Beam B1 230×450',storey:'Ground',material:'RCC M25',quantity:1.04,unit:'m³',x:4,z:0,w:8,h:.45,d:.23,y:2.55},
{globalId:'2f$Door001',type:'IfcDoor',name:'Door D1 900×2100',storey:'Ground',material:'Timber',quantity:1,unit:'nr',x:2,z:7,w:.9,h:2.1,d:.1},
{globalId:'2f$Win0001',type:'IfcWindow',name:'Window W1 1500×1200',storey:'Ground',material:'Aluminium',quantity:1,unit:'nr',x:6,z:7,w:1.5,h:1.2,d:.1,y:1}];
const fmt=(n:number,c='INR')=>new Intl.NumberFormat(c==='INR'?'en-IN':'en-US',{style:'currency',currency:c,maximumFractionDigits:0}).format(n);
const r2=(n:number)=>Math.round(n*100)/100;
const dgQty=(g:DG)=>r2(g.meas.reduce((s,m)=>s+m.sign*m.qty,0));
export default function Page(){
 const [tab,setTab]=useState('Takeoff');const [tool,setTool]=useState<Tool>('area');
 const [view,setView]=useState<'2d'|'3d'|'overlay'>('2d');
 const [dgs,setDgs]=useState<DG[]>(seedDG);const [sel,setSel]=useState('dg1');
 const [pts,setPts]=useState<[number,number][]>([]);
 const [marks,setMarks]=useState<any[]>([{x:180,y:120,dg:'dg4',label:'D1'},{x:520,y:120,dg:'dg5',label:'W1'},{x:620,y:300,dg:'dg5',label:'W1'}]);
 const [polys,setPolys]=useState<any[]>([{dg:'dg3',pts:[[90,90],[430,90],[430,300],[90,300]]}]);
 const [scale,setScale]=useState(0.025);const [known,setKnown]=useState(12);
 const [zoom,setZoom]=useState(1);const [pan,setPan]=useState({x:0,y:0});
 const [showExplorer,setShowExplorer]=useState(true);const [showProps,setShowProps]=useState(true);
 const [explorerW,setExplorerW]=useState(224);const [propsW,setPropsW]=useState(256);
 const [spaceDown,setSpaceDown]=useState(false);const [panning,setPanning]=useState(false);
 const [currency,setCurrency]=useState('INR');const [fx,setFx]=useState(0.044);
 const [prelims,setPrelims]=useState(5);const [cont,setCont]=useState(10);const [gst,setGst]=useState(18);
 const [modal,setModal]=useState('');const [cmd,setCmd]=useState('');const [status,setStatus]=useState('Ready');
 const [drawings,setDrawings]=useState([{id:'A-101',name:'A-101 Ground Floor Plan',rev:'B',type:'PDF'},{id:'A-102',name:'A-102 Door/Window Schedule',rev:'B',type:'PDF'},{id:'S-201',name:'S-201 Slab Layout',rev:'B',type:'DXF'},{id:'M-301',name:'Model.ifc — 3D',rev:'B',type:'IFC'}]);
 const [activeDraw,setActiveDraw]=useState('A-101');
 const [bgImage,setBgImage]=useState('');const [dxfEnts,setDxfEnts]=useState<any[]>([]);const [pdfInfo,setPdfInfo]=useState('');
 const [ifcEls,setIfcEls]=useState<any[]>(seedIfc);const [ifcSel,setIfcSel]=useState<any>(seedIfc[0]);
 const [overlayOpacity,setOverlayOpacity]=useState(0.45);
 const [rateParts,setRateParts]=useState({material:4200,labour:1800,plant:400,subcontract:0,overhead:10,profit:10});
 const [bids,setBids]=useState<any[]>([{vendor:'Vendor A',dg:'DG01',rate:6500},{vendor:'Vendor B',dg:'DG01',rate:6900},{vendor:'Vendor C',dg:'DG01',rate:9200},{vendor:'Vendor A',dg:'DG02',rate:8900},{vendor:'Vendor B',dg:'DG02',rate:0}]);
 const [voLog,setVoLog]=useState<any[]>([{id:'VO-01',desc:'Rev B slab void added',amount:-11040,status:'Logged'}]);
 const [modelEls,setModelEls]=useState<any[]>(()=>seededPlanModel());
 const [selElId,setSelElId]=useState('');const [modifyTool,setModifyTool]=useState('select');
 const [history,setHistory]=useState<any[][]>([]);const [future,setFuture]=useState<any[][]>([]);
 const [genNote,setGenNote]=useState('Seeded sample plan converted to editable 3D — verify dimensions before BOQ sign-off.');
 const selEl=modelEls.find(e=>e.id===selElId);
 const fileRef=useRef<HTMLInputElement>(null);const svgRef=useRef<SVGSVGElement>(null);const dragRef=useRef<any>(null);
 const pointersRef=useRef(new Map<number,{x:number,y:number}>());const pinchRef=useRef<any>(null);
 const suppressClickRef=useRef(0);const spaceRef=useRef(false);
 const zoomRef=useRef(1);const panRef=useRef({x:0,y:0});
 useEffect(()=>{zoomRef.current=zoom},[zoom]);useEffect(()=>{panRef.current=pan},[pan]);
 // Space+drag pan (ignore while typing in inputs)
 useEffect(()=>{const dn=(e:KeyboardEvent)=>{const t=e.target as HTMLElement;if(e.code==='Space'&&!/INPUT|TEXTAREA|SELECT/.test(t?.tagName||'')){e.preventDefault();spaceRef.current=true;setSpaceDown(true)}};
  const up=(e:KeyboardEvent)=>{if(e.code==='Space'){spaceRef.current=false;setSpaceDown(false)}};
  window.addEventListener('keydown',dn);window.addEventListener('keyup',up);return()=>{window.removeEventListener('keydown',dn);window.removeEventListener('keyup',up)}},[]);
 // Wheel zoom at cursor, non-passive so page does not scroll away
 useEffect(()=>{const el=svgRef.current;if(!el)return;const wh=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();
   const vx=(e.clientX-r.left)*(800/r.width),vy=(e.clientY-r.top)*(460/r.height);
   const z0=zoomRef.current,p0=panRef.current;const wx=(vx-p0.x)/z0,wy=(vy-p0.y)/z0;
   const z1=Math.min(6,Math.max(0.2,z0*Math.exp(-e.deltaY*0.0015)));
   setZoom(z1);setPan({x:vx-wx*z1,y:vy-wy*z1})};
  el.addEventListener('wheel',wh,{passive:false});return()=>el.removeEventListener('wheel',wh)});
 const selDG=dgs.find(g=>g.id===sel)||dgs[0];
 const lines=dgs.map(g=>{const q=dgQty(g),billed=r2(q*(1+g.waste/100));return{g,q,billed,amount:r2(billed*g.rate),carbon:r2(billed*g.ef)}});
 const subtotal=r2(lines.reduce((s,l)=>s+l.amount,0));
 const prelimAmt=r2(subtotal*prelims/100),contAmt=r2((subtotal+prelimAmt)*cont/100),taxable=r2(subtotal+prelimAmt+contAmt),gstAmt=r2(taxable*gst/100),total=r2(taxable+gstAmt);
 const carbonTotal=r2(lines.reduce((s,l)=>s+l.carbon,0));
 const conv=(n:number)=>currency==='INR'?n:n*fx;
 useEffect(()=>{try{const s=localStorage.getItem('yorkinfra-qs');if(s){const d=JSON.parse(s);if(d.dgs)setDgs(d.dgs);if(typeof d.showExplorer==='boolean')setShowExplorer(d.showExplorer);if(typeof d.showProps==='boolean')setShowProps(d.showProps);if(d.explorerW)setExplorerW(d.explorerW);if(d.propsW)setPropsW(d.propsW);if(d.modelEls?.length)setModelEls(d.modelEls);setStatus('Loaded locally saved project')}}catch{}},[]);
 const saveLocal=()=>{localStorage.setItem('yorkinfra-qs',JSON.stringify({dgs,drawings,marks,polys,scale,currency,showExplorer,showProps,explorerW,propsW,modelEls}));setStatus('Saved locally in browser ✓')};
 const addMeas=(qty:number,label:string,sign=1,source='2D')=>{setDgs(ds=>ds.map(g=>g.id===sel?{...g,meas:[...g.meas,{id:'m'+Date.now(),label,qty:r2(Math.abs(qty)),sign,drawing:activeDraw,rev:'B',source}]}:g));setStatus(`${label}: ${r2(qty)} ${selDG.unit} → ${selDG.code} (BOQ updated live)`)};
 const syncModelBOQ=(els:any[])=>{const q:any=modelQuantities(els);setDgs(ds=>ds.map(g=>{const meas=g.meas.filter(m=>!m.id.startsWith('model-'));
   const v=q[g.id];return{...g,meas:v?[...meas,{id:'model-'+g.id,label:`3D model ${v.count} elements (verify)`,qty:v.qty,sign:1,drawing:activeDraw,rev:'B',source:'3D-model'}]:meas}}))};
 const setModel=(els:any[],note?:string)=>{setHistory(h=>[...h.slice(-39),modelEls]);setFuture([]);setModelEls(els);syncModelBOQ(els);if(note)setStatus(note)};
 const updateEl=(id:string,fn:(e:any)=>any,note?:string)=>setModel(modelEls.map(e=>e.id===id?fn(e):e),note);
 const undoModel=()=>{if(!history.length)return;const prev=history[history.length-1];setFuture(f=>[modelEls,...f]);setHistory(history.slice(0,-1));setModelEls(prev);syncModelBOQ(prev);setStatus('Undo 3D edit')};
 const redoModel=()=>{if(!future.length)return;const nxt=future[0];setHistory(h=>[...h,modelEls]);setFuture(future.slice(1));setModelEls(nxt);syncModelBOQ(nxt);setStatus('Redo 3D edit')};
 const generate3D=(src:string)=>{let els:any[]=[];
   if(src==='dxf'&&dxfEnts.length)els=modelFromDxf(dxfEnts) as any[];
   else if(src==='traced')els=modelFromTraced(polys,marks,scale) as any[];
   if(!els.length)els=seededPlanModel();
   setModel(els);setSelElId(els[0]?.id||'');setView('3d');setTab('Modify');setShowProps(true);
   const note=src==='dxf'?`3D generated from DXF: ${els.length} editable elements — verify heights/positions (AI-assisted, verify-first)`
    :src==='traced'?`3D generated from traced 2D: ${els.length} editable elements — verify before sign-off`
    :`3D generated from plan geometry: ${els.length} editable elements. Image/PDF is not auto-read accurately — trace/calibrate, then Generate from Traced; verify every element.`;
   setGenNote(note);setStatus(note)};
 const polyArea=(p:[number,number][])=>{let a=0;for(let i=0;i<p.length;i++){const[x1,y1]=p[i],[x2,y2]=p[(i+1)%p.length];a+=x1*y2-x2*y1}return Math.abs(a/2)};
 const polyLen=(p:[number,number][],closed=false)=>{let l=0;const n=closed?p.length:p.length-1;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%p.length];l+=Math.hypot(b[0]-a[0],b[1]-a[1])}return l};
 const finish=()=>{if(pts.length<2)return;
  if(tool==='calibrate'){const d=polyLen(pts);if(d>0){setScale(known/d);setStatus(`Calibrated: ${known} m over ${r2(d)} units → scale ${r2(known/d*10000)/10000} m/unit ✓`)}}
  else if(tool==='linear')addMeas(polyLen(pts)*scale,`Linear ${selDG.code}`);
  else if(tool==='perimeter')addMeas(polyLen(pts,true)*scale,`Perimeter ${selDG.code}`);
  else if(tool==='area'||tool==='void'){const a=polyArea(pts)*scale*scale;setPolys(ps=>[...ps,{dg:sel,pts}]);addMeas(a,tool==='void'?'Void/deduction':'Area',tool==='void'?-1:1)}
  else if(tool==='volume'){const a=polyArea(pts)*scale*scale;setPolys(ps=>[...ps,{dg:sel,pts}]);addMeas(a*(selDG.depth||0.15),`Volume area×${selDG.depth||0.15}m`)}
  setPts([])};
 const toView=(cx:number,cy:number):[number,number]=>{const r=svgRef.current!.getBoundingClientRect();return[(cx-r.left)*(800/r.width),(cy-r.top)*(460/r.height)]};
 const svgPoint=(e:any):[number,number]=>{const[vx,vy]=toView(e.clientX,e.clientY);return[(vx-panRef.current.x)/zoomRef.current,(vy-panRef.current.y)/zoomRef.current]};
 const fitView=()=>{setZoom(1);setPan({x:0,y:0});setStatus('Zoom Extents / Fit — whole sheet')};
 const zoomStep=(f:number)=>{const z1=Math.min(6,Math.max(0.2,zoomRef.current*f));const cx=400,cy=230;const wx=(cx-panRef.current.x)/zoomRef.current,wy=(cy-panRef.current.y)/zoomRef.current;setZoom(z1);setPan({x:cx-wx*z1,y:cy-wy*z1})};
 // Hold-drag anywhere pans (measure tools: tap/click still measures, drag >4px pans, no snap-back).
 // Immediate pan: Pan tool, Space+drag, middle/right mouse, touch drag, two-finger pinch zoom+pan.
 const onPointerDown=(e:any)=>{try{svgRef.current?.setPointerCapture(e.pointerId)}catch{}
  pointersRef.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointersRef.current.size===2){const[a,b]=[...pointersRef.current.values()];const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;const[vx,vy]=toView(cx,cy);
   pinchRef.current={dist:Math.hypot(a.x-b.x,a.y-b.y)||1,zoom:zoomRef.current,wx:(vx-panRef.current.x)/zoomRef.current,wy:(vy-panRef.current.y)/zoomRef.current};
   dragRef.current=null;setPanning(true);suppressClickRef.current=Date.now()+400;return}
  const immediate=tool==='pan'||spaceRef.current||e.button===1||e.button===2;
  dragRef.current={id:e.pointerId,sx:e.clientX,sy:e.clientY,pan:{...panRef.current},active:immediate,moved:false};
  if(immediate){setPanning(true);suppressClickRef.current=Date.now()+400}};
 const onPointerMove=(e:any)=>{if(pointersRef.current.has(e.pointerId))pointersRef.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinchRef.current&&pointersRef.current.size>=2){const[a,b]=[...pointersRef.current.values()];const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;const[vx,vy]=toView(cx,cy);
   const z1=Math.min(6,Math.max(0.2,pinchRef.current.zoom*(Math.hypot(a.x-b.x,a.y-b.y)/pinchRef.current.dist)));
   setZoom(z1);setPan({x:vx-pinchRef.current.wx*z1,y:vy-pinchRef.current.wy*z1});suppressClickRef.current=Date.now()+400;return}
  const d=dragRef.current;if(!d||d.id!==e.pointerId)return;
  const dx=e.clientX-d.sx,dy=e.clientY-d.sy;
  if(!d.active&&Math.hypot(dx,dy)>4){d.active=true;d.moved=true;setPanning(true)}
  if(d.active){d.moved=true;const r=svgRef.current!.getBoundingClientRect();
   setPan({x:d.pan.x+dx*(800/r.width),y:d.pan.y+dy*(460/r.height)});suppressClickRef.current=Date.now()+400}};
 const endPointer=(e:any)=>{pointersRef.current.delete(e.pointerId);
  if(pointersRef.current.size<2)pinchRef.current=null;
  if(dragRef.current?.id===e.pointerId){if(dragRef.current.moved)suppressClickRef.current=Date.now()+400;dragRef.current=null}
  if(pointersRef.current.size===0)setPanning(false)};
 const startResize=(which:'explorer'|'props')=>(e:any)=>{e.preventDefault();const sx=e.clientX,sw=which==='explorer'?explorerW:propsW;
  const mv=(ev:PointerEvent)=>{const w=which==='explorer'?Math.min(420,Math.max(160,sw+(ev.clientX-sx))):Math.min(440,Math.max(200,sw-(ev.clientX-sx)));
   if(which==='explorer')setExplorerW(w);else setPropsW(w)};
  const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up)};
  window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up)};
 const onCanvas=(e:any)=>{if(Date.now()<suppressClickRef.current)return;if(tool==='pan'||tool==='select'||spaceRef.current)return;const p=svgPoint(e);
  if(tool==='count'){setMarks(m=>[...m,{x:p[0],y:p[1],dg:sel,label:selDG.code}]);addMeas(1,`Count ${selDG.code}`);return}
  setPts(ps=>[...ps,p])};
 const runCmd=(raw:string)=>{const c=raw.trim().toUpperCase();setCmd('');
  const map:any={L:'linear',PL:'perimeter',REC:'area',C:'area',AA:'area',DI:'linear',DIM:'linear',CO:'count',E:'select',ZE:'pan',ESC:'select',O:'linear',TR:'select',EX:'linear',M:'pan',MI:'area',RO:'select',SC:'calibrate',H:'area',LA:'select',UN:'calibrate',V:'volume'};
  if(c==='ESC'||c===''){setPts([]);setTool('select');setStatus('ESC — cancelled');return}
  if(c==='ZE'||c==='Z'){fitView();return}
  if(view==='3d'&&selEl&&['M','CO','RO','E','MI','SC'].includes(c)){
   if(c==='M'){setModifyTool('move');setStatus('M MOVE — drag selected element in 3D, or nudge in Properties')}
   if(c==='CO'){const d=duplicateEl(selEl);setModel([...modelEls,d],'CO COPY — element duplicated');setSelElId(d.id)}
   if(c==='RO')updateEl(selEl.id,e=>rotateEl(e,15),'RO ROTATE +15°');
   if(c==='E'){setModel(modelEls.filter(e=>e.id!==selEl.id),'E ERASE — element deleted');setSelElId('')}
   if(c==='MI')updateEl(selEl.id,e=>mirrorEl(e),'MI MIRROR applied');
   if(c==='SC'){setModifyTool('resize');setShowProps(true);setStatus('SC SCALE/RESIZE — edit L/W/H in Properties')}
   return}
  if(map[c]){setTool(map[c]);setStatus(`Command ${c} → ${map[c]} tool`)}else setStatus(`Unknown command ${c} — try L PL REC AA DI CO E DIM ZE Esc`)};
 const download=(name:string,content:string,type='text/csv')=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click()};
 const exportCSV=()=>download('yorkinfra-boq.csv','Code,Description,Unit,Qty,Waste%,Rate,Amount,Carbon kgCO2e\n'+lines.map(l=>[l.g.code,`"${l.g.name}"`,l.g.unit,l.billed,l.g.waste,l.g.rate,l.amount,l.carbon].join(',')).join('\n')+`\n,,,,,,Subtotal,${subtotal}\n,,,,,,TOTAL,${total}`);
 const exportExcel=()=>{const rows=lines.map((l,i)=>`<Row><Cell><Data ss:Type="String">${l.g.code}</Data></Cell><Cell><Data ss:Type="String">${l.g.name}</Data></Cell><Cell><Data ss:Type="Number">${l.billed}</Data></Cell><Cell><Data ss:Type="Number">${l.g.rate}</Data></Cell><Cell ss:Formula="=RC[-2]*RC[-1]"><Data ss:Type="Number">${l.amount}</Data></Cell></Row>`).join('');
  download('yorkinfra-boq.xls',`<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="BOQ"><Table><Row><Cell><Data ss:Type="String">Code</Data></Cell><Cell><Data ss:Type="String">Description</Data></Cell><Cell><Data ss:Type="String">Qty</Data></Cell><Cell><Data ss:Type="String">Rate</Data></Cell><Cell><Data ss:Type="String">Amount (live formula)</Data></Cell></Row>${rows}</Table></Worksheet></Workbook>`,'application/vnd.ms-excel');setStatus('Excel exported with live formulas ✓')};
 const importIfcQty=()=>{const byType:any={};ifcEls.forEach(e=>{if(e.quantity!=null){const k=e.type;byType[k]=byType[k]||{qty:0,unit:e.unit||'nr',name:e.name};byType[k].qty=r2(byType[k].qty+e.quantity)}});
  setDgs(ds=>{let out=[...ds];Object.entries(byType).forEach(([type,v]:any,i)=>{const code='IFC'+(i+1);const ex=out.find(g=>g.code===code);const meas={id:'ifc'+Date.now()+i,label:`IFC ${type} import (QS confirm)`,qty:v.qty,sign:1,drawing:'M-301',rev:'B',source:'3D'};
   if(ex)out=out.map(g=>g.code===code?{...g,meas:[...g.meas,meas]}:g);else out.push({id:'ifc'+i,code,name:`${type} — ${v.name}`,color:COLORS[(out.length)%COLORS.length],unit:v.unit,rate:5000,waste:0,ef:100,depth:0,visible:true,meas:[meas]})});return out});
  setStatus('IFC quantities imported to BOQ dimension groups ✓ (confirm rates)')};
 const onFile=async(f:File)=>{const ext=f.name.split('.').pop()?.toLowerCase();
  setDrawings(ds=>[...ds,{id:f.name.slice(0,18),name:f.name,rev:'B',type:(ext||'').toUpperCase()}]);setActiveDraw(f.name.slice(0,18));
  if(['png','jpg','jpeg','webp'].includes(ext||'')){setBgImage(URL.createObjectURL(f));setView('2d');setStatus(`Image plan imported: ${f.name} — candidate 3D generated from plan geometry (verify-first; image not auto-read). Calibrate + trace, then Generate 3D from Traced.`);setGenNote('Image/PDF candidate 3D is verify-first — trace walls/rooms on the plan, then Generate 3D from Traced for accurate dimensions.');setModel(seededPlanModel())}
  else if(ext==='pdf'){setView('2d');setStatus('Rendering PDF page 1…');
   try{const pdfjs:any=await import('pdfjs-dist');pdfjs.GlobalWorkerOptions.workerSrc=`https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs`;
    const doc=await pdfjs.getDocument({data:await f.arrayBuffer()}).promise;const page=await doc.getPage(1);const vp=page.getViewport({scale:2});
    const cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    setBgImage(cv.toDataURL('image/png'));setPdfInfo(`${f.name}: ${doc.numPages} page(s), page 1 rendered`);setStatus(`PDF plan imported & rendered: ${f.name} (${doc.numPages} pages) — candidate 3D generated (verify-first). Calibrate + trace, then Generate 3D from Traced.`);setGenNote('Image/PDF candidate 3D is verify-first — trace walls/rooms on the plan, then Generate 3D from Traced.');setModel(seededPlanModel())}
   catch(err){setBgImage(URL.createObjectURL(f));setPdfInfo(f.name);setStatus('PDF registered; render failed in this browser — export page as PNG to measure')}}
  else if(ext==='dxf'){const ents=parseDxf(await f.text());setDxfEnts(ents);setBgImage('');setView('2d');setStatus(`DXF imported: ${ents.length} entities — auto-generating editable 3D…`);const els=modelFromDxf(ents) as any[];if(els.length){setModel(els);setSelElId(els[0].id);setGenNote(`3D auto-generated from DXF: ${els.length} elements — verify heights/positions.`);setView('3d');setTab('Modify')}}
  else if(ext==='ifc'){const els=parseIfc(await f.text()).map((e:any,i:number)=>({...e,storey:'—',material:'—',quantity:e.quantity??1,unit:'nr',x:(i%6)*1.8,z:Math.floor(i/6)*1.8,w:1.2,h:3,d:.3}));
   if(els.length){setIfcEls(els);setIfcSel(els[0])}setView('3d');setTab('3D / IFC');setStatus(`IFC imported: ${els.length} elements in 3D viewer — select, then Import Quantities to BOQ`)}
  else setStatus(`Registered ${f.name} (DWG: export DXF/PDF from AutoCAD to measure here)`)};
 const dxfBounds=useMemo(()=>{let ptsAll:number[][]=[];dxfEnts.forEach(e=>(e.points||[]).forEach((p:any)=>ptsAll.push(p)));if(!ptsAll.length)return null;
  const xs=ptsAll.map(p=>p[0]),ys=ptsAll.map(p=>p[1]);return{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}},[dxfEnts]);
 const dxfXY=(p:number[])=>{if(!dxfBounds)return[0,0];const sx=720/Math.max(1,dxfBounds.maxX-dxfBounds.minX),sy=380/Math.max(1,dxfBounds.maxY-dxfBounds.minY),s=Math.min(sx,sy);return[40+(p[0]-dxfBounds.minX)*s,420-(p[1]-dxfBounds.minY)*s]};
 const revA:any={DG01:22.1,DG02:15.6,DG03:88.2,DG04:5,DG05:8,DG06:190};
 const btn='px-2 py-1 rounded border bg-white hover:bg-blue-50 text-[12px] whitespace-nowrap';
 const toolBtn=(t:Tool,label:string)=><button key={t} onClick={()=>setTool(t)} className={btn+(tool===t?' !bg-blue-600 text-white':'')}>{label}</button>;
 return <div className="min-h-screen bg-slate-200 text-slate-900 text-[13px]">
  <header className="bg-slate-900 text-white px-3 py-2 flex flex-wrap gap-3 items-center">
   <b className="text-[15px]">YorkInfra QS</b><span>Sample Residence + Commercial — Hyderabad · YI-2026-001 · Rev B</span>
   <span className="ml-auto flex gap-2 items-center">
    <select aria-label="Currency" value={currency} onChange={e=>setCurrency(e.target.value)} className="text-black rounded px-1"><option>INR</option><option>SAR</option><option>AED</option><option>USD</option></select>
    {currency!=='INR'&&<label>FX <input type="number" step="0.001" value={fx} onChange={e=>setFx(+e.target.value)} className="w-20 text-black rounded px-1"/></label>}
    <b>Total {fmt(conv(total),currency)}</b><button className={btn} onClick={saveLocal}>💾 Save Local</button></span>
  </header>
  <nav className="bg-slate-100 border-b px-2 pt-1 flex gap-1 flex-wrap" aria-label="Ribbon tabs">
   {['File','Takeoff','Dimension Groups','Workbook','3D / IFC','Modify','Revisions','Bid Leveling','Carbon'].map(t=><button key={t} onClick={()=>{setTab(t);if(t==='3D / IFC'||t==='Modify')setView('3d');if(t==='Takeoff')setView('2d');if(t==='Revisions')setView('overlay')}} className={'px-3 py-1 rounded-t border '+(tab===t?'bg-white font-bold border-b-white':'bg-slate-200')}>{t}</button>)}
  </nav>
  <div className="bg-white border-b px-2 py-2 flex gap-1 flex-wrap items-center" aria-label="Ribbon tools">
   <input ref={fileRef} type="file" accept=".pdf,.dxf,.ifc,.png,.jpg,.jpeg,.webp,.dwg" className="hidden" onChange={e=>e.target.files?.[0]&&onFile(e.target.files[0])}/>
   <button className={btn} onClick={()=>fileRef.current?.click()}>📂 Open Drawing (PDF/DXF/IFC/Image)</button>
   <button className={btn} onClick={exportCSV}>Export CSV</button><button className={btn} onClick={exportExcel}>Export Excel</button>
   <button className={btn} onClick={()=>window.print()}>🖨 Print / PDF</button>
   <span className="w-px h-6 bg-slate-300 mx-1"/>
   {toolBtn('select','Select')}{toolBtn('pan','✋ Pan')}{toolBtn('calibrate','📐 Calibrate')}{toolBtn('linear','Linear')}{toolBtn('area','Area')}{toolBtn('perimeter','Perimeter')}{toolBtn('count','Count')}{toolBtn('volume','Volume')}{toolBtn('void','Void Deduct')}
   <button className={btn} onClick={finish}>✓ Finish Measure</button><button className={btn} onClick={()=>setPts(p=>p.slice(0,-1))}>Undo Point</button>
   <button className={btn} onClick={fitView} title="Fit whole sheet (ZE)">⛶ Zoom Extents / Fit</button>
   <button className={btn} onClick={()=>zoomStep(1.25)} aria-label="Zoom in">＋</button>
   <button className={btn} onClick={()=>zoomStep(0.8)} aria-label="Zoom out">－</button>
   <span className="w-px h-6 bg-slate-300 mx-1"/>
   <button className={btn+(showExplorer?' !bg-slate-800 text-white':'')} onClick={()=>setShowExplorer(v=>!v)} aria-pressed={showExplorer} title="Show/hide Project Explorer">☰ Explorer</button>
   <button className={btn+(showProps?' !bg-slate-800 text-white':'')} onClick={()=>setShowProps(v=>!v)} aria-pressed={showProps} title="Show/hide Dimension Group Properties">▦ Properties</button>
   <span className="w-px h-6 bg-slate-300 mx-1"/>
   <button className={btn} onClick={()=>setView('2d')}>2D Takeoff</button>
   <button className={btn+(view==='3d'?' !bg-blue-600 text-white':'')} onClick={()=>{setView('3d');setTab('3D / IFC')}}>🧊 3D IFC Viewer</button>
   <button className={btn+(view==='overlay'?' !bg-blue-600 text-white':'')} onClick={()=>setView('overlay')}>Overlay Compare</button>
   <button className={btn+' !bg-purple-700 text-white'} onClick={()=>generate3D(dxfEnts.length?'dxf':'traced')}>🏗 Generate 3D from 2D Plan</button>
   <button className={btn} onClick={()=>setModal('rate')}>Rate Build-Up</button>
   <span className="text-slate-600">Scale {scale.toFixed(4)} m/unit · Known <input type="number" value={known} onChange={e=>setKnown(+e.target.value)} className="w-14 border rounded px-1"/> m · Zoom {Math.round(zoom*100)}%</span>
  </div>
  <div className="px-2 py-1 bg-amber-50 border-b text-[12px]">Estimate only. AI-assisted quantities need QS human sign-off. Deterministic engine computes totals — never LLM. · <b>{status}</b>{pdfInfo&&<> · {pdfInfo}</>}</div>
  <div className="flex gap-2 p-2 items-start">
   {!showExplorer&&<button onClick={()=>setShowExplorer(true)} title="Open Project Explorer" aria-label="Open Project Explorer"
     className="shrink-0 w-8 self-stretch bg-white border rounded font-semibold hover:bg-blue-50" style={{writingMode:'vertical-rl'}}>☰ Project Explorer ›</button>}
   {showExplorer&&<aside style={{width:explorerW}} className="relative shrink-0 bg-white border rounded p-2" aria-label="Project Explorer">
    <div className="flex items-center gap-1"><b className="flex-1">Project Explorer</b>
     <button className={btn} onClick={()=>setShowExplorer(false)} title="Collapse Project Explorer" aria-label="Collapse Project Explorer">‹</button>
     <button className={btn} onClick={()=>setShowExplorer(false)} title="Close Project Explorer" aria-label="Close Project Explorer">✕</button></div>
    <div onPointerDown={startResize('explorer')} title="Drag to resize Project Explorer" aria-label="Resize Project Explorer"
     className="absolute top-0 right-0 h-full w-2 cursor-col-resize hover:bg-blue-200 rounded-r" style={{touchAction:'none'}}/>
    <div className="mt-2 font-semibold">📁 Drawings / Models</div>
    {drawings.map(d=><button key={d.id+d.name} onClick={()=>{setActiveDraw(d.id);setView(d.type==='IFC'?'3d':'2d')}} className={'block w-full text-left px-2 py-1 rounded '+(activeDraw===d.id?'bg-blue-100 font-semibold':'hover:bg-slate-100')}>{d.type==='IFC'?'🧊':'📄'} {d.name} <span className="text-slate-500">Rev {d.rev} · {d.type}</span></button>)}
    <div className="mt-3 font-semibold">🎨 Dimension Groups</div>
    {dgs.map(g=><div key={g.id} className={'flex items-center gap-1 px-1 py-1 rounded '+(sel===g.id?'bg-blue-100':'')}>
      <input type="checkbox" checked={g.visible} onChange={()=>setDgs(ds=>ds.map(x=>x.id===g.id?{...x,visible:!x.visible}:x))} aria-label={'Show '+g.code}/>
      <span style={{background:g.color}} className="w-3 h-3 rounded-sm inline-block"/>
      <button className="text-left flex-1" onClick={()=>setSel(g.id)}><b>{g.code}</b> {g.name}<br/><span className="text-slate-500">{dgQty(g)} {g.unit} · {g.meas.length} meas.</span></button></div>)}
    <button className={btn+' mt-2 w-full'} onClick={()=>{const n=dgs.length+1;const g:DG={id:'dg'+Date.now(),code:'DG'+String(n).padStart(2,'0'),name:'New dimension group',color:COLORS[n%COLORS.length],unit:'m²',rate:1000,waste:0,ef:10,depth:.15,visible:true,meas:[]};setDgs([...dgs,g]);setSel(g.id)}}>+ New Dimension Group</button>
    <div className="mt-3 font-semibold">📊 Workbook</div><div className="px-2">Live BOQ · {lines.length} items<br/>Total {fmt(conv(total),currency)}</div>
    <div className="mt-2 font-semibold">🔀 Revisions</div><div className="px-2">Rev A → Rev B<br/><button className={btn} onClick={()=>setView('overlay')}>Overlay / Diff</button></div>
    <div className="mt-2 font-semibold">🧊 3D Models</div><button className={btn+' w-full'} onClick={()=>setView('3d')}>3D Model — {modelEls.length} editable elements · IFC {ifcEls.length}</button>
   </aside>}
   <main className="flex-1 min-w-0">
    <div className="flex gap-1 flex-wrap mb-1">{drawings.map(d=><button key={d.id} onClick={()=>{setActiveDraw(d.id);setView(d.type==='IFC'?'3d':'2d')}} className={btn+(activeDraw===d.id?' !bg-slate-800 text-white':'')}>{d.id} Rev {d.rev}</button>)}
     <span className="ml-2 text-slate-700">Tool <b>{tool}</b> · {selDG.code} · click plan, Finish/double-click to complete · hold-drag anywhere / Space+drag / middle-mouse / touch = pan · wheel = zoom at cursor · pinch = zoom</span></div>
    {view==='3d'?<section className="bg-white border rounded p-2" aria-label="3D IFC viewer panel">
      <div className="flex flex-wrap gap-2 items-center"><b className="text-[14px]">🧊 Editable 3D Model (Revit-style)</b><span>Orbit drag · Wheel zoom · Click element = select + edit panel{modifyTool==='move'?' · MOVE: drag element (snap 0.05m)':''}</span>
      <button className={btn+' ml-auto'} onClick={()=>generate3D('plan')}>Generate from Plan</button>
      <button className={btn} onClick={()=>generate3D('traced')}>Generate from Traced 2D</button>
      <button className={btn} disabled={!dxfEnts.length} onClick={()=>generate3D('dxf')}>Generate from DXF</button>
      <button className={btn} onClick={()=>fileRef.current?.click()}>Open Plan / .IFC</button>
      <button className={btn+' !bg-green-600 text-white'} onClick={importIfcQty}>⬇ Import IFC Quantities to BOQ</button></div>
      <div className="flex flex-wrap gap-1 mt-2 items-center" aria-label="Modify ribbon">
       <b>Modify:</b>
       {[['select','Select'],['move','↔ Move (M)'],['resize','⤢ Resize (SC)']].map(([k,l])=><button key={k} className={btn+(modifyTool===k?' !bg-blue-600 text-white':'')} onClick={()=>{setModifyTool(k);if(k==='resize')setShowProps(true)}}>{l}</button>)}
       <button className={btn} disabled={!selEl} onClick={()=>selEl&&updateEl(selEl.id,e=>rotateEl(e,15),'Rotated +15°')}>⟳ Rotate 15° (RO)</button>
       <button className={btn} disabled={!selEl} onClick={()=>{if(!selEl)return;const d=duplicateEl(selEl);setModel([...modelEls,d],'Copied element');setSelElId(d.id)}}>⧉ Copy (CO)</button>
       <button className={btn} disabled={!selEl} onClick={()=>selEl&&updateEl(selEl.id,e=>mirrorEl(e),'Mirrored')}>Mirror (MI)</button>
       <button className={btn} disabled={!selEl} onClick={()=>{if(!selEl)return;setModel(modelEls.filter(e=>e.id!==selEl.id),'Deleted element');setSelElId('')}}>🗑 Delete (E)</button>
       <button className={btn} onClick={()=>setModel(alignEls(modelEls,modelEls.map(e=>e.id),'centerX'),'Aligned centres X')}>Align Centre X</button>
       <button className={btn} disabled={!history.length} onClick={undoModel}>↩ Undo</button>
       <button className={btn} disabled={!future.length} onClick={redoModel}>↪ Redo</button>
       <button className={btn} onClick={()=>{syncModelBOQ(modelEls);setStatus('3D quantities synced to BOQ ✓')}}>Sync Quantities → BOQ</button>
       <span className="text-amber-700">{genNote}</span></div>
      <IfcViewer elements={modelEls} selectedId={selElId} moveMode={modifyTool==='move'}
       onSelect={(e:any)=>{setSelElId(e.id);setShowProps(true);setStatus(`Selected ${e.type}: ${e.name} — edit in Properties panel`)}}
       onMove={(e:any,x:number,z:number)=>{const els=modelEls.map(m=>m.id===e.id?{...m,x:Math.round(x*100)/100,z:Math.round(z*100)/100}:m);setModelEls(els);syncModelBOQ(els)}}/>
      <div className="overflow-auto max-h-44 border rounded mb-2"><table className="w-full"><thead className="bg-purple-100"><tr>{['Type','Name','L×W×H (m)','Position X,Z','Rot','Level','Qty','Verified'].map(h=><th key={h} className="text-left px-2 py-1">{h}</th>)}</tr></thead>
      <tbody>{modelEls.map((e:any)=>{const q=elementQuantity(e);return <tr key={e.id} onClick={()=>{setSelElId(e.id);setShowProps(true)}} className={'cursor-pointer border-t '+(selElId===e.id?'bg-amber-100':'hover:bg-slate-50')}><td className="px-2 capitalize">{e.type}</td><td className="px-2">{e.name}</td><td className="px-2">{e.w}×{e.d}×{e.h}</td><td className="px-2">{e.x}, {e.z}</td><td className="px-2">{e.rot||0}°</td><td className="px-2">{e.level}</td><td className="px-2">{q.qty} {q.unit}</td><td className="px-2">{e.verified?'✓':'verify'}</td></tr>})}</tbody></table></div>
      <div className="overflow-auto max-h-56 border rounded"><table className="w-full"><thead className="bg-slate-100"><tr>{['Type','Name','GlobalId','Storey','Material','Quantity','Unit'].map(h=><th key={h} className="text-left px-2 py-1">{h}</th>)}</tr></thead>
      <tbody>{ifcEls.map((e:any)=><tr key={e.globalId} onClick={()=>setIfcSel(e)} className={'cursor-pointer border-t '+(ifcSel?.globalId===e.globalId?'bg-amber-100':'hover:bg-slate-50')}><td className="px-2">{e.type}</td><td className="px-2">{e.name}</td><td className="px-2 font-mono text-[11px]">{e.globalId}</td><td className="px-2">{e.storey||'—'}</td><td className="px-2">{e.material||'—'}</td><td className="px-2">{e.quantity}</td><td className="px-2">{e.unit}</td></tr>)}</tbody></table></div>
      {ifcSel&&<p className="mt-1">Selected: <b>{ifcSel.type} {ifcSel.name}</b> · GlobalId {ifcSel.globalId} · {ifcSel.quantity} {ifcSel.unit} · source 3D · QS confirm before BOQ</p>}
     </section>
    :<section className="bg-white border rounded overflow-hidden" aria-label="2D drawing canvas">
      <svg ref={svgRef} viewBox="0 0 800 460" className="w-full block bg-[#f7f5ef] select-none" role="application"
       aria-label="Drawing sheet - hold and drag to pan, wheel or pinch to zoom"
       style={{cursor:panning?'grabbing':(tool==='pan'||spaceDown?'grab':'crosshair'),touchAction:'none'}}
       onClick={onCanvas} onDoubleClick={e=>{if(Date.now()>=suppressClickRef.current)finish()}}
       onPointerDown={onPointerDown} onPointerMove={onPointerMove}
       onPointerUp={endPointer} onPointerCancel={endPointer} onContextMenu={e=>e.preventDefault()}>
       <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
        {bgImage?<image href={bgImage} x={40} y={30} width={720} height={400} preserveAspectRatio="xMidYMid meet"/>:
        dxfEnts.length?<g stroke="#334155" fill="none">{dxfEnts.map((e:any,i:number)=>e.type==='CIRCLE'&&e.points?.[0]?<circle key={i} cx={dxfXY(e.points[0])[0]} cy={dxfXY(e.points[0])[1]} r={Math.max(3,(e.radius||1)*4)}/>:e.type==='TEXT'?<text key={i} x={dxfXY(e.points?.[0]||[0,0])[0]} y={dxfXY(e.points?.[0]||[0,0])[1]} fontSize={11} fill="#334155" stroke="none">{e.texts?.[0]}</text>:<polyline key={i} points={(e.points||[]).map((p:any)=>dxfXY(p).join(',')).join(' ')}/>)}</g>:
        <g>
         <rect x={90} y={70} width={620} height={320} fill="white" stroke="#111" strokeWidth={3}/>
         <line x1={430} y1={70} x2={430} y2={390} stroke="#111" strokeWidth={2}/><line x1={90} y1={300} x2={430} y2={300} stroke="#111"/><line x1={430} y1={230} x2={710} y2={230} stroke="#111"/>
         <text x={150} y={180} fontSize={16}>LIVING 5.50 × 4.75 m</text><text x={480} y={150} fontSize={15}>BEDROOM 1</text><text x={480} y={310} fontSize={15}>BEDROOM 2</text>
         <text x={150} y={350} fontSize={14}>KITCHEN</text><text x={330} y={350} fontSize={14}>BATH</text>
         <text x={90} y={55} fontSize={13}>12.00 m</text><line x1={90} y1={62} x2={710} y2={62} stroke="#2563eb"/>
         <text x={720} y={230} fontSize={13}>8.50 m</text>
         {view==='overlay'&&<g opacity={overlayOpacity}><rect x={110} y={90} width={580} height={280} fill="none" stroke="#e11d48" strokeWidth={3} strokeDasharray="8 5"/><text x={120} y={85} fill="#e11d48" fontSize={14}>Rev A overlay (red dashed) vs Rev B (black)</text></g>}
        </g>}
        {polys.filter(p=>dgs.find(g=>g.id===p.dg)?.visible).map((p:any,i:number)=><polygon key={i} points={p.pts.map((q:any)=>q.join(',')).join(' ')} fill={(dgs.find(g=>g.id===p.dg)?.color||'#999')+'44'} stroke={dgs.find(g=>g.id===p.dg)?.color} strokeWidth={2}/>)}
        {marks.filter(m=>dgs.find(g=>g.id===m.dg)?.visible).map((m:any,i:number)=><g key={i}><circle cx={m.x} cy={m.y} r={11} fill={dgs.find(g=>g.id===m.dg)?.color}/><text x={m.x-8} y={m.y+4} fontSize={9} fill="white">{m.label}</text></g>)}
        {pts.length>0&&<g><polyline points={pts.map(q=>q.join(',')).join(' ')} fill={selDG.color+'33'} stroke={selDG.color} strokeWidth={2}/>{pts.map((q,i)=><circle key={i} cx={q[0]} cy={q[1]} r={4} fill={selDG.color}/>)}</g>}
       </g>
      </svg>
      {view==='overlay'&&<div className="p-2 flex gap-3 items-center flex-wrap"><b>Drawing Overlay Comparison</b><label>Rev A opacity <input type="range" min={0} max={1} step={0.05} value={overlayOpacity} onChange={e=>setOverlayOpacity(+e.target.value)}/></label>
       <span>Red dashed = Rev A · Black = Rev B · changed slab void / wall lengths highlighted in Revision Diff below</span></div>}
     </section>}
    <section className="bg-white border rounded mt-2 p-2" aria-label="Workbook">
     <div className="flex flex-wrap gap-3 items-center"><b>Workbook — Live-Linked BOQ</b><span className="text-slate-600">qty from Dimension Groups (2D + 3D IFC)</span>
      <label className="ml-auto">Prelims % <input type="number" value={prelims} onChange={e=>setPrelims(+e.target.value)} className="w-14 border rounded px-1"/></label>
      <label>Cont. % <input type="number" value={cont} onChange={e=>setCont(+e.target.value)} className="w-14 border rounded px-1"/></label>
      <label>GST/VAT % <input type="number" value={gst} onChange={e=>setGst(+e.target.value)} className="w-14 border rounded px-1"/></label></div>
     <div className="overflow-auto"><table className="w-full mt-1"><thead className="bg-slate-800 text-white"><tr>{['Code','Description','Unit','Linked Qty','Waste %','Billed Qty','Rate','Amount','Carbon','Source'].map(h=><th key={h} className="text-left px-2 py-1">{h}</th>)}</tr></thead>
     <tbody>{lines.map(l=><tr key={l.g.id} onClick={()=>setSel(l.g.id)} className={'border-t cursor-pointer '+(sel===l.g.id?'bg-blue-50':'')}>
       <td className="px-2"><span style={{background:l.g.color}} className="inline-block w-2.5 h-2.5 rounded-sm mr-1"/><b>{l.g.code}</b></td>
       <td className="px-2"><input value={l.g.name} onClick={e=>e.stopPropagation()} onChange={e=>setDgs(ds=>ds.map(g=>g.id===l.g.id?{...g,name:e.target.value}:g))} className="w-56 border rounded px-1"/></td>
       <td className="px-2">{l.g.unit}</td><td className="px-2">{l.q}</td>
       <td className="px-2"><input type="number" value={l.g.waste} onClick={e=>e.stopPropagation()} onChange={e=>setDgs(ds=>ds.map(g=>g.id===l.g.id?{...g,waste:+e.target.value}:g))} className="w-14 border rounded px-1"/></td>
       <td className="px-2">{l.billed}</td>
       <td className="px-2"><input type="number" value={l.g.rate} onClick={e=>e.stopPropagation()} onChange={e=>setDgs(ds=>ds.map(g=>g.id===l.g.id?{...g,rate:+e.target.value}:g))} className="w-20 border rounded px-1"/></td>
       <td className="px-2 font-semibold">{fmt(conv(l.amount),currency)}</td><td className="px-2">{l.carbon} kg</td>
       <td className="px-2">{[...new Set(l.g.meas.map(m=>m.source||'2D'))].join('+')||'—'}</td></tr>)}</tbody></table></div>
     <div className="text-right mt-1">Subtotal {fmt(conv(subtotal),currency)} · Prelims {fmt(conv(prelimAmt),currency)} · Contingency {fmt(conv(contAmt),currency)} · GST/VAT {fmt(conv(gstAmt),currency)} · <b>TOTAL {fmt(conv(total),currency)}</b> · {(carbonTotal/1000).toFixed(1)} tCO₂e</div>
    </section>
    {(tab==='Revisions'||view==='overlay')&&<section className="bg-white border rounded mt-2 p-2" aria-label="Revision diff">
     <b>Revision Diff Rev A → Rev B + VO Log</b>
     <table className="w-full mt-1"><thead className="bg-slate-100"><tr>{['Code','Rev A Qty','Rev B Qty','Δ Qty','Δ Cost','Variance'].map(h=><th key={h} className="text-left px-2">{h}</th>)}</tr></thead>
     <tbody>{lines.map(l=>{const a=revA[l.g.code]??l.q,d=r2(l.q-a);return <tr key={l.g.id} className="border-t"><td className="px-2">{l.g.code}</td><td className="px-2">{a}</td><td className="px-2">{l.q}</td><td className="px-2">{d>0?'+':''}{d}</td><td className="px-2">{fmt(conv(r2(d*l.g.rate)),currency)}</td><td className="px-2">{a?r2(d/a*100):0}%</td></tr>})}</tbody></table>
     <div className="mt-2">{voLog.map(v=><div key={v.id}>{v.id}: {v.desc} — {fmt(conv(v.amount),currency)} ({v.status})</div>)}
     <button className={btn} onClick={()=>setVoLog([...voLog,{id:'VO-'+String(voLog.length+1).padStart(2,'0'),desc:'Revision delta logged',amount:r2(lines.reduce((s,l)=>s+(l.q-(revA[l.g.code]??l.q))*l.g.rate,0)),status:'Logged'}])}>+ Log VO from diff</button></div></section>}
    {tab==='Bid Leveling'&&<section className="bg-white border rounded mt-2 p-2" aria-label="Bid leveling">
     <b>Subcontractor Bid Leveling Matrix</b> <span className="text-slate-600">gaps = 0/missing · outlier = &gt;25% above lowest</span>
     <table className="w-full mt-1"><thead className="bg-slate-100"><tr>{['Vendor','Item','Rate','Flag'].map(h=><th key={h} className="text-left px-2">{h}</th>)}</tr></thead>
     <tbody>{bids.map((b,i)=>{const low=Math.min(...bids.filter(x=>x.dg===b.dg&&x.rate>0).map(x=>x.rate));const flag=!b.rate?'⚠ GAP':b.rate>low*1.25?'⚠ OUTLIER':b.rate===low?'★ Lowest':'';return <tr key={i} className="border-t"><td className="px-2">{b.vendor}</td><td className="px-2">{b.dg}</td><td className="px-2"><input type="number" value={b.rate} onChange={e=>setBids(bs=>bs.map((x,j)=>j===i?{...x,rate:+e.target.value}:x))} className="w-24 border rounded px-1"/></td><td className="px-2">{flag}</td></tr>})}</tbody></table>
     <label className={btn+' inline-block mt-2 cursor-pointer'}>Import vendor CSV<input type="file" accept=".csv" className="hidden" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const rows=(await f.text()).trim().split(/\r?\n/).slice(1).map(r=>{const[v,d,rate]=r.split(',');return{vendor:v,dg:d,rate:+rate||0}});setBids(rows);setStatus('Vendor bids imported ✓')}}/></label></section>}
    {tab==='Carbon'&&<section className="bg-white border rounded mt-2 p-2" aria-label="Carbon"><b>Embodied Carbon</b> — total {(carbonTotal/1000).toFixed(1)} tCO₂e
     {lines.map(l=><div key={l.g.id} className="flex gap-2 items-center mt-1"><span className="w-40">{l.g.code} {l.g.name}</span><span className="bg-green-600 h-4 inline-block" style={{width:Math.max(4,l.carbon/Math.max(1,carbonTotal)*400)}}/><span>{l.carbon} kgCO₂e</span></div>)}</section>}
   </main>
   {showProps&&<aside style={{width:propsW}} className="relative shrink-0 bg-white border rounded p-2" aria-label="Dimension group properties">
    <div onPointerDown={startResize('props')} title="Drag to resize Dimension Group Properties" aria-label="Resize Dimension Group Properties"
     className="absolute top-0 left-0 h-full w-2 cursor-col-resize hover:bg-blue-200 rounded-l" style={{touchAction:'none'}}/>
    <div className="flex items-center gap-1"><b className="flex-1">Dimension Group Properties</b>
     <button className={btn} onClick={()=>setShowProps(false)} title="Collapse Dimension Group Properties" aria-label="Collapse Dimension Group Properties">›</button>
     <button className={btn} onClick={()=>setShowProps(false)} title="Close Dimension Group Properties" aria-label="Close Dimension Group Properties">✕</button></div>
    {view==='3d'&&selEl?<div className="mt-2 space-y-2" aria-label="Element edit properties">
     <div className="bg-purple-50 border border-purple-200 rounded p-2"><b className="capitalize">{selEl.type}</b> — Edit Element (Revit-style)<br/>
     <input value={selEl.name} onChange={e=>updateEl(selEl.id,x=>({...x,name:e.target.value}))} className="w-full border rounded px-1 mt-1" aria-label="Element name"/>
     <div className="text-slate-600 mt-1">Source: {selEl.source} · Qty {elementQuantity(selEl).qty} {elementQuantity(selEl).unit} → BOQ live</div></div>
     <b>Move / Position (m, snap 0.05)</b>
     <div className="grid grid-cols-3 gap-1">{(['x','z','y'] as const).map(k=><label key={k}>{k.toUpperCase()}<input type="number" step="0.05" value={selEl[k]||0} onChange={e=>updateEl(selEl.id,x=>({...x,[k]:+e.target.value}))} className="w-full border rounded px-1"/></label>)}</div>
     <div className="flex gap-1 flex-wrap">{([['←',-0.1,0],['→',0.1,0],['↑',0,-0.1],['↓',0,0.1]] as any[]).map(([l,dx,dz])=><button key={l} className={btn} onClick={()=>updateEl(selEl.id,e=>moveEl(e,dx,dz))}>{l} 0.1m</button>)}
      <button className={btn+(modifyTool==='move'?' !bg-blue-600 text-white':'')} onClick={()=>setModifyTool('move')}>Drag in 3D (M)</button></div>
     <b>Resize L × W × H (m)</b>
     <div className="grid grid-cols-3 gap-1">{([['w','Length'],['d','Width'],['h','Height']] as any[]).map(([k,l])=><label key={k}>{l}<input type="number" step="0.05" min="0.02" value={selEl[k]} onChange={e=>updateEl(selEl.id,x=>resizeEl(x,{[k]:+e.target.value}))} className="w-full border rounded px-1"/></label>)}</div>
     <label className="block">Rotation ° <input type="number" step="15" value={selEl.rot||0} onChange={e=>updateEl(selEl.id,x=>({...x,rot:+e.target.value}))} className="w-24 border rounded px-1"/>
      <button className={btn+' ml-1'} onClick={()=>updateEl(selEl.id,e=>rotateEl(e,90))}>+90°</button></label>
     <label className="block">Type <select value={selEl.type} onChange={e=>updateEl(selEl.id,x=>({...x,type:e.target.value}))} className="border rounded">{['wall','slab','floor','door','window','column','beam'].map(t=><option key={t}>{t}</option>)}</select></label>
     <label className="block">Material <input value={selEl.material} onChange={e=>updateEl(selEl.id,x=>({...x,material:e.target.value}))} className="w-full border rounded px-1"/></label>
     <label className="block">Level <select value={selEl.level} onChange={e=>updateEl(selEl.id,x=>({...x,level:e.target.value}))} className="border rounded"><option>Ground</option><option>First</option><option>Second</option><option>Roof</option></select></label>
     <label className="flex gap-2 items-center"><input type="checkbox" checked={!!selEl.verified} onChange={()=>updateEl(selEl.id,x=>({...x,verified:!x.verified}))}/> Verified against 2D plan ✓</label>
     <div className="flex gap-1 flex-wrap">
      <button className={btn} onClick={()=>{const d=duplicateEl(selEl);setModel([...modelEls,d],'Copied');setSelElId(d.id)}}>⧉ Copy</button>
      <button className={btn} onClick={()=>updateEl(selEl.id,e=>mirrorEl(e))}>Mirror</button>
      <button className={btn} onClick={()=>setModel(alignEls(modelEls,[selEl.id],'centerX'),'Aligned')}>Align Centre</button>
      <button className={btn+' !bg-red-600 text-white'} onClick={()=>{setModel(modelEls.filter(e=>e.id!==selEl.id),'Deleted');setSelElId('')}}>🗑 Delete</button></div>
     <div className="text-slate-600">Dimensions: {selEl.w} × {selEl.d} × {selEl.h} m · Grid snap 0.05 m · Undo/Redo in Modify ribbon</div>
    </div>:<div className="mt-2 space-y-2">
     <div><span style={{background:selDG.color}} className="inline-block w-3 h-3 rounded-sm mr-1"/><b>{selDG.code}</b> {selDG.name}</div>
     <label className="block">Unit <select value={selDG.unit} onChange={e=>setDgs(ds=>ds.map(g=>g.id===sel?{...g,unit:e.target.value}:g))} className="border rounded"><option>m</option><option>m²</option><option>m³</option><option>nr</option><option>kg</option></select></label>
     <label className="block">Depth/thickness (m, volume) <input type="number" step="0.01" value={selDG.depth} onChange={e=>setDgs(ds=>ds.map(g=>g.id===sel?{...g,depth:+e.target.value}:g))} className="w-20 border rounded px-1"/></label>
     <div>Group total: <b>{dgQty(selDG)} {selDG.unit}</b></div>
     <b>Measurements</b>
     {selDG.meas.map(m=><div key={m.id} className="flex justify-between gap-1 border-t py-1"><span>{m.sign<0?'−':'+'} {m.label}<br/><span className="text-slate-500">{m.drawing} Rev {m.rev} · {m.source||'2D'}</span></span><span>{m.qty}<button className="ml-1 text-red-600" aria-label="Delete measurement" onClick={()=>setDgs(ds=>ds.map(g=>g.id===sel?{...g,meas:g.meas.filter(x=>x.id!==m.id)}:g))}>✕</button></span></div>)}
     <button className={btn+' w-full'} onClick={()=>setModal('rate')}>Rate Analysis / Build-Up</button>
     <button className={btn+' w-full'} onClick={()=>{setView('3d')}}>Open 3D IFC Viewer</button>
     <div className="text-slate-600">Audit: source 2D/3D/manual, drawing, rev, QS sign-off required for AI/IFC quantities.</div>
    </div>}
   </aside>}
   {!showProps&&<button onClick={()=>setShowProps(true)} title="Open Dimension Group Properties" aria-label="Open Dimension Group Properties"
     className="shrink-0 w-8 self-stretch bg-white border rounded font-semibold hover:bg-blue-50" style={{writingMode:'vertical-rl'}}>‹ ▦ Properties</button>}
  </div>
  <footer className="sticky bottom-0 bg-slate-900 text-white px-3 py-2 flex gap-2 items-center">
   <label>Command:</label><input value={cmd} onChange={e=>setCmd(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')runCmd(cmd);if(e.key==='Escape')runCmd('ESC')}} placeholder="L PL REC AA DI CO E DIM ZE Esc — Enter" className="flex-1 text-black rounded px-2 py-1"/>
   <span>{status}</span>
  </footer>
  {modal==='rate'&&<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-label="Rate build-up">
   <div className="bg-white rounded p-4 w-[420px] max-w-[92vw]"><b>Rate Analysis — {selDG.code} {selDG.name}</b>
    {(['material','labour','plant','subcontract','overhead','profit'] as const).map(k=><label key={k} className="flex justify-between mt-2 capitalize">{k}{k==='overhead'||k==='profit'?' %':''}<input type="number" value={(rateParts as any)[k]} onChange={e=>setRateParts({...rateParts,[k]:+e.target.value})} className="w-28 border rounded px-1"/></label>)}
    <p className="mt-3">Built-up rate: <b>{fmt(r2((rateParts.material+rateParts.labour+rateParts.plant+rateParts.subcontract)*(1+rateParts.overhead/100)*(1+rateParts.profit/100)))}</b> / {selDG.unit}</p>
    <div className="flex gap-2 mt-3"><button className={btn+' !bg-blue-600 text-white'} onClick={()=>{const r=r2((rateParts.material+rateParts.labour+rateParts.plant+rateParts.subcontract)*(1+rateParts.overhead/100)*(1+rateParts.profit/100));setDgs(ds=>ds.map(g=>g.id===sel?{...g,rate:r}:g));setModal('');setStatus(`Rate build-up applied to ${selDG.code}: ${fmt(r)}`)}}>Apply to BOQ</button>
    <button className={btn} onClick={()=>setModal('')}>Close</button></div></div></div>}
 </div>;
}
