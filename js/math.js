// MATH-BEGIN  (pure functions; test/math.test.mjs extracts and checks this block)
const C_M_MHZ = 299.792458; // speed of light, metres × MHz
const FT_PER_M = 3.280839895;

function wavelength(fMHz, vf) {
  return (C_M_MHZ / fMHz) * vf;
} // metres, in the line

// Reflection coefficient of impedance R + jX on a line of impedance Z0.
function gammaFromZ(R, X, Z0) {
  if (!isFinite(R) || !isFinite(X)) return { re: 1, im: 0 };
  const d = (R + Z0) * (R + Z0) + X * X;
  return { re: (R * R - Z0 * Z0 + X * X) / d, im: (2 * X * Z0) / d };
}

function zFromGamma(g, Z0) {
  const d = (1 - g.re) * (1 - g.re) + g.im * g.im;
  if (d < 1e-18) return { R: Infinity, X: 0 };
  return { R: (Z0 * (1 - g.re * g.re - g.im * g.im)) / d, X: (Z0 * 2 * g.im) / d };
}

function alphaNpPerM(dBper100ft) {
  return dBper100ft / (20 / Math.LN10) / 30.48;
}

// Reflection coefficient seen a distance d (metres) back from the load.
function gammaAt(gL, d, lambda, alpha) {
  const th = (-4 * Math.PI * d) / lambda,
    m = Math.exp(-2 * alpha * d);
  const c = Math.cos(th),
    s = Math.sin(th);
  return { re: m * (gL.re * c - gL.im * s), im: m * (gL.re * s + gL.im * c) };
}

function mag(g) {
  return Math.hypot(g.re, g.im);
}
function swr(g) {
  const m = mag(g);
  return m >= 1 ? Infinity : (1 + m) / (1 - m);
}
function returnLoss(g) {
  const m = mag(g);
  return m === 0 ? Infinity : -20 * Math.log10(m);
}

// Series inductor or capacitor with reactance X at fMHz (henries or farads).
function seriesEquiv(X, fMHz) {
  if (!isFinite(X) || Math.abs(X) < 1e-9) return null;
  const w = 2 * Math.PI * fMHz * 1e6;
  return X > 0 ? { type: 'L', value: X / w } : { type: 'C', value: 1 / (w * -X) };
}

// L-network tuner settings that turn R + jX into Z0: one part in line (reactance Xs) and one across the line
// (susceptance Bs) on the antenna or the radio side. Up to four answers; series/shunt name the actual parts.
function lNetworks(R, X, Z0, fMHz) {
  if (!(R > 0)) return [];
  const w = 2 * Math.PI * fMHz * 1e6,
    out = [],
    d = R * R + X * X,
    G = R / d,
    B = -X / d;
  if (G <= 1 / Z0)
    for (const sg of [1, -1]) {
      const Bt = sg * Math.sqrt(Math.max(0, G / Z0 - G * G));
      out.push({ side: 'antenna', Xs: Bt / (G * G + Bt * Bt), Bs: Bt - B });
    }
  if (R <= Z0)
    for (const sg of [1, -1]) {
      const Xt = sg * Math.sqrt(R * (Z0 - R));
      out.push({ side: 'radio', Xs: Xt - X, Bs: Xt / (R * R + Xt * Xt) });
    }
  for (const o of out) {
    o.series = Math.abs(o.Xs) < 1e-6 ? null : o.Xs > 0 ? { type: 'L', value: o.Xs / w } : { type: 'C', value: 1 / (w * -o.Xs) };
    o.shunt = Math.abs(o.Bs) < 1e-9 ? null : o.Bs > 0 ? { type: 'C', value: o.Bs / w } : { type: 'L', value: 1 / (w * -o.Bs) };
  }
  return out;
}

// Zeros of f on [a, b), from n equal steps refined by bisection.
function roots(f, a, b, n) {
  const out = [],
    EPS = 1e-9;
  let px = a,
    pv = f(a);
  if (Math.abs(pv) < EPS) out.push(a);
  for (let i = 1; i < n; i++) {
    const x = a + ((b - a) * i) / n,
      v = f(x);
    if (Math.abs(v) < EPS) out.push(x);
    else if (Math.abs(pv) >= EPS && pv * v < 0) {
      let lo = px,
        hi = x,
        flo = pv;
      for (let k = 0; k < 50; k++) {
        const mid = (lo + hi) / 2,
          fm = f(mid);
        if (flo * fm <= 0) hi = mid;
        else {
          lo = mid;
          flo = fm;
        }
      }
      out.push((lo + hi) / 2);
    }
    px = x;
    pv = v;
  }
  return out;
}

// Line lengths in the half wavelength starting at `start` that are worth choosing:
//  'resistive': the input impedance has no reactance (lowest or highest R on the line)
//  'unitR'    : the input resistance equals Z0, so one series L or C finishes the match
function usefulLengths(gL, lambda, alpha, Z0, start = 0) {
  const m = mag(gL);
  if (m < 0.005 || m > 0.995) return [];
  const G = d => gammaAt(gL, d, lambda, alpha),
    out = [];
  const add = (kind, f) => {
    for (const d of roots(f, start, start + lambda / 2, 720)) out.push({ d, kind, z: zFromGamma(G(d), Z0) });
  };
  add('resistive', d => G(d).im);
  add('unitR', d => {
    const g = G(d);
    return g.re * g.re + g.im * g.im - g.re;
  });
  return out.sort((a, b) => a.d - b.d);
}

