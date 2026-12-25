'use client'; import {useState} from 'react'; import {boq} from '@/lib/seed';
export default function Page(){const[drawer,setDrawer]=useState(false);const[modal,setModal]=useState(false);
const sub=boq.reduce((s,x)=>s+x.qty*x.rate,0);
return <main className='p-4 grid gap-4'><header className='flex justify-between'><h1 className='text-2xl font-bold'>YorkInfra QS</h1><div><button onClick={()=>setDrawer(!drawer)}>Revision Diff</button> <button onClick={()=>setModal(!modal)}>Rate Build-Up</button></div></header>
<p className='text-amber-700'>Estimate only. AI-assisted quantities need QS human sign-off. Deterministic engine computes totals.</p>
<section className='grid md:grid-cols-2 gap-4'><div className='border p-3'><h2>2D/3D Takeoff Viewer</h2><p>Upload PDF/DXF/IFC, calibrate scale, linear/area/count/perimeter/slope, voids, colour markup layers linked to BOQ rows.</p><div className='h-64 bg-slate-100 grid place-items-center'>Canvas / IFC viewer shell</div></div>
<div className='border p-3 overflow-auto'><h2>Live BOQ Workbook</h2><table className='w-full text-sm'><thead><tr><th>Code</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th><th>Source</th></tr></thead><tbody>{boq.map(x=><tr key={x.code}><td>{x.code}</td><td>{x.desc}</td><td>{x.qty} {x.unit}</td><td>₹{x.rate}</td><td>₹{(x.qty*x.rate).toLocaleString('en-IN')}</td><td>{x.source} Rev {x.rev} {x.confidence}</td></tr>)}</tbody></table><p>Subtotal ₹{sub.toLocaleString('en-IN')} + GST 18% = ₹{(sub*1.18).toLocaleString('en-IN')}</p><p>Carbon {boq.reduce((s,x)=>s+x.qty*x.ef,0)} kgCO2e</p></div></section>
{drawer&&<aside className='border p-3'><h2>Revision Diff Drawer Rev A → B</h2><p>Added / deleted / modified, delta cost, variance %, VO log.</p></aside>}
{modal&&<div className='border p-3'><h2>Rate Build-Up Modal</h2><p>Material + Labour + Plant + Subcontract + Overhead/Profit + GST</p></div>}
<section className='border p-3'><h2>Bid Leveling Matrix</h2><p>Import CSV/XLSX vendor quotes, normalise units, highlight gaps/exclusions/outliers.</p></section>
</main>}
