// Small IFC4 practice structure with explicit quantities, in metres.
const fs = require('node:fs');
let out =
  "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');\nFILE_NAME('studio.ifc','2026-12-25T00:00:00',('York QS'),('York QS'),'York QS','York QS','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n";
let count = 0,
  gid = 0;
const guid = () => "'" + String(++gid).padStart(22, '0') + "'";
const row = (v) => {
  out += '#' + ++count + '=' + v + ';\n';
  return '#' + count;
};
const point = (...p) => row('IFCCARTESIANPOINT((' + p.map((x) => x.toFixed(4)).join(',') + '))');
const axis = (...v) => row('IFCAXIS2PLACEMENT3D(' + point(...v) + ',$,$)');
const base = axis(0, 0, 0),
  up = row('IFCDIRECTION((0.,0.,1.))'),
  ctx = row("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,0.00001," + base + ',$)');
const units = ['LENGTHUNIT,$,.METRE', 'AREAUNIT,$,.SQUARE_METRE', 'VOLUMEUNIT,$,.CUBIC_METRE'].map((x) =>
  row('IFCSIUNIT(*,.' + x.replace('UNIT,', 'UNIT.,') + '.)'),
);
const assignment = row('IFCUNITASSIGNMENT((' + units.join(',') + '))');
const project = row(
  'IFCPROJECT(' + guid() + ",$,'Training studio',$,$,$,$,(" + ctx + '),' + assignment + ')',
);
const storey = row('IFCBUILDINGSTOREY(' + guid() + ",$,'Ground floor',$,$,$,$,$,.ELEMENT.,0.)");
row('IFCRELAGGREGATES(' + guid() + ',$,$,$,' + project + ',(' + storey + '))');
const ids = [];
function prism(kind, name, x, y, z, w, d, h) {
  const profile = row('IFCRECTANGLEPROFILEDEF(.AREA.,$,$,' + w.toFixed(4) + ',' + d.toFixed(4) + ')');
  const solid = row(
    'IFCEXTRUDEDAREASOLID(' + profile + ',' + base + ',' + up + ',' + h.toFixed(4) + ')',
  );
  const rep = row('IFCSHAPEREPRESENTATION(' + ctx + ",'Body','SweptSolid',(" + solid + '))');
  const item = row('IFCPRODUCTDEFINITIONSHAPE($,$,(' + rep + '))');
  const pos = row('IFCLOCALPLACEMENT($,' + axis(x + w / 2, y + d / 2, z) + ')');
  const element = row(
    'IFC' + kind.toUpperCase() + '(' + guid() + ",$,'" + name + "',$,$," + pos + ',' + item + ',$,$)',
  );
  ids.push(element);
  const quantity = row("IFCQUANTITYVOLUME('NetVolume',$,$," + (w * d * h).toFixed(6) + ',$)');
  const set = row(
    'IFCELEMENTQUANTITY(' + guid() + ",$,'Qto_" + kind + "BaseQuantities',$,$,(" + quantity + '))',
  );
  row('IFCRELDEFINESBYPROPERTIES(' + guid() + ',$,$,$,(' + element + '),' + set + ')');
}
prism('Slab', 'Structural slab', 0, 0, 0, 10, 8, 0.15);
prism('Wall', 'North wall', 0, 7.8, 0.15, 10, 0.2, 3);
prism('Wall', 'West wall', 0, 0.2, 0.15, 0.2, 7.6, 3);
prism('Wall', 'East wall', 9.8, 0.2, 0.15, 0.2, 7.6, 3);
prism('Wall', 'Entrance left', 0, 0, 0.15, 4, 0.2, 3);
prism('Wall', 'Entrance right', 5.2, 0, 0.15, 4.8, 0.2, 3);
prism('Wall', 'Entrance lintel', 4, 0, 2.35, 1.2, 0.2, 0.8);
prism('Wall', 'Partition', 4, 2, 0.15, 0.15, 5.8, 3);
prism('Wall', 'Return', 4.15, 4, 0.15, 3.5, 0.15, 3);
row('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + guid() + ',$,$,$,(' + ids.join(',') + '),' + storey + ')');
fs.writeFileSync('examples/studio.ifc', out + 'ENDSEC;\nEND-ISO-10303-21;\n');