// Sine and cosine integrals by power series (fine for x up to about 12).
// Sine and cosine integrals: power series for small x, asymptotic series beyond (the power series loses precision there).
function siciLarge(x) {
  let f = 0,
    g = 0,
    tf = 1 / x,
    tg = 1 / (x * x);
  for (let n = 0; n < 30; n++) {
    const nf = (-tf * (2 * n + 1) * (2 * n + 2)) / (x * x),
      ng = (-tg * (2 * n + 2) * (2 * n + 3)) / (x * x);
    f += tf;
    g += tg;
    if (Math.abs(nf) >= Math.abs(tf)) break; // stop at the smallest term
    tf = nf;
    tg = ng;
  }
  return { si: Math.PI / 2 - f * Math.cos(x) - g * Math.sin(x), ci: f * Math.sin(x) - g * Math.cos(x) };
}
function Si(x) {
  if (x > 16) return siciLarge(x).si;
  let sum = 0,
    term = x;
  for (let n = 0; n < 80; n++) {
    sum += term / (2 * n + 1);
    term *= (-x * x) / ((2 * n + 2) * (2 * n + 3));
  }
  return sum;
}
function Ci(x) {
  if (x > 16) return siciLarge(x).ci;
  let sum = 0.5772156649015329 + Math.log(x),
    term = (-x * x) / 2;
  for (let n = 1; n < 80; n++) {
    sum += term / (2 * n);
    term *= (-x * x) / ((2 * n + 1) * (2 * n + 2));
  }
  return sum;
}

// Feedpoint impedance of a thin, straight, centre-fed dipole in free space (induced-EMF method).
// L = tip-to-tip length in metres, a = wire radius in metres. Near a full wavelength and its multiples the plain
// method divides by zero (no current at the feed point); the x term caps it at what a lossy-line model of the
// wire gives there, a few thousand ohms. It changes nothing at a half wave and very little below 0.8 wavelengths.
function dipoleZ(fMHz, L, a) {
  const k = (2 * Math.PI * fMHz) / C_M_MHZ,
    kl = k * L,
    s = Math.sin(kl),
    c = Math.cos(kl),
    EUL = 0.5772156649015329;
  const Rm =
    60 * (EUL + Math.log(kl) - Ci(kl) + 0.5 * s * (Si(2 * kl) - 2 * Si(kl)) + 0.5 * c * (EUL + Math.log(kl / 2) + Ci(2 * kl) - 2 * Ci(kl)));
  const Xm = 30 * (2 * Si(kl) + c * (2 * Si(kl) - Si(2 * kl)) - s * (2 * Ci(kl) - Ci(2 * kl) - Ci((2 * k * a * a) / L)));
  const s2 = Math.sin(kl / 2) ** 2,
    x = Rm / Math.max(100, 120 * (Math.log(L / a) - 1)),
    d = s2 + x * x * (1 - s2);
  return { R: Rm / d, X: Xm / d };
}

// Tip-to-tip length (metres) at which that dipole has no reactance.
function resonantLength(fMHz, a) {
  const l0 = C_M_MHZ / fMHz;
  return roots(L => dipoleZ(fMHz, L, a).X, 0.4 * l0, 0.52 * l0, 60)[0];
}

