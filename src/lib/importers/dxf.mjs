// Basic ASCII DXF parser: LINE, LWPOLYLINE, CIRCLE, TEXT. Deterministic, no deps.
export function parseDxf(text){
 const lines=text.split(/\r?\n/).map(s=>s.trim()); const entities=[]; let cur=null;
 for(let i=0;i<lines.length-1;i+=2){const code=lines[i],val=lines[i+1];
  if(code==='0'){if(cur)entities.push(cur);cur=['LINE','LWPOLYLINE','CIRCLE','TEXT','ARC'].includes(val)?{type:val,points:[],texts:[]}:null;continue}
  if(!cur)continue;
  if(code==='8')cur.layer=val;
  if(code==='10')cur._x=parseFloat(val);
  if(code==='20'&&cur._x!==undefined){cur.points.push([cur._x,parseFloat(val)]);delete cur._x}
  if(code==='11')cur._x2=parseFloat(val);
  if(code==='21'&&cur._x2!==undefined){cur.points.push([cur._x2,parseFloat(val)]);delete cur._x2}
  if(code==='40')cur.radius=parseFloat(val);
  if(code==='1')cur.texts.push(val);
 }
 if(cur)entities.push(cur); return entities;
}
export function dxfSummary(entities){const by={};for(const e of entities)by[e.type]=(by[e.type]||0)+1;return by}
