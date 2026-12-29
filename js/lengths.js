// Lengths: what a type's model covers, its resonant and typical lengths. Also the coax table and the band list.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
const antMode = () => !!(cur() && cur().m);
// Lengths (metres) this type's model can answer for at frequency f. The length the user set is never changed to
// fit: outside this range the page says so and shows an open circuit.
function validRange(p, f) {
  const l0 = C_M_MHZ / f;
  return p.strict ? [p.r[0] * l0, p.r[1] * l0] : [Math.max(0.02, 0.001 * l0), 60 * l0];
}
// Length (metres) where this antenna has no reactance. Single-band types: the one near the typical length.
// Types used on several bands: the resonance nearest `near` (default: the current length), so a wire on a harmonic
// is trimmed to that harmonic and not back to its fundamental.
function resLen(p, near) {
  const l0 = C_M_MHZ / S.f,
    X = L => antZ(p, S.f, L).X;
  const base = () => roots(X, Math.max(p.r[0], p.d * 0.9) * l0, Math.min(p.r[1], p.d * 1.08) * l0, 80)[0];
  if (near == null) near = S.antLen;
  if (p.m.t === 'jpole') return jpLen(p); // matched, not resonant: the stub and the radiator are each a little off on purpose
  if (p.m.t === 'dual')
    // the matched resonance nearest this length, not the low-resistance ones between
    return roots(X, near * 0.85, near * 1.15, 240)
      .filter(L => antZ(p, S.f, L).R > 15)
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
  if (p.m.t === 'loaded') {
    // with a fixed coil there is one resonant length; far from the coil's own length means the wrong band
    const c = S.coilLen || p.d * l0,
      [a, b] = validRange(p, S.f);
    return roots(X, Math.max(a, 0.6 * c), Math.min(b, 1.6 * c), 200)[0];
  }
  if (!multiBand(p)) return base();
  const [vlo, vhi] = validRange(p, S.f),
    lo = Math.max(vlo, near - 0.27 * l0),
    hi = Math.min(vhi, near + 0.27 * l0);
  if (!(lo < hi)) return base();
  const ok =
    p.m.t === 'endfed'
      ? L => antZ(p, S.f, L).R * (p.m.ratio || 1) > 450 // end-fed: the high-impedance (half-wave) resonances
      : L => X(L * 1.002) > X(L * 0.998); // others: reactance rising through zero, not the high-impedance crossings
  return (
    roots(X, lo, hi, 240)
      .filter(ok)
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0] || base()
  );
}
// One length that serves every selected band as well as possible: lowest average reflection at the antenna.
let bestKey = '',
  bestVal = null;
function bestLength(p) {
  const fs = ALL_BANDS.map(b => b[1]).filter(f => bandSel.has(f));
  if (!p || !p.m || !multiBand(p) || fs.length < 2) return null;
  if (!fs.some(f => Math.abs(f - S.f) < 1e-6)) return null; // working on a typed-in frequency outside the selection: just this one
  const key = [S.preset, S.z0, S.wire, S.rg, ...fs].join();
  if (key === bestKey) return bestVal;
  bestKey = key;
  bestVal = null;
  const lamLow = C_M_MHZ / Math.min(...fs),
    lamHigh = C_M_MHZ / Math.max(...fs);
  const lo = Math.max(0.2 * lamHigh, ...fs.map(f => validRange(p, f)[0])),
    hi = Math.min(0.8 * lamLow, ...fs.map(f => validRange(p, f)[1]));
  if (!(lo < hi)) return null;
  const refl = (f, L) => {
    const z = antZ(p, f, L),
      m = mag(gammaFromZ(Math.max(0, z.R), z.X, S.z0));
    return m <= 1 ? m : 1;
  };
  const cost = L => fs.reduce((a, f) => a + refl(f, L), 0) / fs.length;
  let best = lo,
    bc = 2;
  const scan = (a, b, n) => {
    for (let i = 0; i <= n; i++) {
      const L = a + ((b - a) * i) / n,
        c = cost(L);
      if (c < bc) {
        bc = c;
        best = L;
      }
    }
  };
  const step = (hi - lo) / 2500;
  scan(lo, hi, 2500);
  scan(Math.max(lo, best - step), Math.min(hi, best + step), 60);
  return (bestVal = {
    len: best,
    n: fs.length,
    swrs: fs.map(f => {
      const m = refl(f, best);
      return m >= 1 ? Infinity : (1 + m) / (1 - m);
    }),
  });
}
const typicalLen = p => (p.typical ? p.typical(p) : (p.res && resLen(p, (p.d * C_M_MHZ) / S.f)) || (p.d * C_M_MHZ) / S.f);
let modelOk = true; // false: the antenna's length is outside its model on this band
function applyPreset() {
  const p = cur();
  modelOk = true;
  if (!p) return;
  if (!p.m) {
    if (p.R === null) S.R = S.z0;
    return;
  } // "perfect match" follows the coax
  if (p.fixed) S.antLen = p.typical(); // a drawn wire: its length is whatever the shape adds up to
  S.antLen = clamp(S.antLen, 0.02, 3000); // sanity only: the band never changes the length
  const [lo, hi] = validRange(p, S.f),
    z = S.antLen >= lo && S.antLen <= hi ? antZ(p, S.f, S.antLen) : null;
  modelOk = !!z && isFinite(z.R) && isFinite(z.X);
  if (modelOk) {
    S.R = Math.max(0, z.R);
    S.X = z.X;
  } else {
    S.R = 1e6;
    S.X = 0;
  }
}
S.antLen = typicalLen(LOAD_LIST[0]);

