'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
type Tool='select'|'pan'|'calibrate'|'linear'|'area'|'perimeter'|'count'|'volume';
type DG={id:string;code:string;name:string;color:string;unit:string;rate:number;waste:number;ef:number;depth:number;meas:{id:string;label:string;qty:number;sign:number;drawing:string;rev:string}[]};
const COLORS=['#e11d48','#2563eb','#16a34a','#f59e0b','#9333ea','#0891b2','#db2777','#65a30d'];
const seedDG:DG[]=[
{id:'dg1',code:'DG01',name:'Brickwork 230mm external walls',color:COLORS[0],unit:'m³',rate:6800,waste:5,ef:180,depth:.23,meas:[{id:'m1',label:'North wall 12.0×3.0×0.23',qty:8.28,sign:1,drawing:'A-101',rev:'B'},{id:'m2',label:'South wall',qty:8.28,sign:1,drawing:'A-101',rev:'B'},{id:'m3',label:'East+West walls',qty:11.04,sign:1,drawing:'A-101',rev:'B'},{id:'m4',label:'Less openings',qty:3.1,sign:-1,drawing:'A-101',rev:'B'}]},
{id:'dg2',code:'DG02',name:'RCC M25 slab 150mm',color:COLORS[1],unit:'m³',rate:9200,waste:3,ef:320,depth:.15,meas:[{id:'m5',label:'Slab 96m² × 0.15',qty:14.4,sign:1,drawing:'S-201',rev:'B'},{id:'m6',label:'Less stair void',qty:1.2,sign:-1,drawing:'S-201',rev:'B'}]},
{id:'dg3',code:'DG03',name:'Floor tiling 600×600',color:COLORS[2],unit:'m²',rate:1450,waste:10,ef:28,depth:0,meas:[{id:'m7',label:'Living+bedrooms',qty:78.5,sign:1,drawing:'A-101',rev:'B'},{id:'m8',label:'Kitchen',qty:12.4,sign:1,drawing:'A-101',rev:'B'}]},
{id:'dg4',code:'DG04',name:'Doors D1 900×2100',color:COLORS[3],unit:'nr',rate:18500,waste:0,ef:45,depth:0,meas:[{id:'m9',label:'Count D1',qty:6,sign:1,drawing:'A-102',rev:'B'}]},
{id:'dg5',code:'DG05',name:'Windows W1 aluminium',color:COLORS[4],unit:'nr',rate:14200,waste:0,ef:60,depth:0,meas:[{id:'m10',label:'Count W1',qty:8,sign:1,drawing:'A-102',rev:'B'}]},
{id:'dg6',code:'DG06',name:'Internal plaster 12mm',color:COLORS[5],unit:'m²',rate:320,waste:5,ef:6,depth:0,meas:[{id:'m11',label:'Plaster both sides',qty:214,sign:1,drawing:'A-101',rev:'B'},{id:'m12',label:'Less openings',qty:18,sign:-1,drawing:'A-101',rev:'B'}]}];
const drawings=[{id:'A-101',name:'A-101 Ground Floor Plan',rev:'B',type:'PDF'},{id:'A-102',name:'A-102 Door/Window Schedule',rev:'B',type:'PDF'},{id:'S-201',name:'S-201 Slab Layout',rev:'B',type:'DXF'},{id:'M-301',name:'Model.ifc — 3D',rev:'B',type:'IFC'}];
const fmt=(n:number,c='INR')=>new Intl.NumberFormat(c==='INR'?'en-IN':'en-US',{style:'currency',currency:c,maximumFractionDigits:0}).format(n);
const r2=(n:number)=>Math.round(n*100)/100;
export default function Page(){
 const [tab,setTab]=useState('Takeoff');const [tool,setTool]=useState<Tool>('area');
 const [dgs,setDgs]=useState<DG[]>(seedDG);const [sel,setSel]=useState('dg1');
 const [pts,setPts]=useState<[number,number][]>([]);
 const [marks,setMarks]=useState([{x:180,y:120,dg:'dg4',label:'D1'},{x:520,y:120,dg:'dg5',label:'W1'},{x:620,y:300,dg:'dg5',label:'W1'}]);
 const [scale,setScale]=useState(0.025);const [calKnown,setCalKnown]=useState(12);
 const [currency,setCurrency]=useState<'INR'|'SAR'>('INR');const [fx,setFx]=useState(0.045);
 const [gst,setGst]=useState(18);const [prelims,setPrelims]=useState(5);const [cont,setCont]=useState(10);
 const [cmd,setCmd]=useState('');const [cmdLog,setCmdLog]=useState('Type L, PL, REC, AA, DI, CO, E, DIM, ZE, Esc — Enter');
 const [modal,setModal]=useState(false);const [saved,setSaved]=useState('');
 const [zoom,setZoom]=useState(1);const [pan,setPan]=useState([0,0]);const drag=useRef<any>(null);
 const [img,setImg]=useState<string|null>(null);const [drawing,setDrawing]=useState('A-101');
 const [rp,setRp]=useState({material:4200,labour:1800,plant:300,sub:0,oh:10,profit:10});
 const conv=(n:number)=>currency==='INR'?n:n*fx;
 const lines=useMemo(()=>dgs.map(d=>{const qty=r2(d.meas.reduce((s,m)=>s+m.sign*m.qty,0)*(1+d.waste/100));return{...d,qty,amount:r2(qty*d.rate),carbon:r2(qty*d.ef)}}),[dgs]);
 const sub=lines.reduce((s,l)=>s+l.amount,0),pre=sub*prelims/100,con=(sub+pre)*cont/100,taxable=sub+pre+con,tax=taxable*gst/100,total=taxable+tax,carbon=lines.reduce((s,l)=>s+l.carbon,0);
 const active=dgs.find(d=>d.id===sel)||dgs[0];
 useEffect(()=>{try{const s=localStorage.getItem('yorkinfra-qs-v2');if(s){const j=JSON.parse(s);if(j.dgs?.length)setDgs(j.dgs)}}catch{}},[]);
 function save(){localStorage.setItem('yorkinfra-qs-v2',JSON.stringify({dgs,currency,gst}));setSaved('Saved locally '+new Date().toLocaleTimeString())}
 function addMeas(qty:number,label:string,sign=1){setDgs(ds=>ds.map(d=>d.id===sel?{...d,meas:[...d.meas,{id:Date.now()+'',label,qty:r2(qty),sign,drawing,rev:'B'}]}:d))}
 function polyArea(p:[number,number][]){let a=0;p.forEach((q,i)=>{const n=p[(i+1)%p.length];a+=q[0]*n[1]-n[0]*q[1]});return Math.abs(a/2)*scale*scale}
 function polyLen(p:[number,number][],closed=false){let l=0;for(let i=0;i<(closed?p.length:p.length-1);i++){const a=p[i],b=p[(i+1)%p.length];l+=Math.hypot(b[0]-a[0],b[1]-a[1])}return l*scale}
 function finish(){if(pts.length<2)return;
  if(tool==='linear')addMeas(polyLen(pts),`Linear ${polyLen(pts).toFixed(2)}m`);
  else if(tool==='perimeter')addMeas(polyLen(pts,true),`Perimeter ${polyLen(pts,true).toFixed(2)}m`);
  else if(tool==='area')addMeas(polyArea(pts),`Area ${polyArea(pts).toFixed(2)}m²`);
  else if(tool==='volume')addMeas(polyArea(pts)*(active.depth||.15),`Volume ${polyArea(pts).toFixed(2)}m² × ${active.depth||.15}m`);
  setPts([])}
 function onCanvas(e:any){if(drag.current?.moved)return;const rect=e.currentTarget.getBoundingClientRect();
  // map screen to svg coords approx (viewBox 900x520)
  const x=((e.clientX-rect.left-pan[0])/zoom)*(900/rect.width),y=((e.clientY-rect.top-pan[1])/zoom)*(520/rect.height);
  if(tool==='pan'||tool==='select')return;
  if(tool==='count'){setMarks(m=>[...m,{x,y,dg:sel,label:active.code.slice(2)}]);addMeas(1,'Count +1');return}
  const np:[number,number][]=[...pts,[x,y]];setPts(np);
  if(tool==='calibrate'&&np.length===2){const px=Math.hypot(np[1][0]-np[0][0],np[1][1]-np[0][1]);if(px){setScale(calKnown/px);setCmdLog(`Calibrated ${px.toFixed(0)} units = ${calKnown}m`)}setPts([])}}
 function runCmd(){const c=cmd.trim().toUpperCase();setCmd('');const map:any={L:'linear',PL:'perimeter',REC:'area',AA:'area',DI:'linear',C:'count',DIM:'linear',O:'perimeter',TR:'select',EX:'linear',M:'pan',MI:'select',RO:'select',SC:'calibrate',H:'area',LA:'select',UN:'calibrate'};
  if(c==='ESC'){setPts([]);setTool('select');setCmdLog('Cancelled')}
  else if(c==='ZE'){setZoom(1);setPan([0,0]);setCmdLog('Zoom extents')}
  else if(c==='E'){setDgs(ds=>ds.map(d=>d.id===sel?{...d,meas:d.meas.slice(0,-1)}:d));setCmdLog('Erased last measurement '+active.code)}
  else if(c==='CO'){const id='dg'+Date.now();setDgs(ds=>[...ds,{...active,id,code:'DG'+String(ds.length+1).padStart(2,'0'),name:active.name+' (copy)'}]);setCmdLog('Copied '+active.code)}
  else if(map[c]){setTool(map[c]);setCmdLog(c+' → '+map[c]+'. Click points, double-click/Finish.')}
  else setCmdLog('Unknown '+c+' — L PL REC AA DI CO E ZE DIM Esc')}
 function dl(name:string,content:string,type='text/csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click()}
 function exportCSV(){dl('YorkInfra-QS-BOQ.csv','Code,Description,Unit,Qty,Rate,Amount,Carbon\n'+lines.map(l=>[l.code,`"${l.name}"`,l.unit,l.qty,l.rate,l.amount,l.carbon].join(',')).join('\n')+`\n,,,,Subtotal,${r2(sub)}\n,,,,Total incl GST,${r2(total)}`)}
 const rb=(label:string,fn:()=>void,on=false)=><button key={label} onClick={fn} className={`px-2 py-1 rounded text-[11px] whitespace-pre-line leading-tight text-center ${on?'bg-blue-600 text-white':'hover:bg-slate-200'}`}>{label}</button>;
 const builtRate=r2((rp.material+rp.labour+rp.plant+rp.sub)*(1+rp.oh/100)*(1+rp.profit/100));
 return <div className="h-screen flex flex-col bg-slate-300 overflow-hidden" style={{fontFamily:'Segoe UI,system-ui,sans-serif'}}>
  <div className="bg-[#0f2a44] text-white flex items-center gap-3 px-3 py-1.5 text-sm">
   <div className="font-bold">YorkInfra <span className="text-sky-300">QS</span></div>
   <div className="text-slate-300 text-xs hidden md:block">Sample Residence + Commercial — Hyderabad · YI-2026-001 · Rev B</div>
   <div className="ml-auto flex items-center gap-2 text-xs">
    <select value={currency} onChange={e=>setCurrency(e.target.value as any)} className="text-slate-900 rounded px-1 py-0.5"><option>INR</option><option>SAR</option></select>
    {currency==='SAR'&&<label>SAR/₹ <input type="number" step="0.001" value={fx} onChange={e=>setFx(+e.target.value)} className="w-16 text-slate-900 rounded px-1"/></label>}
    <span className="bg-emerald-600 px-2 py-0.5 rounded font-semibold">{fmt(conv(total),currency)}</span>
    <button onClick={save} className="bg-sky-600 px-2 py-0.5 rounded">💾 Save</button></div></div>
  <div className="bg-slate-100 border-b border-slate-400">
   <div className="flex gap-1 px-2 pt-1 text-xs overflow-x-auto">{['File','Takeoff','Dimension Groups','Workbook','Revisions','Bid Leveling','Carbon'].map(t=><button key={t} onClick={()=>setTab(t)} className={`px-3 py-1 rounded-t whitespace-nowrap ${tab===t?'bg-white border border-b-white border-slate-400 font-semibold text-blue-800':'hover:bg-slate-200'}`}>{t}</button>)}</div>
   <div className="bg-white border-t border-slate-300 px-2 py-1.5 flex flex-wrap gap-x-4 gap-y-1 items-start">
    <div className="flex gap-1 border-r pr-3">{rb('📂 Open\nDrawing',()=>document.getElementById('fileup')?.click())}{rb('💾 Save\nLocal',save)}{rb('⬇ Export\nCSV/Excel',exportCSV)}{rb('🖨 Print\nPDF',()=>window.print())}
     <input id="fileup" type="file" accept=".pdf,.png,.jpg,.jpeg,.dxf,.ifc" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(f.type.startsWith('image'))setImg(URL.createObjectURL(f));setCmdLog('Imported '+f.name+' — calibrate, then measure.')}}/></div>
    <div className="flex gap-1 border-r pr-3">{(['select','pan','calibrate','linear','area','perimeter','count','volume'] as Tool[]).map(t=>rb({select:'↖\nSelect',pan:'✋\nPan',calibrate:'📐\nCalibrate',linear:'📏\nLinear',area:'⬛\nArea',perimeter:'⬡\nPerimeter',count:'⊕\nCount',volume:'🧊\nVolume'}[t],()=>setTool(t),tool===t))}</div>
    <div className="flex gap-1 border-r pr-3">{rb('✔ Finish\nMeasure',finish)}{rb('↩ Undo\nPoint',()=>setPts(pts.slice(0,-1)))}{rb('⊖ Void\nDeduct',()=>{if(pts.length>2)addMeas(polyArea(pts),'Void deduction',-1);setPts([])})}{rb('🔍 Zoom\nExtents',()=>{setZoom(1);setPan([0,0])})}</div>
    <div className="flex gap-1">{rb('₹ Rate\nBuild-Up',()=>setModal(true))}{rb('⇄ Revision\nDiff',()=>setTab('Revisions'))}{rb('⚖ Bid\nLeveling',()=>setTab('Bid Leveling'))}</div>
    <div className="ml-auto text-[11px] text-slate-600">Scale <b>{scale.toFixed(4)} m/unit</b> · Known <input type="number" value={calKnown} onChange={e=>setCalKnown(+e.target.value)} className="w-14 border rounded px-1"/> m · Zoom {(zoom*100).toFixed(0)}%</div>
   </div></div>
  <div className="flex-1 flex min-h-0">
   <aside className="w-52 shrink-0 bg-slate-100 border-r border-slate-400 text-xs overflow-auto hidden lg:flex flex-col">
    <div className="bg-slate-200 font-semibold px-2 py-1 border-b">Project Explorer</div>
    <div className="p-2 space-y-0.5"><div>▾ 🏗 <b>YI-2026-001</b></div><div className="ml-3">▾ 📐 Drawings / Models</div>
     {drawings.map(d=><button key={d.id} onClick={()=>setDrawing(d.id)} className={`ml-6 block w-full text-left px-1 rounded ${drawing===d.id?'bg-blue-200 font-semibold':''}`}>{d.type==='IFC'?'🧊':'📄'} {d.name} <span className="text-slate-500">Rev {d.rev}</span></button>)}
     <div className="ml-3 pt-1">▾ 🎨 Dimension Groups</div>
     {dgs.map(d=><button key={d.id} onClick={()=>{setSel(d.id);setTab('Takeoff')}} className={`ml-6 flex w-full items-center gap-1 px-1 rounded text-left ${sel===d.id?'bg-blue-200 font-semibold':''}`}><span className="w-3 h-3 shrink-0" style={{background:d.color}}></span>{d.code} {d.name}</button>)}
     <button className="ml-6 text-blue-700" onClick={()=>{const id='dg'+Date.now();setDgs([...dgs,{id,code:'DG'+String(dgs.length+1).padStart(2,'0'),name:'New dimension group',color:COLORS[dgs.length%8],unit:'m²',rate:1000,waste:5,ef:10,depth:.15,meas:[]}]);setSel(id)}}>+ New Dimension Group</button>
     <div className="ml-3 pt-1">▾ 📊 Workbook</div><div className="ml-6">BOQ — DSR/CPWD · NRM2</div><div className="ml-6">Rate Library</div>
     <div className="ml-3 pt-1">▾ ⇄ Revisions</div><div className="ml-6">Rev A → Rev B</div></div>
    <div className="mt-auto p-2 bg-amber-50 border-t text-[11px]">Estimate only. AI quantities need QS sign-off. Totals = deterministic code, never LLM.</div>
   </aside>
   <section className="flex-1 flex flex-col min-w-0">
    {tab==='Revisions'?<div className="flex-1 bg-white p-4 overflow-auto"><h2 className="font-bold">Revision Comparison Rev A → Rev B (overlay + diff)</h2><table className="w-full text-xs mt-2"><thead className="bg-slate-200"><tr>{['Code','Item','Rev A','Rev B','Δ Qty','Δ Cost','Variance'].map(h=><th key={h} className="p-1 text-left border">{h}</th>)}</tr></thead><tbody>{lines.map((l,i)=>{const a=r2(l.qty*(i%2?.92:1.05));return<tr key={l.id} className="border"><td className="p-1">{l.code}</td><td>{l.name}</td><td>{a} {l.unit}</td><td>{l.qty} {l.unit}</td><td className={l.qty-a>=0?'text-red-600':'text-green-600'}>{r2(l.qty-a)}</td><td>{fmt(conv((l.qty-a)*l.rate),currency)}</td><td>{a?r2((l.qty-a)/a*100):0}%</td></tr>})}</tbody></table><p className="text-xs mt-2">VO log: VO-01 stair void · VO-02 window count change.</p></div>
    :tab==='Bid Leveling'?<div className="flex-1 bg-white p-4 overflow-auto"><h2 className="font-bold">Subcontractor Bid Leveling</h2><table className="w-full text-xs mt-2"><thead className="bg-slate-200"><tr>{['Item','BOQ','Vendor A','Vendor B','Vendor C','Flag'].map(h=><th key={h} className="p-1 border text-left">{h}</th>)}</tr></thead><tbody>{lines.map((l,i)=><tr key={l.id} className="border"><td className="p-1">{l.code} {l.name}</td><td>{fmt(conv(l.amount),currency)}</td><td>{fmt(conv(l.amount*1.03),currency)}</td><td>{fmt(conv(l.amount*(i===1?.78:.97)),currency)}</td><td>{i===3?'— excluded':fmt(conv(l.amount*1.08),currency)}</td><td>{i===1?'⚠ outlier low':i===3?'⚠ gap':'✓'}</td></tr>)}</tbody></table></div>
    :tab==='Carbon'?<div className="flex-1 bg-white p-4 overflow-auto"><h2 className="font-bold">Embodied Carbon {(carbon/1000).toFixed(1)} tCO₂e</h2>{lines.map(l=><div key={l.id} className="flex items-center gap-2 text-xs my-1"><span className="w-64 truncate">{l.code} {l.name}</span><div className="h-4 bg-emerald-500" style={{width:Math.max(4,l.carbon/carbon*480)}}></div>{l.carbon.toLocaleString()} kgCO₂e</div>)}</div>
    :<>
     <div className="flex bg-slate-200 text-xs border-b border-slate-400 overflow-x-auto">{drawings.map(d=><button key={d.id} onClick={()=>setDrawing(d.id)} className={`px-3 py-1 border-r whitespace-nowrap ${drawing===d.id?'bg-white font-semibold':''}`}>{d.id} Rev {d.rev}</button>)}<span className="ml-auto px-2 py-1 whitespace-nowrap">Tool <b>{tool}</b> · <b style={{color:active.color}}>{active.code}</b> · click plan, double-click finish</span></div>
     <div className="flex-1 relative bg-[#ddd] overflow-hidden cursor-crosshair select-none min-h-[220px]"
       onWheel={e=>setZoom(z=>Math.min(3,Math.max(.4,z*(e.deltaY<0?1.1:.9))))}
       onMouseDown={e=>{drag.current={x:e.clientX,y:e.clientY,pan:[...pan],moved:false}}}
       onMouseMove={e=>{if(drag.current&&(tool==='pan'||e.buttons===4||e.buttons===2)){setPan([drag.current.pan[0]+e.clientX-drag.current.x,drag.current.pan[1]+e.clientY-drag.current.y]);drag.current.moved=true}}}
       onMouseUp={()=>setTimeout(()=>drag.current=null,0)} onClick={onCanvas} onDoubleClick={finish}>
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 900 520" preserveAspectRatio="none" style={{transform:`translate(${pan[0]}px,${pan[1]}px) scale(${zoom})`,transformOrigin:'0 0'}}>
       <rect width="900" height="520" fill="#f7f7f2"/>
       {img?<image href={img} x="40" y="30" width="820" height="450" preserveAspectRatio="xMidYMid meet"/>:<>
        <rect x="120" y="70" width="560" height="340" fill={dgs[0].color} opacity=".07"/>
        <rect x="120" y="70" width="220" height="190" fill={dgs[2].color} opacity=".16"/>
        <rect x="340" y="70" width="340" height="80" fill={dgs[1].color} opacity=".12"/>
        <g stroke="#111" fill="none" strokeWidth="3"><rect x="120" y="70" width="560" height="340"/></g>
        <g stroke="#111" fill="none" strokeWidth="1.5"><line x1="340" y1="70" x2="340" y2="260"/><line x1="120" y1="260" x2="500" y2="260"/><line x1="500" y1="260" x2="500" y2="410"/><line x1="500" y1="150" x2="680" y2="150"/></g>
        <g fill="#fff" stroke="#111"><rect x="210" y="64" width="70" height="12"/><rect x="520" y="64" width="80" height="12"/><rect x="114" y="300" width="12" height="70"/></g>
        <g fontSize="16" fill="#333"><text x="185" y="165">LIVING</text><text x="190" y="188" fontSize="11">5.50 × 4.75 m</text><text x="415" y="108">BEDROOM 1</text><text x="540" y="235">KITCHEN</text><text x="195" y="340">BEDROOM 2</text><text x="545" y="345">BATH</text></g>
        <g stroke="#2563eb" fill="#2563eb" fontSize="12"><line x1="120" y1="45" x2="680" y2="45"/><text x="360" y="38">12.00 m calibration</text><line x1="95" y1="70" x2="95" y2="410"/><text x="45" y="245">8.50 m</text></g></>}
       {marks.map((m,i)=>{const d=dgs.find(x=>x.id===m.dg);return<g key={i}><circle cx={m.x} cy={m.y} r="12" fill={d?.color||'#000'} opacity=".9"/><text x={m.x-7} y={m.y+4} fontSize="10" fill="#fff" fontWeight="bold">{m.label}</text></g>})}
       {pts.length>0&&<g><polyline points={pts.map(p=>p.join(',')).join(' ')} fill={active.color} fillOpacity=".25" stroke={active.color} strokeWidth="2.5"/>{pts.map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r="4" fill={active.color}/>)}</g>}
      </svg>
      <div className="absolute bottom-2 left-2 bg-white/90 border text-[11px] px-2 py-1 rounded">Pan tool / hold-drag · wheel zoom · {pts.length} pts{pts.length>2&&tool==='area'?` · ${polyArea(pts).toFixed(2)} m²`:pts.length>1?` · ${polyLen(pts).toFixed(2)} m`:''}</div>
     </div></>}
    <div className="h-60 shrink-0 bg-white border-t-2 border-slate-500 flex flex-col">
     <div className="flex flex-wrap items-center gap-2 bg-slate-200 px-2 py-1 text-xs font-semibold">📊 Workbook — Live-Linked BOQ <span className="font-normal text-slate-600">qty from Dimension Groups</span>
      <span className="ml-auto font-normal">Prelims <input type="number" value={prelims} onChange={e=>setPrelims(+e.target.value)} className="w-12 border rounded"/>% Cont. <input type="number" value={cont} onChange={e=>setCont(+e.target.value)} className="w-12 border rounded"/>% GST/VAT <input type="number" value={gst} onChange={e=>setGst(+e.target.value)} className="w-12 border rounded"/>%</span></div>
     <div className="overflow-auto flex-1"><table className="w-full text-xs">
      <thead className="bg-[#0f2a44] text-white sticky top-0"><tr>{['','Code','Description','Unit','Qty linked','Waste%','Rate ₹','Amount','Carbon','Source'].map(h=><th key={h} className="p-1 text-left">{h}</th>)}</tr></thead>
      <tbody>{lines.map(l=><tr key={l.id} onClick={()=>setSel(l.id)} className={`border-b cursor-pointer ${sel===l.id?'bg-blue-100':'hover:bg-slate-50'}`}>
       <td className="p-1"><span className="inline-block w-3 h-3" style={{background:l.color}}></span></td><td className="font-semibold">{l.code}</td>
       <td><input value={l.name} onChange={e=>setDgs(ds=>ds.map(d=>d.id===l.id?{...d,name:e.target.value}:d))} className="w-full bg-transparent min-w-[180px]"/></td>
       <td>{l.unit}</td><td className="font-semibold">{l.qty.toLocaleString('en-IN')}</td>
       <td><input type="number" value={l.waste} onChange={e=>setDgs(ds=>ds.map(d=>d.id===l.id?{...d,waste:+e.target.value}:d))} className="w-14 border rounded px-1"/></td>
       <td><input type="number" value={l.rate} onChange={e=>setDgs(ds=>ds.map(d=>d.id===l.id?{...d,rate:+e.target.value}:d))} className="w-20 border rounded px-1"/></td>
       <td className="font-semibold">{fmt(conv(l.amount),currency)}</td><td>{l.carbon.toLocaleString()} kg</td><td className="text-slate-500">{l.meas.length} meas · Rev B</td></tr>)}</tbody></table></div>
     <div className="flex flex-wrap gap-x-4 px-2 py-1 bg-slate-100 border-t text-xs"><span>Subtotal <b>{fmt(conv(sub),currency)}</b></span><span>Prelims <b>{fmt(conv(pre),currency)}</b></span><span>Contingency <b>{fmt(conv(con),currency)}</b></span><span>GST <b>{fmt(conv(tax),currency)}</b></span><span>TOTAL <b className="text-blue-800 text-sm">{fmt(conv(total),currency)}</b></span><span className="ml-auto">🌱 {(carbon/1000).toFixed(1)} tCO₂e {saved}</span></div>
    </div>
    <div className="bg-[#111827] text-emerald-300 flex items-center gap-2 px-2 py-1 text-xs font-mono"><span>›</span>
     <input value={cmd} onChange={e=>setCmd(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')runCmd();if(e.key==='Escape'){setPts([]);setTool('select')}}} placeholder="Command: L PL REC AA DI CO E DIM ZE Esc" className="bg-transparent outline-none w-64 placeholder:text-slate-500"/>
     <span className="text-slate-400 truncate">{cmdLog}</span></div>
   </section>
   <aside className="w-56 shrink-0 bg-slate-100 border-l border-slate-400 text-xs overflow-auto hidden xl:block">
    <div className="bg-slate-200 font-semibold px-2 py-1 border-b">Dimension Group</div>
    <div className="p-2 space-y-2">
     <div className="flex items-center gap-2"><span className="w-4 h-4" style={{background:active.color}}></span><b>{active.code}</b></div>
     <input value={active.name} onChange={e=>setDgs(ds=>ds.map(d=>d.id===sel?{...d,name:e.target.value}:d))} className="w-full border rounded px-1 py-1"/>
     <label className="block">Unit <select value={active.unit} onChange={e=>setDgs(ds=>ds.map(d=>d.id===sel?{...d,unit:e.target.value}:d))} className="border rounded"><option>m²</option><option>m³</option><option>m</option><option>nr</option><option>kg</option></select></label>
     <label className="block">Depth (volume) <input type="number" step="0.01" value={active.depth} onChange={e=>setDgs(ds=>ds.map(d=>d.id===sel?{...d,depth:+e.target.value}:d))} className="w-20 border rounded px-1"/> m</label>
     <button onClick={()=>setModal(true)} className="bg-blue-700 text-white px-2 py-1 rounded w-full">Rate Build-Up…</button>
     <div className="font-semibold">Measurements ({active.meas.length})</div>
     {active.meas.map(m=><div key={m.id} className="flex justify-between gap-1 bg-white border rounded px-1 py-0.5"><span className="truncate">{m.sign<0?'− ':''}{m.label}</span><b>{m.sign*m.qty}</b></div>)}
     <div className="flex justify-between border-t pt-1"><span>Total</span><b>{r2(active.meas.reduce((s,m)=>s+m.sign*m.qty,0))} {active.unit}</b></div>
     <button onClick={exportCSV} className="bg-slate-700 text-white px-2 py-1 rounded w-full">Export BOQ CSV/Excel</button>
     <button onClick={()=>dl('YorkInfra-QS-backup.json',JSON.stringify({dgs,total,carbon},null,2),'application/json')} className="bg-slate-500 text-white px-2 py-1 rounded w-full">JSON Backup</button>
    </div></aside>
  </div>
  {modal&&<div className="fixed inset-0 bg-black/50 grid place-items-center z-50" onClick={()=>setModal(false)}><div className="bg-white rounded shadow-xl w-96 max-w-[92vw] p-4 text-sm" onClick={e=>e.stopPropagation()}>
   <h3 className="font-bold">Rate Build-Up — {active.code}</h3>
   {(['material','labour','plant','sub','oh','profit'] as const).map(k=><label key={k} className="flex justify-between my-1 capitalize">{k==='oh'?'Overhead %':k==='profit'?'Profit %':k==='sub'?'Subcontract':k}<input type="number" value={rp[k]} onChange={e=>setRp({...rp,[k]:+e.target.value})} className="border rounded w-28 px-1"/></label>)}
   <p className="font-semibold mt-2">Built-up: {fmt(builtRate)} / {active.unit}</p>
   <div className="flex gap-2 mt-3"><button className="bg-blue-700 text-white px-3 py-1 rounded" onClick={()=>{setDgs(ds=>ds.map(d=>d.id===sel?{...d,rate:builtRate}:d));setModal(false)}}>Apply</button><button className="border px-3 py-1 rounded" onClick={()=>setModal(false)}>Cancel</button></div>
  </div></div>}
 </div>}
