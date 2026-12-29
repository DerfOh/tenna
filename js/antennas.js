// Page helpers, the state object S, the table of antenna types, and their lengths.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
const $ = id => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const el = (name, attrs, text) => {
  const e = document.createElementNS(SVG, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const H_MIN = 0.3,
  H_MAX = 152.4; // limits for heights above ground, metres (1 to 500 ft)
// The custom wire: pts in metres ([x, y, height]), feed = which point is fed, transformer turns np : ns,
// lk leakage uH, cp pF, rp core loss in kilohms, lm winding uH, rl extra loss in ohms per 100 ft, gnd = key of GROUNDS.
const CW_START = {
  pts: [
    [-5.03, 0, 10.67],
    [0, 0, 10.67],
    [5.03, 0, 10.67],
  ],
  feed: 1,
  np: 1,
  ns: 1,
  lk: 0,
  cp: 0,
  rp: 0,
  lm: 0,
  rl: 0,
  gnd: 'avg',
};
const S = {
  f: 14.2,
  vf: 0.66,
  z0: 50,
  R: 73,
  X: 0,
  len: 0,
  loss: 0,
  cable: 'ideal',
  preset: '0',
  antLen: 10,
  h: 30 / FT_PER_M,
  q: 200,
  span: 0.05,
  patEl: null,
  rg: 0,
  swMatch: null,
  f0: 14.2,
  coilLen: 0,
  wire: 'w14',
  vAngle: 120,
  yagiN: 3,
  yagiD: 0.2,
  slotEdge: 35,
  slotFeed: null,
  slotW: 0.125,
  slotLevel: false,
  jStub: 0.5,
  jZ0: 200,
  jVf: 0.97,
  jTap: 0.06,
  loopFlat: false,
  dbPos: 50,
  dbCoil: 0.25,
  hFeed: null,
  cw: structuredClone(CW_START),
};

// Antenna types. With m: impedance is worked out from the length (d = typical length in free-space
// wavelengths, r = slider range, res = snap the typical length to the nearest X = 0). Without m: fixed R and X.
// Everything that is particular to one type lives on its entry:
//   id        short name used by the lessons          what      what "antenna length" measures, in a few words
//   multi     people use it on several bands          means     which sentence in MEANS explains that length
//   pat       how its radiation pattern is drawn (see renderPattern); none = no pattern
//   strict    the model only holds inside r           typical   its usual length, when that is not d wavelengths
//   onPick    extra setup when the type is chosen     zoom      SWR graph window scale (narrow antennas)
//   resNote, bandsNote   wording for types that are not trimmed, or that behave unusually across bands
const DIP = { t: 'dipole', k: 1, mul: 1 },
  MONO = { t: 'dipole', k: 0.5, mul: 2 };
const LOADS = {
  'Dipoles and wires': [
    {
      id: 'dipole',
      n: 'Half-wave dipole, up high',
      m: DIP,
      d: 0.48,
      res: 1,
      r: [0.2, 0.75],
      multi: true,
      what: 'tip to tip',
      pat: { feed: 0.5 },
      note: 'A straight wire fed in the middle, well clear of the ground. About 70 Ω when trimmed to resonance.',
    },
    {
      id: 'invv',
      n: 'Inverted V dipole',
      m: { t: 'dipole', k: 0.7, mul: 1 },
      d: 0.48,
      res: 1,
      r: [0.2, 0.75],
      multi: true,
      what: 'total wire, tip to tip',
      pat: { feed: 0.5, invV: true },
      means: 'invV',
      note: 'Drooping the ends lowers the impedance to about 70% of a flat dipole (roughly 50 Ω at resonance).',
    },
    {
      id: 'lowdipole',
      n: 'Low dipole (under 1/8 wave high)',
      m: { t: 'dipole', k: 0.5, mul: 1 },
      d: 0.48,
      res: 1,
      r: [0.2, 0.75],
      multi: true,
      what: 'tip to tip',
      pat: { feed: 0.5, low: true },
      onPick: () => {
        S.h = clamp((0.1 * C_M_MHZ) / S.f, H_MIN, H_MAX);
      },
      note: 'Close to the ground the impedance drops, taken here as half of a high dipole. The real figure depends on height and soil.',
    },
    {
      id: 'dipole3',
      n: 'Dipole on its 3rd harmonic',
      m: DIP,
      d: 1.45,
      res: 1,
      r: [1.25, 1.75],
      multi: true,
      what: 'tip to tip',
      pat: { feed: 0.5 },
      note: 'A dipole one and a half wavelengths long, for example a 40 m dipole used on 15 m.',
    },
    {
      id: 'folded',
      n: 'Folded dipole',
      m: { t: 'dipole', k: 4, mul: 1 },
      d: 0.48,
      res: 1,
      r: [0.35, 0.6],
      what: 'tip to tip',
      pat: { feed: 0.5 },
      means: 'folded',
      note: 'Four times a plain dipole, so close to 300 Ω at resonance. Made for 300 Ω twinlead.',
    },
    {
      id: 'ocf',
      n: 'Off-centre-fed dipole, at the wire',
      m: { t: 'ocf', feed: 1 / 3 },
      d: 0.48,
      res: 1,
      r: [0.3, 0.7],
      multi: true,
      what: 'tip to tip',
      pat: { feed: 1 / 3 },
      means: 'ocf',
      note: 'Fed one third of the way along, before any balun. About 100 Ω on its lowest band and 120 to 180 Ω on the even multiples (an 80 m one on 40, 20 and 10 m). Very high on the 3rd and 6th (30 and 15 m). Rough model.',
    },
    {
      id: 'ocfbalun',
      n: 'Off-centre-fed dipole with its 4 : 1 balun',
      m: { t: 'ocf', feed: 1 / 3, ratio: 4 },
      d: 0.48,
      res: 1,
      r: [0.3, 0.7],
      multi: true,
      what: 'tip to tip',
      pat: { feed: 1 / 3 },
      means: 'ocf',
      note: 'A commercial multiband off-centre-fed dipole (Windom style) as the coax sees it, after the balun. Cut for the lowest band, it also works on the even multiples: an 80 m one covers 40, 20 and 10 m, but not 30 or 15 m. Rough model.',
    },
    {
      id: 'efhw',
      n: 'End-fed half-wave with its 49 : 1 transformer',
      m: { t: 'endfed', ratio: 49, comp: 1, lk: 0.2 },
      d: 0.485,
      res: 1,
      r: [0.35, 8],
      what: 'wire length',
      multi: true,
      pat: { ef: true, feed: 0 },
      means: 'endfed',
      note: 'A commercial multiband end-fed as the coax sees it, after the transformer box. Enter the full wire length (about 130 ft for an 80 to 10 m model). Commercial units add a small coil or capacitor so the harmonics line up, which is assumed here. The transformer is made for 1.8 to 30 MHz: it fades on 6 m and does not work on VHF or UHF. Rough model.',
    },
    {
      id: 'efbare',
      n: 'End-fed half-wave, bare wire (no transformer)',
      m: { t: 'endfed' },
      d: 0.485,
      res: 1,
      r: [0.35, 8],
      what: 'wire length',
      multi: true,
      pat: { ef: true, feed: 0 },
      means: 'endfed',
      note: 'The wire alone, with no transformer: thousands of ohms near a half wave and its multiples. Coax connected straight to this is badly mismatched. Each harmonic lands a little higher than an exact multiple. Rough model.',
    },
    {
      id: 'efrandom',
      n: 'End-fed random wire',
      m: { t: 'endfed' },
      d: 0.31,
      r: [0.1, 1.5],
      what: 'wire length',
      multi: true,
      pat: { ef: true, feed: 0 },
      means: 'endfed',
      note: 'An end-fed wire of any length against ground, before any unun. Rough model: it shows why some lengths are easy and half-wave multiples are not.',
    },
    {
      id: 'bazooka',
      n: 'Double bazooka (coaxial dipole)',
      m: { t: 'bazooka', vf: 0.66, z0: 50, a: 0.0025 },
      d: 0.48,
      res: 1,
      r: [0.38, 0.58],
      what: 'tip to tip',
      pat: { feed: 0.5 },
      means: 'bazooka',
      note: 'A dipole whose middle section is made from RG-58 coax. It has no coils. Classic sizes: 460 ÷ MHz feet overall, with a coax section of 325 ÷ MHz feet. The ideal wire modelled here comes out a few percent longer than that. Rough model.',
    },
    {
      id: 'loadeddipole',
      n: 'Shortened dipole with loading coils',
      m: { t: 'loaded', dip: 1, h0: 0.3, rloss: 6 },
      d: 0.3,
      res: 1,
      r: [0.18, 0.42],
      what: 'tip to tip',
      pat: { feed: 0.5 },
      means: 'loadedDipole',
      typical: p => (p.d * C_M_MHZ) / S.f,
      note: 'About 60% of full size, with a coil in each leg chosen to tune it at the typical length. Lower resistance and much touchier: a small trim moves it a long way.',
    },
  ],
  Verticals: [
    {
      id: 'qwvert',
      n: 'Quarter-wave vertical, flat radials',
      m: MONO,
      d: 0.24,
      res: 1,
      r: [0.1, 0.375],
      multi: true,
      what: 'height of the radiator',
      pat: { vert: true },
      means: 'radiator',
      note: 'Half of a dipole: about 35 Ω at resonance over good radials. Ground loss adds to this.',
    },
    {
      id: 'groundplane',
      n: 'Ground plane, radials sloped 45°',
      m: { t: 'dipole', k: 0.68, mul: 2 },
      d: 0.24,
      res: 1,
      r: [0.1, 0.375],
      multi: true,
      what: 'height of the radiator',
      pat: { vert: true, mast: true },
      means: 'radiator',
      note: 'Sloping the radials down raises the impedance to about 50 Ω at resonance. One cut for 2 m (about 19 in) also matches on 70 cm, where it is three quarter-waves tall, though there it sends much of its signal upward instead of toward the horizon.',
    },
    {
      id: 'fiveeighths',
      n: '5/8-wave vertical, no matching coil',
      m: MONO,
      d: 0.625,
      r: [0.55, 0.7],
      what: 'height of the radiator',
      pat: { vert: true },
      means: 'radiator',
      note: 'Strongly capacitive at any length in this range, which is why these come with a coil at the base.',
    },
    {
      id: 'dualwhip',
      n: 'Dual-band mobile whip, 2 m and 70 cm (phasing coil)',
      m: { t: 'dual', len0: 0.84, pos0: 0.5, coil0: 0.25 },
      d: 0.41,
      res: 1,
      r: [0.1, 8],
      multi: true,
      rg: 0,
      what: 'whip length, base to tip',
      pat: { vert: true, dual: true },
      means: 'dual',
      typical: p => p.m.len0 / WIRES[S.wire].k,
      onPick: p => {
        // made for two bands: start on them, at the standard size
        S.dbCoil = p.m.coil0;
        S.dbPos = p.m.pos0 * 100;
        if (!(S.f >= 144 && S.f <= 148) && !(S.f >= 420 && S.f <= 450)) S.f = 146;
        bandSel.clear();
        bandSel.add(146);
        bandSel.add(446);
      },
      note:
        'The common 33 in or so dual-bander with a small coil half-way up, as the coax sees it after the matching parts in its base. On 2 m the whole whip is one half wave. ' +
        'On 70 cm the coil makes the two halves work together, which keeps the signal on the horizon. The base match is assumed set for the standard size, so trimming detunes it. ' +
        'Rough model, not a particular make.',
    },
    {
      id: 'whip',
      n: 'Loaded mobile whip',
      m: { t: 'loaded', h0: 0.06, rloss: 12 },
      d: 0.06,
      res: 1,
      r: [0.03, 0.12],
      rg: 10,
      what: 'whip length',
      pat: { vert: true },
      means: 'loadedWhip',
      typical: p => (p.d * C_M_MHZ) / S.f,
      note: 'A short whip with a loading coil (a ham stick or screwdriver style antenna). The coil is chosen for the band you are on when you pick this type. Trimming the whip detunes it quickly.',
    },
    {
      id: 'shortwhip',
      n: 'Short whip, no loading coil',
      m: MONO,
      d: 0.05,
      r: [0.02, 0.2],
      rg: 10,
      what: 'whip length',
      pat: { vert: true },
      means: 'whip',
      note: 'Much too short: tiny resistance and huge capacitive reactance, near the edge of the chart.',
    },
  ],
  'Beams and loops': [
    {
      id: 'yagi',
      n: 'Yagi driven element, unmatched',
      m: { t: 'dipole', k: 0.36, mul: 1 },
      d: 0.47,
      res: 1,
      r: [0.4, 0.55],
      what: 'driven element, tip to tip',
      pat: { yagi: true, feed: 0.5 },
      means: 'yagi',
      note: 'The other elements pull the impedance down to roughly a third of a dipole; Yagis use a gamma or hairpin match to fix it. Rough model.',
    },
    {
      id: 'loop',
      n: 'Full-wave loop (quad or delta)',
      m: { t: 'loop' },
      d: 1.022,
      res: 1,
      r: [0.85, 1.25],
      what: 'total wire around the loop',
      pat: { loop: true, feed: 0.5 },
      means: 'loop',
      strict: true,
      bandsNote: ' The loop model only holds near one wavelength of wire, so other bands show a dash.',
      note: 'About 115 Ω at resonance. Usually fed through a quarter wave of 75 Ω coax: pick RG-6 under Coax and set a quarter wavelength to watch it bring the radio to 50 Ω. Rule-of-thumb model, only near one wavelength of wire.',
    },
  ],
  'Design your own': [
    {
      id: 'wires',
      n: 'Custom bent wire (draw the shape)',
      m: { t: 'wires' },
      d: 0.5,
      r: [0.05, 16],
      strict: true,
      fixed: true,
      what: 'all the wire',
      pat: { wires: true },
      means: 'wires',
      typical: () => cwSides().reduce((a, b) => a + b),
      onPick: () => cwTemplate('dipole'),
      resNote:
        'This shape is solved as drawn, so there is no single length to trim: change the points, or the wire each side of the feed, and watch the SWR graph.',
      bandsNote:
        ' Every band is worked out from the same wire shape. A dash means the wire is too long in wavelengths for the page to solve there.',
      note: 'One wire along a path you set, point by point, fed in series at one of its points. The currents on it are solved by the method of moments (the kind of calculation NEC and MININEC do), so bends, slopes, unequal sides and height above ground all count.',
    },
  ],
  'Small loops': [
    {
      id: 'magloop',
      n: 'Magnetic loop (small tuned loop)',
      m: { t: 'magloop' },
      d: 0.15,
      r: [0.03, 0.3],
      what: 'all the way round the loop',
      pat: { mag: true },
      means: 'magloop',
      strict: true,
      zoom: 0.1,
      onPick: () => {
        S.wire = 't50';
      }, // these are made of tubing
      resNote: 'A magnetic loop is not trimmed to length: its capacitor is retuned for each frequency, which is assumed here.',
      bandsNote:
        ' A magnetic loop is retuned for every band, so each band is shown with its capacitor set for it. A dash means the loop is too big or too small for that band.',
      note:
        'A loop of tubing much smaller than a wavelength (often about 3 ft across), tuned with a capacitor and fed through a small coupling loop. It is retuned for every frequency, which is assumed here: the SWR graph shows how very narrow each tuning is. ' +
        'Thicker tubing wastes less. Copper loss only: real ones lose more in the capacitor and joints.',
    },
  ],
  'J-poles': [
    {
      id: 'jpole',
      n: 'J-pole, copper pipe',
      m: { t: 'jpole', z0: 200, vf: 0.97 },
      d: 0.72,
      res: 1,
      typical: p => jpFit(p, S.jStub).len,
      r: [0.5, 1],
      what: 'long element, bottom to top',
      pat: { jp: true },
      means: 'jpole',
      onPick: p => {
        S.wire = 't50';
        jpSetup(p);
      },
      note:
        'A half-wave radiator on top of a quarter-wave matching stub, soldered from 1/2 in copper pipe. No radials. The length here is the long element; the short element and the feed point are set under it. For other materials, set "Made from", the stub impedance and its velocity factor, then press "Work out the sizes for it". ' +
        'Rule-of-thumb model: good for how the tap, the stub and the length each move the match, not for exact cut lengths.',
    },
    {
      id: 'jpolelad',
      n: 'J-pole from 450 Ω ladder line (roll-up)',
      m: { t: 'jpole', z0: 400, vf: 0.9 },
      d: 0.67,
      res: 1,
      typical: p => jpFit(p, S.jStub).len,
      r: [0.5, 1],
      what: 'long element, bottom to top',
      pat: { jp: true },
      means: 'jpole',
      onPick: p => {
        S.wire = 'w14';
        jpSetup(p);
      },
      note:
        'The same antenna cut from window ladder line: one wire is left full length and the other is cut off above the stub. It rolls up for a go-bag and hangs from a branch. ' +
        'Ladder line is slower than pipe, so the stub is shorter, and the thin wire puts the feed point lower. For TV twin lead set the stub to 300 Ω and 0.82, then press "Work out the sizes for it". Rule-of-thumb model.',
    },
  ],
  Slots: [
    {
      id: 'slot',
      n: 'Slot antenna, fed at the centre',
      m: { t: 'slot', feed: 0.5 },
      d: 0.47,
      res: 1,
      r: [0.35, 0.6],
      what: 'length of the slot',
      pat: { slot: true },
      means: 'slot',
      onPick: () => {
        S.slotFeed = null;
      },
      note:
        'A half-wave slot cut in a metal sheet: the mirror image of a dipole. Fed across the middle it is about 500 Ω, and it behaves backwards: too long reads capacitive. Mostly a VHF and up antenna. ' +
        'Assumes a sheet at least half a wavelength by three quarters; smaller ones have been made to work.',
    },
    {
      id: 'slotend',
      n: 'Slot antenna, fed near one end',
      m: { t: 'slot', feed: 0.1 },
      d: 0.47,
      res: 1,
      r: [0.35, 0.6],
      what: 'length of the slot',
      pat: { slot: true },
      means: 'slot',
      onPick: () => {
        S.slotFeed = null;
      },
      note:
        'The same slot fed one tenth of the way along, which is how slots are brought down to about 50 Ω for coax: braid to one edge, centre wire to the edge opposite, and a choke on the coax. ' +
        'To tune it, cut it a little long and shorten it with aluminium tape over one end. Assumes a sheet at least half a wavelength by three quarters; smaller ones have been made to work.',
    },
  ],
  'Fixed test loads (no length)': [
    { id: 'match', n: 'Perfect match', R: null, X: 0, note: 'Whatever the coax impedance is. The dot sits dead centre.' },
    { id: 'dummy', n: '50 Ω dummy load', R: 50, X: 0, note: 'A resistor. Matched on 50 Ω coax, mismatched on anything else.' },
    { id: 'short', n: 'Shorted end', R: 0, X: 0, note: 'Everything reflects. Left edge of the chart.' },
    { id: 'open', n: 'Open end', R: 1e6, X: 0, note: 'Everything reflects. Right edge of the chart.' },
  ],
};
const LOAD_LIST = Object.values(LOADS).flat();
const presetIndex = id => LOAD_LIST.findIndex(p => p.id === id);
{
  const sel = $('presets'),
    opt = (t, v) => {
      const o = document.createElement('option');
      o.textContent = t;
      o.value = v;
      return o;
    };
  let i = 0;
  for (const [group, items] of Object.entries(LOADS)) {
    const og = document.createElement('optgroup');
    og.label = group;
    for (const p of items) og.append(opt(p.n, i++));
    sel.append(og);
  }
  sel.append(opt('Custom (type R and X, or drag the dot)', ''));
}
// What the antenna is made from: radius in metres, and k = how much longer the wire acts than it measures
// (insulation slows the wave along it, so insulated wire is cut about 3% shorter).
const WIRES = {
  thin: { n: 'Thin bare wire (18 to 22 AWG)', a: 0.0004, k: 1 },
  w14: { n: 'Bare antenna wire (12 to 14 AWG)', a: 0.001, k: 1 },
  ins: { n: 'Insulated wire (12 to 14 AWG)', a: 0.001, k: 1.03 },
  rod: { n: 'Rod or whip, 1/8 in (3 mm)', a: 0.0016, k: 1 },
  t25: { n: 'Tubing, 1/4 in (6 mm)', a: 0.0032, k: 1 },
  t50: { n: 'Tubing, 1/2 in (13 mm)', a: 0.0064, k: 1 },
  t100: { n: 'Tubing, 1 in (25 mm)', a: 0.0127, k: 1 },
};
$('wire').append(
  ...Object.entries(WIRES).map(([k, w]) => {
    const o = document.createElement('option');
    o.textContent = w.n;
    o.value = k;
    return o;
  }),
);
const RADIO_Z = 50; // what a radio and its SWR meter are built for
const radioG = z => gammaFromZ(z.R, z.X, RADIO_Z); // the reflection the radio sees, whatever the impedance of the line
const tunerBand = f => f >= 1.8 && f <= 54; // the range antenna tuners are made for
const cur = () => LOAD_LIST[S.preset];
const isVert = p => !!(p.pat && p.pat.vert);
const multiBand = p => !!p.multi; // types people do use on several bands
// The model with the user's settings folded in: coil Q, the frequency the coil was chosen for, ground loss.
// A loading coil is chosen to tune one length (S.coilLen) on one frequency (S.f0), and then stays that coil.
function antM(p, tuneF) {
  if (p.m.t === 'magloop') return { ...p.m, f0: tuneF || S.f }; // the capacitor is tuned to the frequency in use
  if (p.m.t === 'dual') return { ...p.m, pos: S.dbPos / 100, coil: S.dbCoil, rg: S.rg };
  if (p.m.t === 'jpole') return { t: 'jpole', z0: S.jZ0, vf: S.jVf, stub: S.jStub, tap: S.jTap }; // the material is whatever is set now
  if (p.m.t === 'slot') return { ...p.m, feed: slotFeed(p), aw: (S.slotW * 0.0254) / 4 };
  if (p.m.t !== 'loaded') return isVert(p) ? { ...p.m, rg: S.rg } : p.m;
  const f0 = S.f0 || S.f,
    l0 = C_M_MHZ / f0;
  return { ...p.m, q: S.q, f0, h0: ((S.coilLen || p.d * l0) * WIRES[S.wire].k) / l0, rg: p.m.dip ? 0 : S.rg };
}
const slotFeed = p => (S.slotFeed == null ? p.m.feed : S.slotFeed / 100); // how far along the slot the coax connects
// A J-pole's usual stub for the band in use, and the tap and long element that match that stub to 50 ohms. The radiator
// and the stub are both a little off their own resonances when the whole thing is matched, so the pair is searched for:
// a coarse grid over tap and radiator length, then a finer one round the best.
// The usual stub is a little under a quarter wave in its own line: 0.245 for air-spaced pipe, 0.23 for ladder line.
const jpStub0 = () => (clamp(0.23 + 0.22 * (S.jVf - 0.9), 0.2, 0.25) * S.jVf * C_M_MHZ) / S.f;
const jpCache = new Map();
function jpFit(p, stub) {
  const key = `${S.jZ0}|${S.jVf}|${S.wire}|${S.f}|${stub.toFixed(5)}`,
    hit = jpCache.get(key);
  if (hit) return hit;
  const l0 = C_M_MHZ / S.f,
    refl = (tap, rad) => {
      const z = antennaZ({ ...antM(p), stub, tap }, S.f, stub + rad, WIRES[S.wire].a);
      return ((z.R - 50) ** 2 + z.X * z.X) / ((z.R + 50) ** 2 + z.X * z.X);
    };
  let best = [2, 0.03 * l0, 0.48 * l0];
  const scan = (t0, t1, dt, r0, r1, drr) => {
    for (let t = t0; t <= t1; t += dt)
      for (let r = r0; r <= r1; r += drr) {
        const g = refl(t, r);
        if (g < best[0]) best = [g, t, r];
      }
  };
  scan(0.003 * l0, Math.min(0.05 * l0, stub * 0.9), 0.001 * l0, 0.36 * l0, 0.52 * l0, 0.002 * l0); // kept to the usual build: other, odder matches exist
  scan(best[1] - 0.001 * l0, best[1] + 0.001 * l0, 0.0001 * l0, best[2] - 0.002 * l0, best[2] + 0.002 * l0, 0.0002 * l0);
  return cachePut(jpCache, key, { tap: best[1], len: stub + best[2] });
}
// The long element with the lowest SWR for the stub and tap as they are now.
function jpLen(p) {
  const l0 = C_M_MHZ / S.f,
    m = antM(p),
    a = WIRES[S.wire].a,
    refl = L => {
      const z = antennaZ(m, S.f, L, a);
      return ((z.R - 50) ** 2 + z.X * z.X) / ((z.R + 50) ** 2 + z.X * z.X);
    };
  let best = [2, 0];
  for (let r = 0.36 * l0; r <= 0.56 * l0; r += 0.0002 * l0) {
    const g = refl(S.jStub + r);
    if (g < best[0]) best = [g, S.jStub + r];
  }
  return best[1];
}
// Start from a preset's material, or re-match whatever material is set now: the usual stub, then the tap and length.
function jpSetup(p, keep) {
  if (!keep) {
    S.jZ0 = p.m.z0;
    S.jVf = p.m.vf;
  }
  S.jStub = jpStub0();
  S.jTap = jpFit(p, S.jStub).tap;
}
const coilMax = p => ((p.m.dip ? 0.44 : 0.22) * C_M_MHZ) / S.f / WIRES[S.wire].k; // longer than this needs no coil
// Choose a new coil for the present length and frequency. Past coilMax a coil makes no sense: back to a typical loaded length.
function recoil(p) {
  S.f0 = S.f;
  if (S.antLen > coilMax(p)) S.antLen = (p.d * C_M_MHZ) / S.f;
  S.coilLen = S.antLen;
}
// The inductance (henries, per coil) that would tune the present length on this frequency.
function coilFor(p) {
  const z = antZ(p, S.f, S.antLen);
  return (z.Xcoil - z.X) / (p.m.dip ? 2 : 1) / (2 * Math.PI * S.f * 1e6);
}
const uH = h => fmtComp({ type: 'L', value: h }).replace(' coil (inductor)', '');
const antZ = (p, f, L, tuneF) => (p.fixed ? wireZ(f) : antennaZ(antM(p, tuneF), f, L * WIRES[S.wire].k, WIRES[S.wire].a)); // tuneF: magnetic loop tuned to another frequency
