// Basic IFC STEP parser: element types + GlobalId + names. Quantities must be
// confirmed by QS before applying (base quantities via IfcElementQuantity to wire with web-ifc).
const TYPES=['IFCWALL','IFCSLAB','IFCCOLUMN','IFCBEAM','IFCDOOR','IFCWINDOW','IFCSTAIR','IFCROOF','IFCFLOWTERMINAL'];
export function parseIfc(text){const out=[];const re=/#(\d+)=([A-Z]+)\('([^']*)',[^,]*,'([^']*)'/g;let m;while((m=re.exec(text))){if(TYPES.includes(m[2]))out.push({id:+m[1],type:m[2].replace('IFC','Ifc'),globalId:m[3],name:m[4],quantity:null,sourceType:'3D',confidence:0.8,verifiedBy:null})}return out}
export function ifcToDimensionGroups(elements,rateByType={}){return elements.filter(e=>e.quantity!=null).map(e=>({code:e.globalId,desc:`${e.type} ${e.name}`,unit:e.unit||'nr',rateCode:rateByType[e.type]||e.type,sourceType:'3D',confidence:e.confidence,measurements:[{quantity:e.quantity}]}))}
