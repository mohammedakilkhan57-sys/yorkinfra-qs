// The catalogue follows the original numbering. Each method returns a quantity in
// its billing unit. Row-level additions and deductions use unrounded quantities.
const Measures = (() => {
  const sections = [
    ['Site & structure', 'building-2'],
    ['Walls & finishes', 'layers-2'],
    ['Interiors & glazing', 'layout-grid'],
    ['Building services', 'settings-2'],
    ['Fire & external works', 'landmark'],
  ];
  const names = [
    'Site clearance',
    'Excavation',
    'Backfilling',
    'Plain cement concrete (PCC)',
    'RCC footing',
    'RCC column',
    'RCC beam',
    'RCC slab',
    'Staircase concrete',
    'Reinforcement steel',
    'Shuttering / formwork',
    'Brickwork',
    'Blockwork',
    'Waterproofing',
    'Structural steel',
    'Internal plastering',
    'External plastering',
    'Ceiling plastering',
    'Internal painting',
    'External painting',
    'Floor tiles',
    'Wall tiles',
    'Skirting',
    'False ceiling',
    'Doors',
    'Windows',
    'Aluminium and glazing',
    'Handrails',
    'Granite and marble',
    'Carpentry and modular furniture',
    'Water supply pipes',
    'Drainage pipes',
    'Electrical cables',
    'Electrical conduits',
    'Switches and sockets',
    'Lighting fixtures',
    'Sanitary fixtures',
    'HVAC ductwork',
    'Air conditioning units',
    'Firefighting pipes',
    'Fire sprinklers',
    'Cable trays',
    'Compound wall',
    'Interlocking tiles',
    'Landscaping',
    'Scaffolding',
    'Boundary gates',
    'Roadwork',
    'Kerbstones',
    'Demolition work',
  ];
  const modes = {};
  function mode(k, name, unit, labels, example, formula, fn) {
    const fields = labels.split('|');
    modes[k] = {
      name,
      unit,
      fields,
      example,
      formula: formula || fields.map((s) => s.split(' (')[0]).join(' × '),
      fn: fn || ((...x) => x.reduce((a, b) => a * b, 1)),
    };
  }
  mode('plan', 'Plan area', 'm²', 'Count|Length (m)|Width (m)', [1, 10, 8]);
  mode('wall', 'Wall face', 'm²', 'Faces|Length (m)|Height (m)', [1, 10, 3]);
  mode('opening', 'Opening', 'm²', 'Count|Width (m)|Height (m)', [2, 1, 2.1]);
  mode('vol', 'Rectangular volume', 'm³', 'Count|Length (m)|Width (m)|Depth (m)', [10, 2, 2, 1.5]);
  mode(
    'layer',
    'Layer or slab',
    'm³',
    'Count|Length (m)|Width (m)|Thickness (mm)',
    [1, 10, 8, 150],
    'Count × length × width × thickness ÷ 1,000',
    (n, l, w, t) => (n * l * w * t) / 1000,
  );
  mode('column', 'Column', 'm³', 'Count|Width (m)|Depth (m)|Height (m)', [4, 0.3, 0.45, 3]);
  mode('beam', 'Beam', 'm³', 'Count|Length (m)|Width (m)|Net depth (m)', [2, 4, 0.25, 0.45]);
  mode(
    'masonry',
    'Wall volume',
    'm³',
    'Count|Length (m)|Height (m)|Thickness (mm)',
    [1, 20, 3, 230],
    'Count × length × height × thickness ÷ 1,000',
    (n, l, h, t) => (n * l * h * t) / 1000,
  );
  mode(
    'cut',
    'Wall opening',
    'm³',
    'Count|Width (m)|Height (m)|Thickness (mm)',
    [2, 1, 2.1, 230],
    'Count × width × height × thickness ÷ 1,000',
    (n, w, h, t) => (n * w * h * t) / 1000,
  );
  mode(
    'waist',
    'Waist slab',
    'm³',
    'Flights|Slope length (m)|Width (m)|Thickness (mm)',
    [2, 3.4, 1.2, 150],
    'Flights × sloping length × width × thickness ÷ 1,000',
    (n, l, w, t) => (n * l * w * t) / 1000,
  );
  mode(
    'step',
    'Step wedges',
    'm³',
    'Steps|Width (m)|Tread (mm)|Rise (mm)',
    [18, 1.2, 280, 165],
    'Steps × width × tread × rise ÷ 2,000,000',
    (n, w, t, h) => (n * w * t * h) / 2e6,
  );
  mode(
    'bar',
    'Bar schedule',
    'kg',
    'Bars|Cut length (m)|Diameter (mm)',
    [50, 6, 8],
    'Bars × cut length × diameter² ÷ 162',
    (n, l, d) => (n * l * d * d) / 162,
  );
  mode('steel', 'Section weight', 'kg', 'Count|Length (m)|Mass (kg/m)', [3, 6, 22.4]);
  mode(
    'plate',
    'Steel plate',
    'kg',
    'Count|Length (m)|Width (m)|Thickness (mm)',
    [2, 2, 1, 10],
    'Count × length × width × thickness ÷ 1,000 × 7,850 kg/m³',
    (n, l, w, t) => n * l * w * t * 7.85,
  );
  mode(
    'sides',
    'Column sides',
    'm²',
    'Count|Width (m)|Depth (m)|Height (m)',
    [4, 0.3, 0.45, 3],
    'Count × 2 × (width + depth) × height',
    (n, w, d, h) => n * 2 * (w + d) * h,
  );
  mode(
    'beamForm',
    'Beam sides and soffit',
    'm²',
    'Count|Length (m)|Width (m)|Side height (m)',
    [3, 4, 0.25, 0.45],
    'Count × length × (width + 2 × exposed side height)',
    (n, l, w, h) => n * l * (w + 2 * h),
  );
  mode('run', 'Linear length', 'm', 'Runs|Length per run (m)', [3, 8]);
  mode(
    'perim',
    'Room perimeter',
    'm',
    'Rooms|Length (m)|Width (m)',
    [1, 6, 5],
    'Rooms × 2 × (length + width)',
    (n, l, w) => n * 2 * (l + w),
  );
  mode('count', 'Item count', 'No.', 'Count', [6]);
  mode(
    'duct',
    'Rectangular duct',
    'm²',
    'Runs|Length (m)|Width (mm)|Height (mm)',
    [2, 10, 600, 400],
    'Runs × length × 2 × (width + height) ÷ 1,000',
    (n, l, w, h) => (n * l * 2 * (w + h)) / 1000,
  );
  mode(
    'roundDuct',
    'Circular duct',
    'm²',
    'Runs|Length (m)|Diameter (mm)',
    [1, 10, 400],
    'Runs × length × π × diameter ÷ 1,000',
    (n, l, d) => (n * l * Math.PI * d) / 1000,
  );
  mode('sheet', 'Duct sheet weight', 'kg', 'Surface (m²)|Mass (kg/m²)', [20, 6.28]);
  mode('rental', 'Area rental', 'm²·month', 'Faces|Length (m)|Height (m)|Months', [1, 20, 8, 3]);
  mode('month', 'Monthly rental', 'month', 'Months', [3]);
  mode('lump', 'Lump sum', 'LS', 'Packages', [1]);
  for (const [k, u] of [
    ['area', 'm²'],
    ['volume', 'm³'],
    ['weight', 'kg'],
  ])
    mode(k, 'Measured quantity', u, 'Quantity (' + u + ')', [15]);
  const choices = [
    'plan',
    'vol',
    'vol',
    'layer vol',
    'vol',
    'column',
    'beam',
    'layer',
    'waist step layer',
    'bar',
    'plan sides beamForm wall',
    'masonry cut',
    'wall opening',
    'plan wall',
    'steel plate',
    'wall opening',
    'wall opening',
    'plan',
    'wall opening plan',
    'wall opening',
    'plan',
    'wall opening',
    'perim run',
    'plan',
    'count',
    'count opening',
    'opening plan',
    'run',
    'plan wall',
    'plan run count',
    'run',
    'run',
    'run',
    'run',
    'count',
    'count',
    'count',
    'duct roundDuct sheet',
    'count',
    'run',
    'count',
    'run',
    'wall opening masonry cut',
    'plan',
    'plan',
    'wall rental month lump',
    'count',
    'plan layer',
    'run',
    'wall plan vol masonry',
  ];
  const tips = {
    1: 'Measure the footprint to clear. Deduct any areas that will stay untouched.',
    2: 'Use the excavation dimensions for each pit or trench. Add a row for each different size.',
    3: 'Start with the excavated volume. Deduct foundations and any spaces that will remain empty.',
    4: 'Enter PCC thickness in millimetres. Use a separate line for a different mix or rate.',
    5: 'Use a row for each rectangular step of the footing. For sloped portions enter the measured volume.',
    6: 'Measure the clear height between the agreed concrete levels.',
    7: 'If the slab includes the beam overlap, use only the depth below the slab.',
    8: 'Enter slab thickness in millimetres. Deduct openings using the same thickness.',
    9: 'Add the sloping waist, triangular step wedges and landings on separate rows. Count only the wedges above the waist.',
    10: 'Use one row per bar mark. Cut lengths include the bends and laps in the bar schedule. Weight is approximate.',
    11: 'Measure concrete contact faces. For beams, the sides and soffit method includes two exposed sides and the underside.',
    12: 'Enter wall thickness in millimetres. Deduct each door or window at its actual width, height and wall thickness.',
    13: 'Measure each wall once. Deduct openings according to the contract.',
    14: 'Enter the treated surface. Add separate rows for upstands and returns.',
    15: 'Use the section weight from your schedule. The plate method assumes a density of 7,850 kg/m³.',
    19: 'Use the surface area covered by the painting item. Include the specified coats in the rate.',
    20: 'Measure external faces and deduct qualifying openings. Include the specified coats in the rate.',
    21: 'Add one row per room. Use the net installed area for the bill. Keep purchasing waste separate.',
    23: 'Deduct door widths from the room perimeter. Use linear length for isolated walls.',
    26: 'Choose pieces or measured area to match the unit in the quotation.',
    30: 'Choose the quoted unit and keep pieces, surface areas and lengths on separate bill lines.',
    38: 'Straight duct area excludes end faces. Add fittings separately. For weight, enter sheet area and mass per m².',
    43: 'Select wall face area or volume. For volume, enter the wall thickness in millimetres.',
    46: 'Choose the rental basis in your agreement. A monthly rate for the whole scaffold uses the month unit.',
    48: 'Use area for a surface item or volume for a layer. Enter each specification at its own rate.',
    50: 'Choose area or volume to suit the agreed demolition item.',
  };
  const pad = (n) => String(n).padStart(2, '0');
  const items = names.map((name, i) => {
    const methods = choices[i].split(' ');
    const units = [...new Set(methods.map((k) => modes[k].unit))];
    const no = i + 1,
      section = Math.floor(i / 10);
    const hint =
      tips[no] ||
      {
        count:
          'Count identical items together. Separate different types or prices into their own bill lines.',
        run: 'Measure each route by size and type. For parallel runs enter the length of one run and the number of runs.',
        wall: 'Use the finished face dimensions. Deduct openings as required by the contract.',
        opening: 'Use clear measured dimensions and a separate entry for each specification.',
      }[methods[0]] ||
      'Add a row for each location at this rate. Deduct any excluded areas.';
    return { no, section, name, methods, units, hint };
  });
  function allowed(no, unit) {
    const direct = { 'm²': 'area', 'm³': 'volume', kg: 'weight' }[unit];
    const keys = items[no - 1].methods.filter((k) => modes[k].unit === unit);
    if (direct && keys.length) keys.push(direct);
    return keys;
  }
  const whole = (k, i) => i === 0 && !['sheet', 'weight', 'area', 'volume', 'month'].includes(k);
  const row = (kind, deduct = false, values = null, label = '') => ({
    kind,
    deduct,
    label,
    values: values ? values.map(String) : modes[kind].fields.map((_, i) => (whole(kind, i) ? '1' : '')),
  });
  function fresh(no, unit = items[no - 1].units[0]) {
    return { no, unit, name: items[no - 1].name, rate: '', rows: [row(allowed(no, unit)[0])] };
  }
  function sample(no, unit) {
    const c = fresh(no, unit);
    const kind = c.rows[0].kind;
    c.rows = [row(kind, false, modes[kind].example, 'Example')];
    if (no === 9)
      c.rows = [
        row('waist', false, [2, 3.4, 1.2, 150], 'Flights'),
        row('step', false, [18, 1.2, 280, 165], 'Steps'),
        row('layer', false, [1, 2.4, 1.2, 150], 'Landing'),
      ];
    if (no === 10)
      c.rows = [
        [50, 6, 8],
        [40, 8, 10],
        [30, 10, 12],
        [20, 12, 16],
      ].map((a, i) => row('bar', false, a, 'S' + (i + 1)));
    if (no === 12)
      c.rows = [
        row('masonry', false, [1, 20, 3, 230], 'Wall'),
        row('cut', true, [2, 1, 2.1, 230], 'Doors'),
        row('cut', true, [3, 1.5, 1.2, 230], 'Windows'),
      ];
    if (no === 21)
      c.rows = [
        [6, 5],
        [4, 4],
        [4, 3.5],
        [4, 3],
        [4, 3],
      ].map((a, i) =>
        row('plan', false, [1, ...a], ['Living', 'Bedroom 1', 'Bedroom 2', 'Kitchen', 'Dining'][i]),
      );
    if (no === 23) c.rows.push(row('run', true, [2, 0.9], 'Doorways'));
    return c;
  }
  function isDraft(c) {
    const str = (x) => typeof x === 'string' && x.length <= 240;
    if (
      !c ||
      !Number.isInteger(c.no) ||
      !items[c.no - 1]?.units.includes(c.unit) ||
      !str(c.rate) ||
      !str(c.name) ||
      !Array.isArray(c.rows) ||
      !c.rows.length
    )
      return false;
    const keys = allowed(c.no, c.unit);
    return c.rows.every(
      (r) =>
        r &&
        keys.includes(r.kind) &&
        typeof r.deduct === 'boolean' &&
        str(r.label) &&
        Array.isArray(r.values) &&
        r.values.length === modes[r.kind].fields.length &&
        r.values.every(str),
    );
  }
  function result(c) {
    let gross = 0,
      minus = 0,
      issue = '';
    const rows = c.rows.map((r, i) => {
      const mode = modes[r.kind];
      const values = r.values.map(Number);
      const error = values.findIndex(
        (v, j) => !(v > 0 && v < 1e10) || (whole(r.kind, j) && !Number.isInteger(v)),
      );
      if (error !== -1) {
        issue ||=
          'Row ' +
          (i + 1) +
          ' needs a positive ' +
          (whole(r.kind, error) ? 'whole number for ' : 'value for ') +
          mode.fields[error].toLowerCase() +
          '.';
        return null;
      }
      const qty = mode.fn(...values);
      if (r.deduct) minus += qty;
      else gross += qty;
      return r.deduct ? -qty : qty;
    });
    const round = (n, d) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;
    const qty =
        !c.legacyRound && ['m', 'm²', 'm³', 'm²·month'].includes(c.unit)
          ? +(gross - minus).toPrecision(15)
          : round(gross - minus, c.no === 10 ? 2 : 3),
      rate = +c.rate;
    if (!issue && !(qty > 0))
      issue = 'Net quantity must be positive. Check deductions and measurement units.';
    if (!issue && qty >= 1e12) issue = 'Quantity exceeds the supported range.';
    if (!issue && !(rate >= 0 && rate < 1e12)) issue = 'Enter a non-negative rate.';
    if (!issue && !c.name.trim()) issue = 'Add a description for the BOQ.';
    return { issue, rows, gross, minus, qty, rate, amount: round(qty * rate, 2) };
  }
  function details(c) {
    return c.rows.map((r) => {
      const m = modes[r.kind];
      return [
        r.deduct ? 'Deduct' : 'Add',
        m.name,
        m.fields.map((f, i) => f + ' = ' + r.values[i]).join(', '),
      ].join(' / ');
    });
  }
  return { items, sections, modes, allowed, row, fresh, sample, result, isDraft, details, whole, pad };
})();
if (typeof module !== 'undefined') module.exports = Measures;
