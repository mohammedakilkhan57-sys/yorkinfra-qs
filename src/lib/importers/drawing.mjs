// PDF/image drawing register. PDF pages render in browser (pdf.js to wire);
// markup coordinates are stored normalized 0..1 so calibration survives zoom.
export function registerDrawing({name,type,rev='A',pages=1}){const kind=/pdf$/i.test(type)||/\.pdf$/i.test(name)?'pdf':/dxf$/i.test(name)?'dxf':'image';return{id:`dwg-${name}-${rev}`,name,kind,rev,pages,scale:null,markups:[]}}
export function setCalibration(drawing,measured,knownReal,unit='m'){if(!measured)throw new Error('measured > 0 required');return{...drawing,scale:{unitsPerDrawingUnit:knownReal/measured,unit,lockedAspect:true}}}
