// Keep the original geometry, dimensions and prices in their source units.
// Convert only at the input and output boundaries, including inverse unit rates.
const U = (() => {
  const choices = [
    ['m', 'Metres (m)'],
    ['ft', 'Feet (ft)'],
    ['in', 'Inches (in)'],
    ['mm', 'Millimetres (mm)'],
    ['cm', 'Centimetres (cm)'],
    ['arch', 'Feet & inches (′-″)'],
  ];
  const metres = { m: 1, ft: 0.3048, in: 0.0254, mm: 0.001, cm: 0.01, arch: 0.3048 };
  const dimension = (unit) => {
    const match = /^(mm|cm|ft|in|m)([²³]?)(·month)?$/.exec(unit);
    if (!match) return null;
    const [, base, power, rental = ''] = match;
    return { base, power, n: power === '²' ? 2 : power === '³' ? 3 : 1, rental };
  };
  function multiplier(unit, key) {
    const d = dimension(unit);
    return d ? (metres[d.base] / metres[key]) ** d.n : 1;
  }
  function label(unit, key, decimal = false) {
    const d = dimension(unit);
    return d
      ? (key === 'arch' ? (d.n === 1 && !decimal ? 'ft-in' : 'ft') : key) + d.power + d.rental
      : unit;
  }
  function fraction(t) {
    if (/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)) return +t;
    const m = /^(?:(\d+)[ -]+)?(\d+)\s*\/\s*(\d+)$/.exec(t);
    return m && +m[3] ? (+m[1] || 0) + +m[2] / +m[3] : NaN;
  }
  // Returns metres. Bare numbers use the selected unit, or decimal feet in mixed mode.
  function parse(value, key) {
    let t = String(value)
      .trim()
      .toLowerCase()
      .replace(/[−–]/g, '-')
      .replace(/[′’]/g, "'")
      .replace(/[″”]/g, '"')
      .replace(/feet|foot|ft/g, "'")
      .replace(/inches|inch|in\b/g, '"');
    const sign = t.startsWith('-') ? -1 : 1;
    t = t.replace(/^[+-]/, '').trim();
    if (t.includes("'")) {
      const m = /^(\d+(?:\.\d+)?)\s*'\s*(?:-?\s*([.\d/ -]+)"?)?$/.exec(t);
      if (!m) return NaN;
      const inches = m[2] ? fraction(m[2].trim()) : 0;
      return inches < 12 && (!inches || Number.isInteger(+m[1]))
        ? sign * (+m[1] * 12 + inches) * 0.0254
        : NaN;
    }
    const suf = /(mm|cm|m|")$/.exec(t)?.[1];
    if (suf) t = t.slice(0, -suf.length).trim();
    return sign * fraction(t) * metres[suf === '"' ? 'in' : suf || key];
  }
  const number = (x) => (Number.isFinite(x) ? String(+x.toPrecision(13)) : '');
  // Display rounding for text and input fields: 857.8505 -> "857.85",
  // 0.7546 -> "0.7546". Stored/internal values keep full precision;
  // fieldValue only formats what the user sees (untouched fields are
  // never written back, and takeoff compares against showInput(initial)
  // to preserve the exact stored dimension).
  function rounded(x, d) {
    if (!Number.isFinite(x)) return '';
    const a = Math.abs(x);
    // Extra places for tiny values (e.g. mm shown in m: 0.001125, not 0.0011).
    const places = d ?? (a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : a >= 0.0001 ? 6 : 8);
    return String(+x.toFixed(places));
  }
  function architectural(ft, d = 4) {
    const all = +(Math.abs(ft) * 12).toFixed(d);
    const feet = Math.floor(all / 12),
      inches = +(all - feet * 12).toFixed(d);
    return (ft < 0 && all ? '-' : '') + feet + '′-' + inches + '″';
  }
  function fieldValue(v, unit, key) {
    if (v === '' || v == null) return '';
    const n = +v * multiplier(unit, key);
    return key === 'arch' && dimension(unit)?.n === 1 ? architectural(n, 2) : rounded(n);
  }
  function fromField(v, unit, key) {
    const d = dimension(unit);
    if (!String(v).trim()) return NaN;
    if (d?.n === 1) return parse(v, key) / metres[d.base];
    return Number(v) / multiplier(unit, key);
  }
  const positive = (x) => Number.isFinite(x) && x > 0;
  function ratio(raw) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(raw);
    if (!m || !positive(+m[1]) || !positive(+m[2]) || !positive(+m[2] / +m[1]))
      throw Error('Use a positive ratio such as 1:100 or 2:1.');
    return +m[2] / +m[1];
  }
  function paperScale(s, w, h, raw) {
    if (!positive(w) || !positive(h))
      throw Error('Confirm the full sheet width and height in millimetres.');
    const dx = w / (s.paperSpan?.[0] || s.w),
      dy = h / (s.paperSpan?.[1] || s.h);
    if (Math.abs(dx / dy - 1) > 0.005)
      throw Error(
        'Sheet proportions differ by more than 0.5%. Check orientation or use two known points on a cropped drawing.',
      );
    return (dx * ratio(raw)) / 1000;
  }
  function check(actual, expected) {
    if (!positive(actual) || !positive(expected))
      throw Error('Enter a positive known length and select distinct endpoints.');
    return {
      actual,
      expected,
      difference: actual - expected,
      percent: (100 * Math.abs(actual - expected)) / expected,
    };
  }
  return {
    choices,
    metres,
    dimension,
    multiplier,
    label,
    parse,
    number,
    rounded,
    architectural,
    fieldValue,
    fromField,
    positive,
    ratio,
    paperScale,
    check,
  };
})();
if (typeof module !== 'undefined') module.exports = U;
