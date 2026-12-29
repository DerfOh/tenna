// Custom bent wire: its state helpers and the store of frequencies already solved.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- custom wire: state helpers, and a store of solved frequencies ---------------------------------------
const GROUNDS = {
  perfect: { n: 'Perfect (ideal mirror)', eps: Infinity, sigma: 0 },
  sea: { n: 'Salt water', eps: 80, sigma: 5 },
  good: { n: 'Good (rich, damp soil)', eps: 20, sigma: 0.03 },
  avg: { n: 'Average soil', eps: 13, sigma: 0.005 },
  poor: { n: 'Poor (dry, sandy, rocky, city)', eps: 5, sigma: 0.001 },
};
const cwDist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
// wire length each side of the feed, metres: [from the first point to the feed, from the feed to the last point]
const cwSides = () => {
  const c = S.cw,
    s = [0, 0];
  for (let i = 0; i + 1 < c.pts.length; i++) s[i < c.feed ? 0 : 1] += cwDist(c.pts[i], c.pts[i + 1]);
  return s;
};
const cwKey = () => JSON.stringify(S.cw) + S.wire;
// Tidy a wire description from anywhere (a share link, a template): null if it cannot be used.
function cwClean(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.pts) || o.pts.length < 3 || o.pts.length > 12) return null;
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d);
  const pts = [];
  for (const p of o.pts) {
    if (!Array.isArray(p) || p.length !== 3 || !p.every(v => typeof v === 'number' && isFinite(v))) return null;
    pts.push([clamp(p[0], -1500, 1500), clamp(p[1], -1500, 1500), clamp(p[2], 0.15, H_MAX)].map(n => +n.toFixed(3)));
  } // to the millimetre, which is also what a share link carries
  for (let i = 0; i + 1 < pts.length; i++) if (cwDist(pts[i], pts[i + 1]) < 0.05) return null;
  return {
    pts,
    feed: Math.round(num(o.feed, 1, pts.length - 2, 1)),
    np: num(o.np, 1, 50, 1),
    ns: num(o.ns, 1, 50, 1),
    lk: num(o.lk, 0, 500, 0),
    cp: num(o.cp, 0, 500, 0),
    rp: num(o.rp, 0, 1000, 0),
    lm: num(o.lm, 0, 1e5, 0),
    rl: num(o.rl, 0, 100, 0),
    gnd: Object.hasOwn(GROUNDS, o.gnd) ? o.gnd : 'avg',
  };
}
// The model handed to antennaZ for frequency f. Segments are sized for the next octave mark above f, so the
// cut of the wire does not change inside one SWR graph, and never more than 240 of them.
function cwModel(f) {
  const c = S.cw,
    total = cwSides().reduce((a, b) => a + b),
    fq = 2 ** Math.ceil(Math.log2(1.2 * f * WIRES[S.wire].k));
  return {
    t: 'wires',
    pts: c.pts,
    feed: c.feed,
    vf: WIRES[S.wire].k,
    gnd: GROUNDS[c.gnd],
    seg: Math.max(C_M_MHZ / fq / 14, total / 240),
    rl: c.rl / 30.48,
    np: c.np,
    ns: c.ns,
    lk: c.lk,
    cp: c.cp,
    rp: c.rp * 1000,
    lm: c.lm,
  };
}
// Solving takes a few thousandths of a second per frequency, and a graph needs a hundred of them. So the working
// frequency is solved at once, and the rest are queued and solved in short bursts between redraws; until then they
// read as "not known yet" and the graph and tables show gaps that fill in.
const WIRE_NONE = { R: NaN, X: NaN };
let wireKey = '',
  wireVer = 0,
  wireTimer = 0,
  wirePaint = 0,
  wireSync = false;
const wireCache = new Map(),
  wireQ = new Map();
const wireNow = f => {
  const z = antennaZ(cwModel(f), f, 0, WIRES[S.wire].a);
  wireCache.set(f.toPrecision(7), z);
  wireVer++;
  return z;
};
function wireZ(f) {
  if (cwKey() !== wireKey) {
    wireKey = cwKey();
    wireCache.clear();
    wireQ.clear();
    wireVer++;
  }
  const k = f.toPrecision(7),
    hit = wireCache.get(k);
  if (hit) return hit;
  if (wireSync || Math.abs(f - S.f) < 1e-9) return wireNow(f);
  wireQ.set(k, f);
  if (!wireTimer) wireTimer = setTimeout(wirePump, 0);
  return WIRE_NONE;
}
function wirePump() {
  wireTimer = 0;
  const t = performance.now();
  for (const [k, f] of wireQ) {
    wireQ.delete(k);
    wireNow(f);
    if (performance.now() - t > 14) break;
  }
  if (wireQ.size) wireTimer = setTimeout(wirePump, 0);
  if (!wireQ.size || performance.now() - wirePaint > 160) {
    wirePaint = performance.now();
    render();
  }
}
// Solve everything the page is waiting for, at once (used by the tests, and before making a share link).
function wireFlush() {
  wireSync = true;
  wireQ.clear();
  let v;
  do {
    v = wireVer;
    render();
  } while (v !== wireVer);
  wireSync = false;
} // again until a redraw asks for nothing new
// Gain in every direction on frequency f, as a table: every 4 degrees round the compass, every degree of elevation.
// Returns the lookup (az, e) => field strength, whose square is the gain as a power ratio.
function cwPattern(f) {
  const z = wireCache.get(f.toPrecision(7)) || wireNow(f);
  if (!z.tab) {
    const t = (z.tab = new Float64Array(91 * 90)),
      gnd = GROUNDS[S.cw.gnd];
    for (let e = 0; e <= 90; e++)
      for (let i = 0; i < 90; i++) t[e * 90 + i] = Math.sqrt(Math.max(0, z.eff * wireGain(z.sol, i * 4 * RAD, e * RAD, f, gnd)));
  }
  const t = z.tab;
  return (az, e) => {
    const a = (((az % 360) + 360) % 360) / 4,
      i = Math.floor(a) % 90,
      r = Math.round(clamp(e, 0, 90)) * 90;
    return t[r + i] + (t[r + ((i + 1) % 90)] - t[r + i]) * (a - Math.floor(a));
  };
}