// Typical catalogue figures. Loss in dB per 100 ft is k1*sqrt(MHz) + k2*MHz.
const CABLES = {
  ideal: { name: 'Ideal 50 Ω (no loss)', z0: 50, vf: 0.66, k1: 0, k2: 0 },
  rg58: { name: 'RG-58', z0: 50, vf: 0.66, k1: 0.42, k2: 0.001 },
  rg8x: { name: 'RG-8X', z0: 50, vf: 0.78, k1: 0.28, k2: 0.001 },
  rg213: { name: 'RG-213', z0: 50, vf: 0.66, k1: 0.18, k2: 0.002 },
  lmr240: { name: 'LMR-240', z0: 50, vf: 0.84, k1: 0.242, k2: 0.00033 },
  lmr400: { name: 'LMR-400', z0: 50, vf: 0.85, k1: 0.122, k2: 0.00026 },
  rg6: { name: 'RG-6 (75 Ω)', z0: 75, vf: 0.82, k1: 0.19, k2: 0.0008 },
  twin: { name: '300 Ω twinlead', z0: 300, vf: 0.82, k1: 0.05, k2: 0.0005 },
  ladder: { name: '450 Ω ladder line', z0: 450, vf: 0.91, k1: 0.02, k2: 0.0003 },
};
// US amateur bands up to 13 cm, plus GMRS and the 433 / 868 MHz licence-free frequencies. One typical frequency each.
const BAND_GROUPS = {
  'LF/MF': [
    ['2200 m', 0.137],
    ['630 m', 0.475],
    ['160 m', 1.9],
  ],
  HF: [
    ['80 m', 3.75],
    ['60 m', 5.36],
    ['40 m', 7.15],
    ['30 m', 10.125],
    ['20 m', 14.2],
    ['17 m', 18.1],
    ['15 m', 21.2],
    ['12 m', 24.94],
    ['10 m', 28.4],
  ],
  VHF: [
    ['6 m', 50.1],
    ['2 m', 146],
    ['1.25 m', 223.5],
  ],
  UHF: [
    ['70 cm', 446],
    ['433 MHz', 433],
    ['GMRS', 462.6],
    ['868 MHz', 868],
    ['33 cm (915)', 915],
    ['23 cm', 1296],
    ['13 cm', 2304],
  ],
};
const chip = (text, key, val) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.dataset[key] = val;
  return b;
};
for (const [group, list] of Object.entries(BAND_GROUPS)) {
  const row = document.createElement('div'),
    label = document.createElement('span');
  row.className = 'bandGrp';
  label.textContent = group;
  row.append(label, ...list.map(([n, f]) => chip(n, 'f', f)));
  for (const b of row.querySelectorAll('button')) b.setAttribute('aria-label', `${b.textContent}: show or hide this band`);
  $('bands').append(row);
}
const ALL_BANDS = Object.values(BAND_GROUPS).flat();
{
  const o = (t, v) => {
    const e = document.createElement('option');
    e.textContent = t;
    e.value = v;
    return e;
  };
  $('cables').append(...Object.entries(CABLES).map(([k, c]) => o(c.name, k)), o('Custom (numbers typed in below)', ''));
}
function applyCable() {
  const c = CABLES[S.cable];
  if (!c) return;
  S.z0 = c.z0;
  S.vf = c.vf;
  S.loss = +(c.k1 * Math.sqrt(S.f) + c.k2 * S.f).toFixed(2);
}
const MAX_LEN = 500 / FT_PER_M; // 500 ft of coax
const maxLen = () => wavelength(S.f, S.vf);
S.len = 0.15 * maxLen();
