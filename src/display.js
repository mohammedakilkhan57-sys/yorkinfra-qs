const displayUnit = () => project.measureUnit || 'm';
const unitName = (u, decimal = false) => U.label(u, displayUnit(), decimal);
const unitFactor = (u) => U.multiplier(u, displayUnit());
const showInput = (v, u = 'm') => U.fieldValue(v, u, displayUnit());
const readInput = (v, u = 'm') => U.fromField(v, u, displayUnit());
const readLength = (v) => U.parse(v, displayUnit());
const asRate = (v, u) => (v === '' ? '' : U.rounded(+v / unitFactor(u), 4));
const baseRate = (v, u) => (v === '' ? '' : String(+v * unitFactor(u)));
function quantityText(v, u = 'm', d = 4, withUnit = true) {
  const n = v * unitFactor(u);
  // Rounded display: 2dp at 100+, 3dp at 1+, 4dp below 1 (scale-check
  // callers passing d>4 keep their extra precision). Stored values unchanged.
  if (displayUnit() === 'arch' && U.dimension(u)?.n === 1)
    return U.architectural(n, d > 4 ? d : 2);
  const magnitude = Math.abs(n) >= 100 ? 2 : Math.abs(n) >= 1 ? 3 : 4;
  const precision = d > 4 ? d : Math.min(d, magnitude);
  return fmt(n, precision) + (withUnit ? ' ' + unitName(u) : '');
}
function unitPicker() {
  return (
    '<div class="unit-selector">' +
    choose('', 'measure-unit', U.choices, displayUnit()).replace(
      '<select',
      '<select title="Measurement units" aria-label="Measurement units"',
    ) +
    '</div>'
  );
}
function distanceField(title, name, metres, unit = displayUnit()) {
  const v = U.fieldValue(metres, 'm', unit);
  return field(
    title + ' (' + U.label('m', unit) + ')',
    name,
    v,
    unit === 'arch' ? 'text' : 'number',
    unit === 'arch' ? 'placeholder="10′-6″"' : '',
  );
}
function validatedLength(v, unit = displayUnit()) {
  const d = U.parse(v, unit);
  if (!U.positive(d))
    throw Error('Enter a positive distance. For feet and inches use 10′-6″ or 10′-6 1/2″.');
  return d;
}
const displayRow = (r) => ({
  ...r,
  unit: unitName(r.unit, true),
  qty: r.qty * unitFactor(r.unit),
  rate: r.rate / unitFactor(r.unit),
});
function fieldUnit(label) {
  return /\((m|mm|m²|m³|kg\/m|kg\/m²)\)$/.exec(label)?.[1] || '';
}
const convertedLabel = (f) =>
  f.replace(
    /\((kg\/)?(m|mm|m²|m³)\)$/,
    (_, prefix, u) => '(' + (prefix || '') + unitName(u, !!prefix) + ')',
  );
function calcDisplay(f, v) {
  if (v === '') return '';
  const u = fieldUnit(f);
  return u.startsWith('kg/') ? asRate(v, u.slice(3)) : u ? showInput(v, u) : U.rounded(+v, 4) || String(v);
}
function calcSource(f, v) {
  if (v === '') return '';
  const u = fieldUnit(f);
  if (!u) return v;
  if (u.startsWith('kg/')) return baseRate(v, u.slice(3));
  const n = readInput(v, u);
  return Number.isFinite(n) ? String(n) : '';
}
function calcField(f, v, i, j, example) {
  const mixed = displayUnit() === 'arch' && U.dimension(fieldUnit(f))?.n === 1;
  return qInput(
    'v-' + i + '-' + j,
    convertedLabel(f),
    calcDisplay(f, v),
    'e.g. ' + calcDisplay(f, example),
    mixed ? 'text' : 'number',
  );
}
function calcDetails(c) {
  return c.rows.map((r) => {
    const m = Q.modes[r.kind];
    return [
      r.deduct ? 'Deduct' : 'Add',
      m.name,
      m.fields.map((f, i) => convertedLabel(f) + ' = ' + calcDisplay(f, r.values[i])).join(', '),
    ].join(' / ');
  });
}
function formulaLabel(mode) {
  // The reference formula uses the original engineering units (e.g. bars in mm).
  const base = mode.fields.map(fieldUnit);
  if (['m²', 'm³'].includes(mode.unit)) {
    if (mode.name === 'Step wedges') return 'Steps × width × tread × rise ÷ 2';
    return mode.formula.replace(' ÷ 1,000', '');
  }
  if (!base.some((u, i) => u && convertedLabel(mode.fields[i]) !== mode.fields[i])) return mode.formula;
  const dims = mode.fields.filter(fieldUnit);
  if (!mode.formula.includes('÷') && !mode.formula.includes('7,850')) return mode.formula;
  return (
    mode.formula +
    ' · Formula inputs in ' +
    [...new Set(dims.map(fieldUnit))].join(', ') +
    '. Converted automatically.'
  );
}
function switchUnits(key) {
  if (!U.choices.some(([k]) => k === key)) return;
  project.measureUnit = key;
  save();
  render();
}
document.addEventListener('change', (ev) => {
  if (ev.target.name === 'measure-unit') switchUnits(ev.target.value);
});