// Feedpoint impedance from length for each antenna model the page offers. len in metres as the user
// measures it (tip to tip, height, wire length or circumference). All of these are approximations.
function antennaZ(m, fMHz, len, a) {
  const l0 = C_M_MHZ / fMHz;
  if (m.t === 'wires') return wiresZ({ ...m, a }, fMHz); // a wire shape the user drew: solved for its currents
  if (m.t === 'dipole') {
    // dipole formula, scaled; mul 2 turns a vertical's height into its dipole twin
    const z = dipoleZ(fMHz, len * m.mul, a),
      rg = m.rg || 0; // m.rg: ground loss in ohms (verticals)
    return { R: z.R * m.k + rg, X: z.X * m.k, Rrad: z.R * m.k, Rloss: 0, Rgnd: rg };
  }
  if (m.t === 'ocf') {
    // wire fed m.feed of the way along: two open-ended sections in series
    // Each section is a lossy line whose loss stands for the radiation, as in the end-fed model below. It resonates
    // at every half-wave multiple and is very high wherever the feed point lands on a current null (the 3rd, 6th...).
    const n1 = (len * m.feed) / (l0 / 2) + 0.015,
      n2 = (len * (1 - m.feed)) / (l0 / 2) + 0.015,
      n = n1 + n2; // half waves, with end effect
    const rr = n < 1 ? 73 * n * n : 73 + 30 * Math.log(n); // radiation resistance at a current peak
    const zc = Math.max(150, 60 * (Math.log(len / a) - 1)),
      x = rr / zc;
    const coth = (u, v) => {
      const d = Math.cosh(2 * u) - Math.cos(2 * v);
      return [Math.sinh(2 * u) / d, -Math.sin(2 * v) / d];
    };
    const [r1, x1] = coth((x * n1) / n, Math.PI * n1),
      [r2, x2] = coth((x * n2) / n, Math.PI * n2),
      k = m.ratio || 1; // m.ratio: balun, e.g. 4
    return { R: (zc * (r1 + r2)) / k, X: (zc * (x1 + x2)) / k };
  }
  if (m.t === 'endfed') {
    // wire fed at its end: an open-ended 450 ohm line whose loss is the radiation
    // n = number of half waves on the wire. The open ends make it act 0.03 of a half wave longer than it measures, so
    // each harmonic lands a little higher than an exact multiple. m.comp: a commercial unit whose compensating coil or
    // capacitor pulls the harmonics back into line.
    const n = m.comp ? len / (0.485 * l0) : len / (l0 / 2) + 0.03;
    const rr = n < 1 ? 73 * n : 73 + 30 * Math.log(n); // radiation resistance at a current peak: 73, 94, 106, 115 ...
    const x = rr / 450,
      y = Math.PI * n,
      dn = Math.cosh(2 * x) - Math.cos(2 * y);
    const k = m.ratio || 1; // transformer at the feedpoint, e.g. 49 for a 49:1 unun
    // m.lk: stray (leakage) inductance of the transformer's windings in uH, as the coax sees it. The small capacitor
    // in the box holds it off up to about 30 MHz; from 45 MHz it is all there, and the transformer stops matching.
    const xl = m.lk ? 2 * Math.PI * fMHz * m.lk * Math.min(1, (fMHz / 45) ** 4) : 0;
    return { R: (450 * Math.sinh(2 * x)) / dn / k, X: (-450 * Math.sin(2 * y)) / dn / k + xl };
  }
  if (m.t === 'loaded') {
    // short whip plus a coil that tunes it at height m.h0 wavelengths, with coil loss
    const mul = m.dip ? 1 : 2; // m.dip: a shortened dipole (coil in each leg) instead of a whip
    const f0 = m.f0 || fMHz; // m.f0: the frequency the coil was chosen for. Away from it the coil is a fixed inductance.
    const z = dipoleZ(fMHz, mul * len, a),
      xc = (-dipoleZ(f0, (mul * m.h0 * C_M_MHZ) / f0, a).X * fMHz) / f0;
    const rl = m.q ? xc / mul / m.q : m.rloss; // m.q: coil quality factor, loss resistance = coil reactance / Q
    const rg = m.rg || 0; // m.rg: ground and mount loss in ohms (whips)
    return { R: z.R / mul + rl + rg, X: (z.X + xc) / mul, Rrad: z.R / mul, Rloss: rl, Rgnd: rg, Xcoil: xc / mul };
  }
  if (m.t === 'bazooka') {
    // double bazooka: a fat dipole with two shorted coax stubs across the feedpoint
    const z = dipoleZ(fMHz, len, m.a || a);
    const stub = (len * 0.25 * m.vf) / 0.486; // each stub: a quarter wave in the coax when this ideal wire is resonant (0.486 wavelengths)
    const B = 2 * m.z0 * Math.tan((2 * Math.PI * stub) / (l0 * m.vf)); // the two stubs in series, ohms of reactance
    const dn = z.R * z.R + (z.X + B) * (z.X + B); // z in parallel with jB
    return { R: (z.R * B * B) / dn, X: (B * (z.R * z.R + z.X * (z.X + B))) / dn };
  }
  if (m.t === 'slot') {
    // slot in a metal sheet: Booker's relation with the matching strip dipole,
    const z = dipoleZ(fMHz, len, m.aw || a),
      d = z.R * z.R + z.X * z.X; // Zslot = (377/2)^2 / Zdipole. m.aw: a slot w wide pairs with a wire of radius w/4
    const q = (35476 * Math.sin(Math.PI * m.feed) ** 2) / d; // feeding nearer an end (m.feed of the length) lowers it
    return { R: q * z.R, X: -q * z.X };
  }
  if (m.t === 'jpole') {
    // J-pole: a half-wave radiator fed at its end through a quarter-wave stub
    // len = the long element (stub + radiator). The radiator's end impedance (the end-fed model above) sits across
    // the open top of the stub, a line of m.z0 ohms and velocity factor m.vf, m.stub long and shorted at the bottom.
    // The coax taps on m.tap above the short. Two figures follow the conductor's thickness (radius a): zc, the radiator's
    // own impedance as a line, and end, how much longer it acts than it measures, in half waves. They run on a straight
    // line through two fitted points, chosen so that the match lands on the usual published 2 m sizes: 1/2 in copper
    // pipe (58 in / 19.25 in / tap near 3 in) and wire in ladder line (54 in / 16.75 in / tap near 1.4 in).
    // m.zc and m.end, when given, replace them.
    const thin = Math.log(l0 / 2 / a) - 5.0778, // 0 for 1/2 in pipe on 2 m, 1.856 for 2 mm wire
      zc = m.zc || Math.min(900, Math.max(250, 365 + 193.9 * thin)),
      end = m.end || Math.min(0.24, Math.max(0.08, 0.12 + 0.0377 * thin));
    const rad = Math.max(0.01 * l0, len - m.stub),
      n = rad / (l0 / 2) + end;
    const rr = n < 1 ? 73 * n : 73 + 30 * Math.log(n);
    const x = rr / zc,
      y = Math.PI * n,
      dn = Math.cosh(2 * x) - Math.cos(2 * y);
    const ar = (zc * Math.sinh(2 * x)) / dn,
      ax = (-zc * Math.sin(2 * y)) / dn; // at the radiator's bottom end
    const z0 = m.z0,
      b = (2 * Math.PI) / (m.vf * l0),
      tap = Math.min(m.tap, m.stub),
      t1 = Math.tan(b * (m.stub - tap)),
      B = z0 * Math.tan(b * tap);
    const ni = ax + z0 * t1,
      dr = z0 - ax * t1,
      di = ar * t1,
      dd = dr * dr + di * di; // down the upper part: z0 (Za + j z0 t1) / (z0 + j Za t1)
    const ur = (z0 * (ar * dr + ni * di)) / dd,
      ux = (z0 * (ni * dr - ar * di)) / dd;
    const pd = ur * ur + (ux + B) * (ux + B); // in parallel with the shorted lower part, jB
    return { R: (ur * B * B) / pd, X: (B * (ur * ur + ux * (ux + B))) / pd, Rend: ar, Xend: ax };
  }
  if (m.t === 'loop') {
    // full-wave loop, rule-of-thumb fit around 1005/f feet
    const c0 = 306.3 / fMHz;
    return { R: 115 * (len / c0) ** 2, X: 2 * 8 * 115 * (len / c0 - 1) };
  }
  if (m.t === 'magloop') {
    // small transmitting loop, tuned by a capacitor and fed through a coupling loop
    // len = circumference. Radiation resistance 197 (C/wavelength)^4, copper loss from the skin effect, and the loop's
    // inductance. The capacitor is set to resonate it at m.f0; the coupling is taken as a perfect match there.
    const MU = 4e-7 * Math.PI,
      r = len / (2 * Math.PI),
      f0 = m.f0 || fMHz,
      Lh = MU * r * (Math.log((8 * r) / a) - 2);
    const rr = f => 197 * ((len * f) / C_M_MHZ) ** 4,
      rl = f => (len / (2 * Math.PI * a)) * Math.sqrt((Math.PI * f * 1e6 * MU) / 5.8e7);
    const w = 2 * Math.PI * fMHz * 1e6,
      w0 = 2 * Math.PI * f0 * 1e6,
      r0 = rr(f0) + rl(f0),
      k = 50 / r0;
    return {
      R: k * (rr(fMHz) + rl(fMHz)),
      X: k * (w * Lh - (w0 * w0 * Lh) / w),
      Rrad: rr(fMHz),
      Rloss: rl(fMHz),
      Rgnd: 0,
      Lh,
      C: 1 / (w0 * w0 * Lh),
      Q: (w0 * Lh) / r0,
    };
  }
  if (m.t === 'dual') {
    // dual-band whip with a phasing coil, as the coax sees it after the base match
    // The base match is taken as ideal for the standard dimensions (m.len0, m.pos0, m.coil0) at the middle of each band:
    // a part across the feed point that cancels the leftover reactance there, then a transformer to 50 ohms.
    // Below 255 MHz the 2 m half of the match is in play, above it the 70 cm half. It is then fixed: trim the whip and the match is off.
    const f0 = fMHz < DUAL_SPLIT_MHZ ? 146 : 446,
      key = f0 + ',' + a + ',' + m.len0 + ',' + m.pos0 + ',' + m.coil0;
    const adm = z => {
      const d = z.R * z.R + z.X * z.X;
      return [z.R / d, -z.X / d];
    };
    const net = dualNet[key] || (dualNet[key] = adm(dualRaw({ pos: m.pos0, coil: m.coil0 }, f0, m.len0, a)));
    const z = dualRaw(m, fMHz, len, a),
      rg = m.rg || 0,
      [g, b] = adm({ R: z.R + rg, X: z.X });
    const gr = g / net[0] / 50,
      br = (b - net[1] * (net[1] > 0 ? f0 / fMHz : fMHz / f0)) / net[0] / 50,
      d = gr * gr + br * br;
    return { R: gr / d, X: -br / d, Rrad: z.R, Rloss: 0, Rgnd: rg };
  }
}
// Dual-band whip: a vertical with a small coil part-way up (m.pos of the way, m.coil microhenries). Each section is
// treated as a line whose loss stands for the radiation; the current is a standing wave, zero at the tip and
// unbroken through the coil. dualI gives that current up the whip, dualField its far-field strength at an elevation
// (with the ground's mirror image), dualRaw the impedance at the base before any matching.
const DUAL_SPLIT_MHZ = 255; // below this the whip's 2 m matching is in play, above it the 70 cm
const dualNet = {};
function dualI(m, fMHz, len, a) {
  const k = (2 * Math.PI * fMHz) / C_M_MHZ,
    l1 = len * m.pos,
    l2 = len - l1;
  const zc = Math.max(150, 60 * (Math.log((2 * len) / a) - 1)),
    xc = 2 * Math.PI * fMHz * m.coil;
  const s2 = Math.sin(k * l2),
    c2 = Math.cos(k * l2),
    n = Math.max(48, Math.ceil(len * k * 8)),
    dz = len / n,
    I = [];
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz;
    I.push(z >= l1 ? Math.sin(k * (len - z)) : s2 * Math.cos(k * (l1 - z)) - ((xc * s2 - zc * c2) / zc) * Math.sin(k * (l1 - z)));
  }
  return { I, dz, k, zc, xc, l1, l2 };
}
function dualField(c, sinEl) {
  let s = 0;
  for (let i = 0; i < c.I.length; i++) s += c.I[i] * Math.cos(c.k * (i + 0.5) * c.dz * sinEl);
  return Math.sqrt(Math.max(0, 1 - sinEl * sinEl)) * Math.abs(s) * c.dz * c.k * 2;
}
function dualRaw(m, fMHz, len, a) {
  const c = dualI(m, fMHz, len, a);
  let p = 0,
    i2 = 0;
  for (let e = 0.5; e < 90; e++) {
    const r = (e * Math.PI) / 180;
    p += (dualField(c, Math.sin(r)) ** 2 * Math.cos(r) * Math.PI) / 180;
  }
  for (const v of c.I) i2 += v * v * c.dz;
  const al = (15 * p) / i2 / (2 * c.zc); // nepers per metre: the loss that stands for the radiated power
  const coth = (u, v) => {
    const d = Math.cosh(2 * u) - Math.cos(2 * v);
    return [Math.sinh(2 * u) / d, -Math.sin(2 * v) / d];
  };
  let [tr, ti] = coth(al * c.l2, c.k * c.l2);
  tr *= c.zc;
  ti = ti * c.zc + c.xc; // top section, then the coil
  const [hr, hi] = coth(al * c.l1, c.k * c.l1),
    hd = hr * hr + hi * hi,
    th = [hr / hd, -hi / hd]; // and down the lower section to the base
  const nr = tr + c.zc * th[0],
    ni = ti + c.zc * th[1],
    dr = c.zc + tr * th[0] - ti * th[1],
    di = tr * th[1] + ti * th[0],
    dd = dr * dr + di * di;
  return { R: (c.zc * (nr * dr + ni * di)) / dd, X: (c.zc * (ni * dr - nr * di)) / dd };
}
// Far-field strength of a straight wire in the direction whose angle to the wire has cosine c (not normalised).
// lenWl: wire length in wavelengths. feed: where it is fed, 0 = one end, 0.5 = the centre.
// The current is taken as a standing wave that is zero at both ends and continuous at the feed point.
function wirePattern(lenWl, feed, c) {
  const k = 2 * Math.PI,
    L = lenWl,
    l1 = feed * L,
    l2 = L - l1;
  let a1 = 0,
    a2 = 1;
  if (l1 > 1e-9) {
    a1 = Math.sin(k * l2);
    a2 = Math.sin(k * l1);
    if (Math.hypot(a1, a2) < 1e-9) {
      a1 = l2 * Math.cos(k * l2);
      a2 = l1 * Math.cos(k * l1);
    } // both halves a whole number of half waves
  }
  const n = Math.max(40, Math.ceil(L * 40)),
    dz = L / n;
  let re = 0,
    im = 0;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz,
      cur = z < l1 ? a1 * Math.sin(k * z) : a2 * Math.sin(k * (L - z));
    re += cur * Math.cos(k * z * c);
    im += cur * Math.sin(k * z * c);
  }
  return Math.sqrt(Math.max(0, 1 - c * c)) * Math.hypot(re, im) * dz;
}
// What flat, perfectly conducting ground does to a horizontal wire hWl wavelengths up, at elevation angle el (radians):
// the reflection adds to or cancels the direct signal.
function groundFactor(hWl, el) {
  return 2 * Math.abs(Math.sin(2 * Math.PI * hWl * Math.sin(el)));
}
// ---- wire solver: currents on a bent wire by the method of moments ----------------------------------------
// The wire is one path through the points pts ([x, y, z] in metres, z up from the ground), fed in series at one of
// its inner points. It is cut into short segments. The current is a chain of overlapping triangles, one per
// junction between two segments, so it runs smoothly round bends and is zero at the two free ends. The field each
// triangle makes along the wire (vector potential from the current, scalar potential from the charge where the
// current changes) is weighed by every other triangle, and the currents are solved so that the field along the
// wire cancels everywhere except at the feed, where it adds up to the applied volt. (Galerkin's method with the
// thin-wire kernel. The simpler pulse scheme of early MININEC is cheaper but puts bent wires several percent high.)
// ground: null for free space, or [re, im], the strength of the wire's mirror image in the ground: [1, 0] for a
// perfect ground, a little less and slightly turned for real soil (see groundImage), which is what puts the
// ground's loss into the feed-point impedance.
const ETA0 = 376.730313668;
// psi2: the integrals of e^(-jkR) / R and of u x e^(-jkR) / R along the straight piece A to B (u runs 0 to 1 from A
// to B), seen from the point r. R includes the wire radius a, so it never reaches zero. The 1/R parts are done
// exactly; what is left is smooth and takes four points. Returns [re, im, re of the u part, im of the u part].
const GL4 = [
  [0.0694318442029737, 0.173927422568727],
  [0.330009478207572, 0.326072577431273],
  [0.669990521792428, 0.326072577431273],
  [0.930568155797026, 0.173927422568727],
];
function wirePsi(rx, ry, rz, A, B, k, a) {
  const ux = B[0] - A[0],
    uy = B[1] - A[1],
    uz = B[2] - A[2],
    L = Math.hypot(ux, uy, uz);
  const dx = rx - A[0],
    dy = ry - A[1],
    dz = rz - A[2],
    t0 = (dx * ux + dy * uy + dz * uz) / L;
  const h2 = Math.max(0, dx * dx + dy * dy + dz * dz - t0 * t0) + a * a,
    h = Math.sqrt(h2);
  const i0 = Math.asinh((L - t0) / h) + Math.asinh(t0 / h); // integral of 1/R
  let re = i0,
    im = 0,
    re1 = (Math.sqrt((L - t0) ** 2 + h2) - Math.sqrt(t0 * t0 + h2) + t0 * i0) / L,
    im1 = 0; // and of (s/L)/R
  for (const [x, w] of GL4) {
    const s = x * L - t0,
      R = Math.sqrt(s * s + h2),
      kR = k * R,
      hs = Math.sin(kR / 2),
      cr = (w * L * (-2 * hs * hs)) / R,
      ci = (-w * L * Math.sin(kR)) / R; // cos(kR) - 1 = -2 sin^2(kR/2)
    re += cr;
    im += ci;
    re1 += x * cr;
    im1 += x * ci;
  }
  return [re, im, re1, im1];
}
// Cut the path into segments no longer than segMax. Returns the points P along the wire (every corner is one),
// and which of them is the feed.
function wireMesh(pts, feed, segMax) {
  const P = [pts[0]];
  let feedNode = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const A = pts[i],
      B = pts[i + 1],
      L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]),
      n = Math.max(2, Math.ceil(L / segMax));
    if (i === feed) feedNode = P.length - 1;
    for (let j = 1; j <= n; j++) P.push([A[0] + ((B[0] - A[0]) * j) / n, A[1] + ((B[1] - A[1]) * j) / n, A[2] + ((B[2] - A[2]) * j) / n]);
  }
  return { P, feedNode };
}
// Solve a complex linear system in place (Gaussian elimination with row swaps). A: rows of [re, im] pairs flattened.
function solveComplex(Ar, Ai, br, bi, n) {
  for (let c = 0; c < n; c++) {
    let p = c,
      best = 0;
    for (let r = c; r < n; r++) {
      const v = Ar[r * n + c] ** 2 + Ai[r * n + c] ** 2;
      if (v > best) {
        best = v;
        p = r;
      }
    }
    if (p !== c) {
      for (let j = c; j < n; j++) {
        let t = Ar[c * n + j];
        Ar[c * n + j] = Ar[p * n + j];
        Ar[p * n + j] = t;
        t = Ai[c * n + j];
        Ai[c * n + j] = Ai[p * n + j];
        Ai[p * n + j] = t;
      }
      let t = br[c];
      br[c] = br[p];
      br[p] = t;
      t = bi[c];
      bi[c] = bi[p];
      bi[p] = t;
    }
    const pr = Ar[c * n + c],
      pi = Ai[c * n + c],
      pd = pr * pr + pi * pi;
    for (let r = c + 1; r < n; r++) {
      const ar = Ar[r * n + c],
        ai = Ai[r * n + c];
      if (ar === 0 && ai === 0) continue;
      const fr = (ar * pr + ai * pi) / pd,
        fi = (ai * pr - ar * pi) / pd;
      for (let j = c + 1; j < n; j++) {
        const xr = Ar[c * n + j],
          xi = Ai[c * n + j];
        Ar[r * n + j] -= fr * xr - fi * xi;
        Ai[r * n + j] -= fr * xi + fi * xr;
      }
      br[r] -= fr * br[c] - fi * bi[c];
      bi[r] -= fr * bi[c] + fi * br[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let sr = br[r],
      si = bi[r];
    for (let j = r + 1; j < n; j++) {
      sr -= Ar[r * n + j] * br[j] - Ai[r * n + j] * bi[j];
      si -= Ar[r * n + j] * bi[j] + Ai[r * n + j] * br[j];
    }
    const pr = Ar[r * n + r],
      pi = Ai[r * n + r],
      pd = pr * pr + pi * pi;
    br[r] = (sr * pr + si * pi) / pd;
    bi[r] = (si * pr - sr * pi) / pd;
  }
}
// rPerM: loss resistance of the wire itself, ohms per metre.
// The currents and feed-point impedance. Returns { R, X, P, Ir, Ii, feedNode, ... }: Ir/Ii is the current at each
// point of P (zero at both ends) for one volt at the feed.
function wireSolve(pts, feed, fMHz, a, ground, segMax, rPerM) {
  const k = (2 * Math.PI * fMHz) / 299.792458,
    { P, feedNode } = wireMesh(pts, feed, segMax || 299.792458 / fMHz / 20);
  const M = P.length - 1,
    n = M - 1; // M segments, n unknown currents (points 1 .. M-1)
  const C = [],
    len = [],
    dir = [];
  for (let j = 0; j < M; j++) {
    const A = P[j],
      B = P[j + 1],
      L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    C.push([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]);
    len.push(L);
    dir.push([(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L]);
  }
  // For every pair of segments (i seen, j carrying current): the double integral of the kernel with weights 1, u
  // (along i), u' (along j) and u u'. V..: the vector-potential part, already times the cosine between the two
  // directions (its image has the level part reversed). Q: the charge part (its image has the opposite charge).
  const MM = M * M,
    Vr = [0, 1, 2, 3].map(() => new Float64Array(MM)),
    Vi = [0, 1, 2, 3].map(() => new Float64Array(MM)),
    Qr = new Float64Array(MM),
    Qi = new Float64Array(MM);
  for (let i = 0; i < M; i++)
    for (let j = 0; j < M; j++) {
      const di = dir[i],
        dj = dir[j],
        dot = di[0] * dj[0] + di[1] * dj[1] + di[2] * dj[2],
        dotI = -di[0] * dj[0] - di[1] * dj[1] + di[2] * dj[2],
        ix = i * M + j;
      for (const [x, w] of GL4) {
        const rx = P[i][0] + (P[i + 1][0] - P[i][0]) * x,
          ry = P[i][1] + (P[i + 1][1] - P[i][1]) * x,
          rz = P[i][2] + (P[i + 1][2] - P[i][2]) * x,
          wl = w * len[i];
        const p = wirePsi(rx, ry, rz, P[j], P[j + 1], k, a),
          t = [p[0], p[1], p[0] * x, p[1] * x, p[2], p[3], p[2] * x, p[3] * x]; // 1, u, u', u u'
        for (let q = 0; q < 4; q++) {
          Vr[q][ix] += wl * dot * t[2 * q];
          Vi[q][ix] += wl * dot * t[2 * q + 1];
        }
        Qr[ix] += wl * p[0];
        Qi[ix] += wl * p[1];
        if (ground) {
          const g = wirePsi(rx, ry, -rz, P[j], P[j + 1], k, a),
            gr = ground[0],
            gi = ground[1];
          const u = [g[0], g[1], g[0] * x, g[1] * x, g[2], g[3], g[2] * x, g[3] * x];
          for (let q = 0; q < 4; q++) {
            Vr[q][ix] += wl * dotI * (gr * u[2 * q] - gi * u[2 * q + 1]);
            Vi[q][ix] += wl * dotI * (gr * u[2 * q + 1] + gi * u[2 * q]);
          }
          Qr[ix] -= wl * (gr * g[0] - gi * g[1]);
          Qi[ix] -= wl * (gr * g[1] + gi * g[0]);
        }
      }
    }
  // The current is a chain of overlapping triangles, one per inner point: rising along the segment before the point
  // and falling along the one after it, so it is continuous round every bend. The same triangles weigh the field.
  const Zr = new Float64Array(n * n),
    Zi = new Float64Array(n * n),
    c = ETA0 / (4 * Math.PI);
  // weight of each of the four stored integrals for (rising or falling on i) x (rising or falling on j): 1, u, u', u u'
  const W = [
    [
      [0, 0, 0, 1],
      [0, 1, 0, -1],
    ],
    [
      [0, 0, 1, -1],
      [1, -1, -1, 1],
    ],
  ]; // [test falling?][source falling?]
  for (let mi = 0; mi < n; mi++)
    for (let ni = 0; ni < n; ni++) {
      let vr = 0,
        vi = 0,
        sr = 0,
        si = 0;
      for (let tf = 0; tf < 2; tf++)
        for (let sf = 0; sf < 2; sf++) {
          const i = mi + tf,
            j = ni + sf,
            ix = i * M + j,
            w = W[tf][sf],
            sign = ((tf ? -1 : 1) * (sf ? -1 : 1)) / (len[i] * len[j]);
          for (let q = 0; q < 4; q++)
            if (w[q]) {
              vr += w[q] * Vr[q][ix];
              vi += w[q] * Vi[q][ix];
            }
          sr += sign * Qr[ix];
          si += sign * Qi[ix];
        }
      const tr = k * vr - sr / k,
        ti = k * vi - si / k; // Z = j eta / 4 pi x (k x vector part - charge part / k)
      Zr[mi * n + ni] = -c * ti;
      Zi[mi * n + ni] = c * tr;
    }
  if (rPerM)
    for (let mi = 0; mi < n; mi++) {
      // the wire's own resistance, shared out over the triangles
      Zr[mi * n + mi] += (rPerM * (len[mi] + len[mi + 1])) / 3;
      if (mi + 1 < n) {
        Zr[mi * n + mi + 1] += (rPerM * len[mi + 1]) / 6;
        Zr[(mi + 1) * n + mi] += (rPerM * len[mi + 1]) / 6;
      }
    }
  const Ir = new Float64Array(n),
    Ii = new Float64Array(n);
  Ir[feedNode - 1] = 1;
  solveComplex(Zr, Zi, Ir, Ii, n);
  const fr = Ir[feedNode - 1],
    fi = Ii[feedNode - 1],
    fd = fr * fr + fi * fi;
  const outR = new Float64Array(M + 1),
    outI = new Float64Array(M + 1);
  for (let i = 0; i < n; i++) {
    outR[i + 1] = Ir[i];
    outI[i + 1] = Ii[i];
  }
  return { R: fr / fd, X: -fi / fd, P, Ir: outR, Ii: outI, feedNode, k, C, len, dir };
}
// Strength of the mirror image in real ground, for the currents on the wire: (n - 1) / (n + 1), where n is the
// square root of the soil's complex permittivity. That is the reflection of a wave going straight down, which is
// the path between a wire and its own image, and it is what puts the ground's loss into the feed-point impedance.
// A stand-in for the full (Sommerfeld) ground calculation: fair for wires a tenth of a wavelength up or more,
// optimistic for wires lying close to the soil.
function groundImage(fMHz, eps, sigma) {
  if (!isFinite(eps)) return [1, 0];
  const ei = -sigma / (2 * Math.PI * fMHz * 1e6 * 8.8541878128e-12),
    mag = Math.sqrt(Math.hypot(eps, ei)),
    ang = Math.atan2(ei, eps) / 2;
  const nr = mag * Math.cos(ang),
    ni = mag * Math.sin(ang),
    d = (nr + 1) ** 2 + ni * ni;
  return [((nr - 1) * (nr + 1) + ni * ni) / d, (ni * (nr + 1) - (nr - 1) * ni) / d];
}
// Reflection from real ground at elevation angle el (radians): [horizontal re, im, vertical re, im].
// eps: relative permittivity, sigma: conductivity in S/m. eps = Infinity is a perfect ground.
function groundReflect(el, fMHz, eps, sigma) {
  if (!isFinite(eps)) return [-1, 0, 1, 0];
  const er = eps,
    ei = -sigma / (2 * Math.PI * fMHz * 1e6 * 8.8541878128e-12),
    s = Math.sin(el),
    c2 = Math.cos(el) ** 2;
  const mr0 = er - c2,
    mag = Math.sqrt(Math.hypot(mr0, ei)),
    ang = Math.atan2(ei, mr0) / 2,
    qr = mag * Math.cos(ang),
    qi = mag * Math.sin(ang); // sqrt(eps - cos^2)
  const div = (ar, ai, br, bi) => {
    const d = br * br + bi * bi;
    return [(ar * br + ai * bi) / d, (ai * br - ar * bi) / d];
  };
  const h = div(s - qr, -qi, s + qr, qi),
    v = div(er * s - qr, ei * s - qi, er * s + qr, ei * s + qi);
  return [h[0], h[1], v[0], v[1]];
}
// Gain (as a power ratio over an isotropic radiator, for the power going into the feed point) in the direction
// az, el (radians; az from the x axis, el above the horizon). gnd: null for free space, or { eps, sigma }.
function wireGain(sol, az, el, fMHz, gnd) {
  const { P, Ir, Ii, C, len, dir, k, feedNode } = sol,
    ce = Math.cos(el),
    se = Math.sin(el),
    ca = Math.cos(az),
    sa = Math.sin(az);
  const rf = gnd ? groundReflect(el, fMHz, gnd.eps, gnd.sigma) : null;
  let tr = 0,
    ti = 0,
    pr = 0,
    pi = 0; // theta (upright) and phi (level) parts of the field
  for (let q = 1; q < P.length - 1; q++)
    for (const [j, A, B] of [
      [q - 1, C[q - 1], P[q]],
      [q, P[q], C[q]],
    ]) {
      const d = dir[j],
        l = len[j] / 2,
        x = (A[0] + B[0]) / 2,
        y = (A[1] + B[1]) / 2,
        z = (A[2] + B[2]) / 2;
      const hz = d[0] * ca + d[1] * sa,
        th = d[2] * ce - hz * se,
        ph = -d[0] * sa + d[1] * ca;
      const p0 = k * (x * ce * ca + y * ce * sa),
        p1 = p0 + k * z * se,
        c1 = Math.cos(p1),
        s1 = Math.sin(p1);
      const ar = Ir[q] * l,
        ai = Ii[q] * l,
        er = ar * c1 - ai * s1,
        ei = ar * s1 + ai * c1; // current x length x phase
      tr += th * er;
      ti += th * ei;
      pr += ph * er;
      pi += ph * ei;
      if (rf) {
        const p2 = p0 - k * z * se,
          c2 = Math.cos(p2),
          s2 = Math.sin(p2),
          gr = ar * c2 - ai * s2,
          gi = ar * s2 + ai * c2;
        const tv = d[2] * ce + hz * se; // upright part keeps its sign in the reflection, level part flips
        tr += tv * (rf[2] * gr - rf[3] * gi);
        ti += tv * (rf[2] * gi + rf[3] * gr);
        pr += ph * (rf[0] * gr - rf[1] * gi);
        pi += ph * (rf[0] * gi + rf[1] * gr);
      }
    }
  const fr = Ir[feedNode],
    fi = Ii[feedNode],
    pin = 0.5 * fr; // one volt at the feed: power in = Re(V I*) / 2
  return (4 * Math.PI * ((k * k * ETA0) / (32 * Math.PI * Math.PI)) * (tr * tr + ti * ti + pr * pr + pi * pi)) / pin;
}
// A whole custom wire antenna as the coax sees it. m: { pts, feed (index of the fed point), a (wire radius, m),
// vf (insulation makes the wire act longer: 1 for bare), gnd ({ eps, sigma }), seg (longest segment, m),
// rl (extra loss, ohms per metre), np, ns (transformer turns), lk (leakage inductance, uH, in series on the wire
// side), cp (winding and stray capacitance, pF), rp (core loss as a resistance across the winding, ohms), lm
// (winding inductance, uH); cp, rp and lm sit across the wire side and 0 leaves each out }.
// Returns R and X at the coax, Rw and Xw at the wire, eff (share of the power that gets past the core loss) and sol.
function wiresZ(m, fMHz) {
  const w = 2 * Math.PI * fMHz * 1e6,
    copper = (2.61e-7 * Math.sqrt(fMHz * 1e6)) / (2 * Math.PI * m.a); // skin-effect resistance of copper
  const sol = wireSolve(
    m.pts,
    m.feed,
    fMHz * (m.vf || 1),
    m.a,
    m.gnd ? groundImage(fMHz, m.gnd.eps, m.gnd.sigma) : null,
    m.seg,
    copper + (m.rl || 0),
  );
  // across the winding: Y = 1/Zwire + jwC + 1/Rp + 1/jwLm
  const d = sol.R * sol.R + sol.X * sol.X,
    gw = sol.R / d;
  const yr = gw + (m.rp ? 1 / m.rp : 0),
    yi = -sol.X / d + w * (m.cp || 0) * 1e-12 - (m.lm ? 1 / (w * m.lm * 1e-6) : 0),
    yd = yr * yr + yi * yi;
  const n2 = ((m.ns || 1) / (m.np || 1)) ** 2;
  return { R: yr / yd / n2, X: (-yi / yd + w * (m.lk || 0) * 1e-6) / n2, Rw: sol.R, Xw: sol.X, eff: gw / yr, sol };
}
// MATH-END
