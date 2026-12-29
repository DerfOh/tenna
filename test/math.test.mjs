// Checks js/math.js (pure functions, no page access) against textbook cases.
// Run: node test/math.test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = readFileSync(new URL('../js/math.js', import.meta.url), 'utf8');
const M = new Function(
  src +
    `
  return { wirePattern, groundFactor, lNetworks, antennaZ, wireSolve, wireGain, wiresZ, groundImage, groundReflect, dualI, dualField, dualRaw, Si, Ci, dipoleZ, resonantLength, roots, usefulLengths, wavelength, gammaFromZ, zFromGamma, alphaNpPerM, gammaAt, mag, swr, returnLoss, seriesEquiv };`,
)();

const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b}, got ${a}`);
const zin = (R, X, Z0, lenWl, lossDb = 0, lam = 10) =>
  M.zFromGamma(M.gammaAt(M.gammaFromZ(R, X, Z0), lenWl * lam, lam, M.alphaNpPerM(lossDb)), Z0);

let n = 0;
const test = (name, fn) => {
  fn();
  n++;
  console.log('ok  ' + name);
};

test('wavelength: 14.2 MHz, VF 0.66 is 13.93 m', () => near(M.wavelength(14.2, 0.66), 13.934, 0.001));
test('wavelength: 300 MHz in free space is about 1 m', () => near(M.wavelength(299.792458, 1), 1));

test('gamma: matched load is 0', () => near(M.mag(M.gammaFromZ(50, 0, 50)), 0));
test('gamma: short is -1, open is +1', () => {
  near(M.gammaFromZ(0, 0, 50).re, -1);
  near(M.gammaFromZ(Infinity, 0, 50).re, 1);
  near(M.gammaFromZ(1e9, 0, 50).re, 1, 1e-6);
});
test('gamma: 100 ohm on 50 is 1/3, SWR 2, RL 9.54 dB', () => {
  const g = M.gammaFromZ(100, 0, 50);
  near(g.re, 1 / 3);
  near(g.im, 0);
  near(M.swr(g), 2);
  near(M.returnLoss(g), 9.5424, 1e-3);
});
test('gamma <-> Z round trip for a complex load', () => {
  const z = M.zFromGamma(M.gammaFromZ(45, -90, 75), 75);
  near(z.R, 45);
  near(z.X, -90);
});
test('pure reactance sits on the rim', () => near(M.mag(M.gammaFromZ(0, 37, 50)), 1));

test('quarter wave: 100 ohm on 50 ohm line becomes 25 ohm', () => {
  const z = zin(100, 0, 50, 0.25);
  near(z.R, 25);
  near(z.X, 0);
});
test('quarter wave: complex load inverts, Zin = Z0^2 / ZL', () => {
  const z = zin(45, -90, 50, 0.25),
    d = 45 * 45 + 90 * 90;
  near(z.R, (2500 * 45) / d);
  near(z.X, (2500 * 90) / d);
});
test('quarter wave: short looks open', () => {
  const z = zin(0, 0, 50, 0.25);
  assert.ok(!(z.R < 1e9), `expected open, got ${z.R}`);
});
test('quarter wave: open looks like a short', () => {
  const z = zin(Infinity, 0, 50, 0.25);
  near(z.R, 0);
  near(z.X, 0);
});
test('eighth wave: short looks like +jZ0, open like -jZ0', () => {
  let z = zin(0, 0, 50, 0.125);
  near(z.R, 0);
  near(z.X, 50);
  z = zin(Infinity, 0, 50, 0.125);
  near(z.R, 0);
  near(z.X, -50);
});
test('half wave and full wave return the load', () => {
  for (const l of [0.5, 1]) {
    const z = zin(45, -90, 50, l);
    near(z.R, 45, 1e-6);
    near(z.X, -90, 1e-6);
  }
});
test('matched load never moves', () => {
  for (const l of [0, 0.1, 0.25, 0.37, 1]) {
    const z = zin(75, 0, 75, l, 3);
    near(z.R, 75);
    near(z.X, 0);
  }
});
test('lossless line keeps SWR constant along its length', () => {
  const gL = M.gammaFromZ(20, 35, 50);
  for (const d of [0, 1.3, 4.4, 9.9]) near(M.swr(M.gammaAt(gL, d, 10, 0)), M.swr(gL), 1e-9);
});
test('rotation is clockwise toward the generator', () => {
  const g = M.gammaAt({ re: 0.5, im: 0 }, 0.5, 10, 0); // 0.05 wavelength = -36 degrees
  near((Math.atan2(g.im, g.re) * 180) / Math.PI, -36);
});
test('loss: 3 dB/100 ft over 100 ft improves return loss by 6 dB', () => {
  const gL = M.gammaFromZ(150, 0, 50),
    gIn = M.gammaAt(gL, 30.48, 7, M.alphaNpPerM(3));
  near(M.returnLoss(gIn) - M.returnLoss(gL), 6, 1e-9);
});
test('series equivalent: +j50 at 7.9577 MHz is 1 uH; -j50 is 400 pF', () => {
  const f = 50 / (2 * Math.PI); // MHz where 1 uH has 50 ohm
  near(M.seriesEquiv(50, f).value, 1e-6, 1e-12);
  const c = M.seriesEquiv(-50, f);
  assert.equal(c.type, 'C');
  near(c.value, 400e-12, 1e-15);
  assert.equal(M.seriesEquiv(0, 14), null);
});

test('useful lengths: 100 ohm on 50 ohm line', () => {
  const u = M.usefulLengths(M.gammaFromZ(100, 0, 50), 10, 0, 50);
  assert.deepEqual(
    u.map(p => p.kind),
    ['resistive', 'unitR', 'resistive', 'unitR'],
  );
  near(u[0].d, 0);
  near(u[0].z.R, 100);
  near(u[2].d, 2.5);
  near(u[2].z.R, 25, 1e-6);
  const x = 50 / Math.SQRT2; // Z0 (S - 1) / sqrt(S) for SWR 2
  near(u[1].z.R, 50, 1e-6);
  near(u[1].z.X, -x, 1e-6);
  near(u[3].z.R, 50, 1e-6);
  near(u[3].z.X, x, 1e-6);
  near(u[1].d / 10, Math.acos(1 / 3) / (4 * Math.PI), 1e-9); // |G|^2 = Re G at angle -acos(1/3)
});
test('useful lengths: complex load gives two resistive points, Z0*SWR and Z0/SWR', () => {
  const gL = M.gammaFromZ(45, -90, 50),
    s = M.swr(gL);
  const r = M.usefulLengths(gL, 10, 0, 50)
    .filter(p => p.kind === 'resistive')
    .map(p => p.z.R)
    .sort((a, b) => a - b);
  assert.equal(r.length, 2);
  near(r[0], 50 / s, 1e-6);
  near(r[1], 50 * s, 1e-5);
});
test('useful lengths: none for matched, short or open loads', () => {
  for (const [R, X] of [
    [50, 0],
    [0, 0],
    [Infinity, 0],
    [0, 80],
  ])
    assert.equal(M.usefulLengths(M.gammaFromZ(R, X, 50), 10, 0, 50).length, 0);
});
test('useful lengths: search can start at a minimum run, lossless repeats every half wave', () => {
  const gL = M.gammaFromZ(45, -90, 50),
    base = M.usefulLengths(gL, 10, 0, 50),
    far = M.usefulLengths(gL, 10, 0, 50, 132);
  assert.equal(far.length, base.length);
  for (const p of far) assert.ok(p.d >= 132 && p.d < 137);
  const frac = l => l.map(p => p.d % 5).sort((a, b) => a - b);
  frac(far).forEach((d, i) => near(d, frac(base)[i], 1e-6));
});
test('useful lengths: on a lossy line the far-out R = Z0 lengths really give R = Z0', () => {
  const gL = M.gammaFromZ(45, -90, 50),
    a = M.alphaNpPerM(1.5);
  const far = M.usefulLengths(gL, 10, a, 50, 100).filter(p => p.kind === 'unitR');
  assert.equal(far.length, 2);
  for (const p of far) near(M.zFromGamma(M.gammaAt(gL, p.d, 10, a), 50).R, 50, 1e-6);
});
test('Si and Ci match tabulated values', () => {
  near(M.Si(Math.PI), 1.851937, 1e-6);
  near(M.Si(2 * Math.PI), 1.418152, 1e-6);
  near(M.Ci(1), 0.337404, 1e-6);
  near(M.Ci(2 * Math.PI), -0.022561, 1e-6);
  near(M.Si(10), 1.658348, 1e-6);
});
test('dipole: exact half wave is 73.1 + j42.5 ohms', () => {
  const z = M.dipoleZ(14.2, (0.5 * 299.792458) / 14.2, 0.001);
  near(z.R, 73.13, 0.02);
  near(z.X, 42.54, 0.02);
});
test('dipole: short one has tiny resistance and large capacitive reactance', () => {
  const z = M.dipoleZ(14.2, (0.1 * 299.792458) / 14.2, 0.001);
  near(z.R, 20 * Math.PI ** 2 * 0.01, 0.15);
  assert.ok(z.X < -500, 'X = ' + z.X);
});
test('dipole: resonant a few percent short of a half wave, at about 70 ohms', () => {
  const l0 = 299.792458 / 14.2,
    L = M.resonantLength(14.2, 0.001),
    z = M.dipoleZ(14.2, L, 0.001);
  assert.ok(L / l0 > 0.46 && L / l0 < 0.495, 'L = ' + L / l0);
  near(z.X, 0, 1e-6);
  assert.ok(z.R > 60 && z.R < 73, 'R = ' + z.R);
});
test('dipole: longer than resonant is inductive, shorter is capacitive, R rises with length', () => {
  const l0 = 299.792458 / 50,
    z = f => M.dipoleZ(50, f * l0, 0.001);
  assert.ok(z(0.44).X < 0 && z(0.52).X > 0);
  assert.ok(z(0.3).R < z(0.45).R && z(0.45).R < z(0.6).R);
});
test('antenna models: vertical is half its dipole twin; folded is four times', () => {
  const l0 = 299.792458 / 7.15,
    d = M.dipoleZ(7.15, 0.47 * l0, 0.001);
  const v = M.antennaZ({ t: 'dipole', k: 0.5, mul: 2 }, 7.15, 0.235 * l0, 0.001);
  near(v.R, d.R / 2);
  near(v.X, d.X / 2);
  near(M.antennaZ({ t: 'dipole', k: 4, mul: 1 }, 7.15, 0.47 * l0, 0.001).R, 4 * d.R);
});
test('antenna models: off-centre-fed wire resonates on every half-wave multiple except where the feed is on a current null', () => {
  const m = { t: 'ocf', feed: 1 / 3 },
    f = 3.6,
    l0 = 299.792458 / f,
    Z = w => M.antennaZ(m, f, w * l0, 0.001);
  const res = M.roots(w => Z(w).X, 0.4, 2.2, 3000).filter(w => Z(w * 1.002).X > Z(w * 0.998).X); // rising through zero
  near(res[0], 0.485, 0.004);
  near(res[1], 0.985, 0.004);
  near(res[res.length - 1], 1.985, 0.004);
  assert.ok(Z(res[0]).R > 85 && Z(res[0]).R < 110, 'fundamental R = ' + Z(res[0]).R); // about 73 / 0.75
  assert.ok(Z(res[1]).R > 105 && Z(res[1]).R < 150, '2nd harmonic R = ' + Z(res[1]).R);
  assert.ok(Z(1.485).R > 2000, '3rd harmonic should be very high, R = ' + Z(1.485).R);
  near(M.antennaZ({ ...m, ratio: 4 }, f, res[0] * l0, 0.001).R, Z(res[0]).R / 4, 1e-9);
});
test('antenna models: end-fed wire is thousands of ohms at a half wave, tens at a quarter wave', () => {
  const l0 = 299.792458 / 14.2,
    e = { t: 'endfed' };
  const h = M.antennaZ(e, 14.2, 0.485 * l0),
    q = M.antennaZ(e, 14.2, 0.235 * l0);
  assert.ok(h.R > 2000 && h.R < 3200, 'R = ' + h.R);
  near(h.X, 0, 1e-6);
  assert.ok(q.R > 30 && q.R < 60, 'R = ' + q.R);
  near(q.X, 0, 1e-6);
  assert.ok(M.antennaZ(e, 14.2, 0.5 * l0).X < 0 && M.antennaZ(e, 14.2, 0.47 * l0).X > 0);
});
test('antenna models: loaded whip is resonant at its design length, capacitive when shortened', () => {
  const l0 = 299.792458 / 28.4,
    m = { t: 'loaded', h0: 0.06, rloss: 12 };
  const z = M.antennaZ(m, 28.4, 0.06 * l0, 0.001);
  near(z.X, 0, 1e-9);
  assert.ok(z.R > 12 && z.R < 16, 'R = ' + z.R);
  assert.ok(M.antennaZ(m, 28.4, 0.05 * l0, 0.001).X < 0);
});
test('antenna models: full-wave loop is 115 ohms and resonant at 1005/f feet', () => {
  const z = M.antennaZ({ t: 'loop' }, 14.2, 1005 / 14.2 / 3.280839895);
  near(z.R, 115, 0.1);
  near(z.X, 0, 0.5);
});
test('dipole on its 3rd harmonic: finite, resonant near 1.45 wavelengths', () => {
  const l0 = 299.792458 / 21.2,
    x = f => M.dipoleZ(21.2, f * l0, 0.001).X;
  assert.ok(x(1.38) < 0 && x(1.52) > 0, x(1.38) + ' ' + x(1.52));
  const r = M.dipoleZ(21.2, 1.45 * l0, 0.001).R;
  assert.ok(r > 80 && r < 140, 'R = ' + r);
});
test('antenna models: the 49:1 transformer stops matching above HF', () => {
  const m = { t: 'endfed', ratio: 49, comp: 1, lk: 0.2 },
    ideal = { t: 'endfed', ratio: 49, comp: 1 },
    wire = 0.485 * (299.792458 / 3.75),
    s = f => {
      const z = M.antennaZ(m, f, wire, 0.001),
        g = Math.sqrt(((z.R - 50) ** 2 + z.X ** 2) / ((z.R + 50) ** 2 + z.X ** 2));
      return (1 + g) / (1 - g);
    };
  for (const f of [3.75, 7.5, 15]) near(M.antennaZ(m, f, wire, 0.001).X, M.antennaZ(ideal, f, wire, 0.001).X, 1.5); // HF barely moves
  assert.ok(s(3.75) < 1.6 && s(7.5) < 2.5, 'HF still matched: ' + s(3.75) + ', ' + s(7.5));
  for (const f of [146, 223.5, 433]) assert.ok(s(f) > 10, f + ' MHz SWR ' + s(f));
});
test('antenna models: EFHW with 49:1 is near 50 ohms on the fundamental and on harmonics', () => {
  const m = { t: 'endfed', ratio: 49, comp: 1 },
    wire = (0.485 * 299.792458) / 3.6; // cut for 3.6 MHz, compensated unit
  for (const [f, lo, hi] of [
    [3.6, 50, 65],
    [7.2, 38, 50],
    [14.4, 30, 42],
    [28.8, 25, 36],
  ]) {
    const z = M.antennaZ(m, f, wire);
    near(z.X, 0, 1e-6);
    assert.ok(z.R > lo && z.R < hi, f + ' MHz R = ' + z.R);
  }
});
test('L-network tuner: every answer turns the impedance into Z0', () => {
  for (const [R, X] of [
    [25, 30],
    [200, -100],
    [12, -80],
    [50, 40],
    [600, 250],
  ]) {
    const sols = M.lNetworks(R, X, 50, 7.15);
    assert.ok(sols.length >= 2, `${R} ${X}: ${sols.length} answers`);
    for (const o of sols) {
      let r, x;
      const inv = (a, b) => {
        const d = a * a + b * b;
        return [a / d, -b / d];
      };
      if (o.side === 'antenna') {
        const [g, b] = inv(R, X);
        [r, x] = inv(g, b + o.Bs);
        x += o.Xs;
      } else {
        const [g, b] = inv(R, X + o.Xs);
        [r, x] = inv(g, b + o.Bs);
      }
      near(r, 50, 1e-6);
      near(x, 0, 1e-6);
    }
  }
  const o = M.lNetworks(200, 0, 50, 7.15).find(o => o.Xs > 0 && o.Bs > 0); // textbook: 200 to 50 ohms needs Q = sqrt(3)
  near(o.Xs, 50 * Math.sqrt(3), 1e-9);
  near(o.shunt.value * 1e12, (Math.sqrt(3) / 200 / (2 * Math.PI * 7.15e6)) * 1e12, 1e-6);
});
test('antenna models: double bazooka resonates near a half wave at about 70 ohms, flatter than a dipole', () => {
  const m = { t: 'bazooka', vf: 0.66, z0: 50, a: 0.0025 },
    f = 7.15,
    l0 = 299.792458 / f,
    X = L => M.antennaZ(m, f, L, 0.001).X;
  const res = M.roots(X, 0.43 * l0, 0.5 * l0, 80)[0];
  assert.ok(res > 0.47 * l0 && res < 0.495 * l0, 'resonant at ' + res / l0);
  const z = M.antennaZ(m, f, res, 0.001);
  assert.ok(z.R > 55 && z.R < 85, 'R = ' + z.R);
  const bz = Math.abs(M.antennaZ(m, f * 1.02, res, 0.001).X),
    dp = Math.abs(M.dipoleZ(f * 1.02, res, 0.0025).X - M.dipoleZ(f, res, 0.0025).X);
  assert.ok(bz < dp, bz + ' vs ' + dp);
});
test('antenna models: shortened loaded dipole is resonant at its design length with low resistance', () => {
  const m = { t: 'loaded', dip: 1, h0: 0.3, rloss: 6 },
    l0 = 299.792458 / 14.2,
    z = M.antennaZ(m, 14.2, 0.3 * l0, 0.001);
  near(z.X, 0, 1e-9);
  assert.ok(z.R > 15 && z.R < 40, 'R = ' + z.R);
});
test('antenna models: slot is about 500 ohms at the centre, 50 ohms a tenth of the way along, and reads backwards', () => {
  const f = 146,
    l0 = 299.792458 / f,
    m = { t: 'slot', feed: 0.5 },
    X = L => M.antennaZ(m, f, L, 0.001).X;
  const res = M.roots(X, 0.43 * l0, 0.5 * l0, 80)[0],
    z = M.antennaZ(m, f, res, 0.001);
  assert.ok(z.R > 450 && z.R < 560, 'R = ' + z.R);
  assert.ok(X(res * 1.03) < 0 && X(res * 0.97) > 0, 'longer should be capacitive');
  near(M.antennaZ({ t: 'slot', feed: 0.1 }, f, res, 0.001).R, z.R * Math.sin(Math.PI * 0.1) ** 2, 1e-9);
});
test('Si and Ci: known values, and the large-x branch joins the series smoothly', () => {
  near(M.Si(1), 0.946083070367183, 1e-12);
  near(M.Ci(1), 0.337403922900968, 1e-12);
  near(M.Si(20), 1.54824170104344, 1e-6);
  near(M.Ci(20), 0.044419820845353, 1e-6);
  near(M.Si(50), 1.551617072485309, 1e-9);
  near(M.Ci(50), -0.005628386324116, 1e-9);
  near(M.Si(16.0001), M.Si(15.9999), 1e-4);
  near(M.Ci(16.0001), M.Ci(15.9999), 1e-4);
});
test('wire pattern: half-wave dipole matches the textbook shape', () => {
  const b = M.wirePattern(0.5, 0.5, 0);
  near(M.wirePattern(0.5, 0.5, Math.cos(Math.PI / 3)) / b, Math.cos(Math.PI / 4) / Math.sin(Math.PI / 3), 1e-3);
  assert.ok(M.wirePattern(0.5, 0.5, 0.9999) / b < 0.02, 'null off the ends');
  near(M.wirePattern(0.5, 0, 0.5) / M.wirePattern(0.5, 0, 0), M.wirePattern(0.5, 0.5, 0.5) / b, 1e-9); // end-fed half wave is the same shape
});
test('wire pattern: a full wave fed at the end has a null broadside, fed in the centre it peaks there', () => {
  const peak = f => Math.max(...Array.from({ length: 201 }, (_, i) => M.wirePattern(1, f, (i - 100) / 100)));
  assert.ok(M.wirePattern(1, 0, 0) / peak(0) < 1e-3);
  near(M.wirePattern(1, 0.5, 0) / peak(0.5), 1, 1e-9);
});
test('ground reflection: half a wavelength up peaks at 30 degrees and cancels at the horizon', () => {
  near(M.groundFactor(0.5, Math.PI / 6), 2, 1e-12);
  near(M.groundFactor(0.5, 0), 0, 1e-12);
  near(M.groundFactor(0.25, Math.PI / 2), 2, 1e-12);
});
test('loading coil Q: higher Q means less loss resistance, and the coil is a fixed inductance away from its design frequency', () => {
  const f0 = 14.2,
    len = (0.3 * 299.792458) / f0,
    m = q => ({ t: 'loaded', dip: 1, h0: 0.3, q, f0 });
  const lo = M.antennaZ(m(50), f0, len, 0.001),
    hi = M.antennaZ(m(400), f0, len, 0.001);
  near(lo.X, 0, 1e-9);
  near(hi.X, 0, 1e-9);
  near(lo.Rloss, 8 * hi.Rloss, 1e-9);
  near(lo.Rloss, lo.Xcoil / 50, 1e-9);
  near(lo.Rrad, hi.Rrad, 1e-12);
  assert.ok(M.antennaZ(m(200), f0 * 1.02, len, 0.001).X > 5 && M.antennaZ(m(200), f0 * 0.98, len, 0.001).X < -5);
});
test('dipole: finite and a few thousand ohms at a full wavelength, untouched at a half wave', () => {
  const l0 = 299.792458 / 14.2,
    z = M.dipoleZ(14.2, l0, 0.001);
  assert.ok(z.R > 2000 && z.R < 12000, 'R = ' + z.R);
  assert.ok(Math.abs(z.X) < 12000, 'X = ' + z.X);
  assert.ok(M.dipoleZ(14.2, 2 * l0, 0.001).R < 20000 && M.dipoleZ(14.2, 3 * l0, 0.001).R < 30000);
  near(M.dipoleZ(14.2, 0.5 * l0, 0.001).R, 73.13, 0.02);
});
test('dipole: thicker elements resonate shorter, in line with the usual K-factor charts', () => {
  const f = 146,
    l0 = 299.792458 / f,
    K = ratio => M.roots(L => M.dipoleZ(f, L, (0.48 * l0) / ratio / 2).X, 0.4 * l0, 0.52 * l0, 300)[0] / (l0 / 2);
  near(K(5000), 0.972, 0.006);
  near(K(100), 0.945, 0.01);
  assert.ok(K(20) < K(100) && K(100) < K(1000));
});
test('end-fed wire without compensation: each harmonic lands a little higher than an exact multiple', () => {
  const e = { t: 'endfed' },
    f1 = 3.56,
    wire = (0.485 * 299.792458) / f1;
  near(M.antennaZ(e, f1, wire).X, 0, 1e-6);
  near(M.antennaZ(e, (f1 * 1.97) / 0.97, wire).X, 0, 1e-6); // 2nd: 1.6% above twice the fundamental
  assert.ok(M.antennaZ(e, 2 * f1, wire).X > 0); // at exactly twice, the wire reads long
  near(M.antennaZ({ t: 'endfed', comp: 1 }, 2 * f1, wire).X, 0, 1e-6); // a compensated unit lines up
});
test('vertical: ground loss adds straight onto the feed resistance and is reported separately', () => {
  const m = { t: 'dipole', k: 0.5, mul: 2 },
    len = (0.243 * 299.792458) / 7.15,
    z0 = M.antennaZ(m, 7.15, len, 0.001),
    z = M.antennaZ({ ...m, rg: 12 }, 7.15, len, 0.001);
  near(z.R, z0.R + 12, 1e-9);
  near(z.X, z0.X, 1e-9);
  near(z.Rrad, z0.R, 1e-9);
  near(z.Rgnd, 12, 1e-12);
});
test('dual-band whip: with no coil it is a plain quarter-wave vertical', () => {
  const z = M.dualRaw({ pos: 0.5, coil: 0 }, 146, 299.792458 / 146 / 4, 0.0016);
  near(z.R, 36.5, 1.5);
  near(z.X, 0, 1);
});
test('dual-band whip: matched on both bands at the standard size, and detuned by trimming', () => {
  const m = { t: 'dual', len0: 0.84, pos0: 0.5, coil0: 0.25, pos: 0.5, coil: 0.25 };
  for (const f of [146, 446]) {
    const z = M.antennaZ(m, f, 0.84, 0.0016);
    near(z.R, 50, 1e-6);
    near(z.X, 0, 1e-6);
  }
  const z = M.antennaZ(m, 146, 0.78, 0.0016);
  assert.ok(M.swr(M.gammaFromZ(z.R, z.X, 50)) > 1.5);
});
test('dual-band whip: the coil puts the 70 cm signal on the horizon, a bare whip sends it upward', () => {
  const peak = coil => {
    const c = M.dualI({ pos: 0.5, coil }, 446, 0.84, 0.0016);
    let b = 0,
      at = 0;
    for (let e = 0; e <= 90; e++) {
      const v = M.dualField(c, Math.sin((e * Math.PI) / 180));
      if (v > b) {
        b = v;
        at = e;
      }
    }
    return at;
  };
  assert.ok(peak(0.25) <= 3);
  assert.ok(peak(0) >= 20);
});
test('magnetic loop: 1 m across in 1/2 in tube on 20 m is tuned, matched, sharp and partly efficient', () => {
  const z = M.antennaZ({ t: 'magloop', f0: 14.2 }, 14.2, Math.PI, 0.00635);
  near(z.R, 50, 1e-9);
  near(z.X, 0, 1e-6);
  near(z.Rrad, 0.096, 0.005);
  near(z.C * 1e12, 45, 3);
  assert.ok(z.Q > 800 && z.Q < 2500);
  const eff = z.Rrad / (z.Rrad + z.Rloss);
  assert.ok(eff > 0.4 && eff < 0.7);
  const off = M.antennaZ({ t: 'magloop', f0: 14.2 }, 14.25, Math.PI, 0.00635); // 50 kHz away it is far off tune
  assert.ok(M.swr(M.gammaFromZ(off.R, off.X, 50)) > 10);
});

// ---- wire solver (method of moments) ----
const WL = 29.9792458,
  wdip = (lenWl, h, gnd, seg = 40, rPerM = 0) =>
    M.wireSolve(
      [
        [(-lenWl * WL) / 2, 0, h],
        [0, 0, h],
        [(lenWl * WL) / 2, 0, h],
      ],
      1,
      10,
      1e-4 * WL,
      gnd,
      WL / seg,
      rPerM,
    );
const wSky = (sol, gnd, lo) => {
  let pk = 0,
    tot = 0;
  for (let e = lo + 0.5; e < 90; e++)
    for (let az = 1; az < 360; az += 2) {
      const g = M.wireGain(sol, (az * Math.PI) / 180, (e * Math.PI) / 180, 10, gnd);
      pk = Math.max(pk, g);
      tot += g * Math.cos((e * Math.PI) / 180) * (Math.PI / 180) * ((2 * Math.PI) / 180);
    }
  return [10 * Math.log10(pk), tot / (4 * Math.PI)];
};
test('wire solver: a thin half-wave dipole in free space is about 78 + j42 ohms', () => {
  const z = wdip(0.5, 10, null);
  near(z.R, 78, 4);
  near(z.X, 42, 5);
});
test('wire solver: it resonates near 0.485 wavelengths at about 71 ohms', () => {
  let lo = 0.44,
    hi = 0.5;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    wdip(m, 10, null).X < 0 ? (lo = m) : (hi = m);
  }
  near(lo, 0.485, 0.004);
  near(wdip(lo, 10, null).R, 71.5, 2.5);
});
test('wire solver: the answer settles as the segments get shorter', () => {
  const a = wdip(0.48, 10, null, 20),
    b = wdip(0.48, 10, null, 80);
  near(a.R, b.R, 2.5);
  near(a.X, b.X, 6);
}); // 6 ohms of reactance is a quarter of a percent in frequency
test('wire solver: free-space dipole gain is 2.15 dBi and all the power fed in is radiated', () => {
  const [g, p] = wSky(wdip(0.485, 10, null), null, -90);
  near(g, 2.15, 0.08);
  near(p, 1, 0.01);
});
test('wire solver: over perfect ground the power still balances, and height changes the resistance as the books say', () => {
  const q = wdip(0.485, 0.25 * WL, [1, 0]),
    [g, p] = wSky(q, { eps: Infinity, sigma: 0 }, 0);
  near(p, 1, 0.01);
  near(q.R, 85, 6); // about 85 ohms a quarter wave up
  near(wdip(0.485, 0.1 * WL, [1, 0]).R, 22, 4); // and far lower close to the ground
  assert.ok(g > 7 && g < 8, `gain a quarter wave up ${g}`);
});
test('wire solver: resistance in the wire adds to the feed resistance', () =>
  near(wdip(0.485, 10, null, 40, 1).R - wdip(0.485, 10, null).R, 7.3, 1));
test('wire solver: a right-angle bend does not upset the answer as the segments get shorter', () => {
  const q = (0.485 * WL) / 4,
    pts = [
      [-q, 0, 6 - q],
      [-q, 0, 6],
      [0, 0, 6],
      [q, 0, 6],
      [q, 0, 6 - q],
    ]; // a dipole with both ends hanging down
  const fres = seg => {
    let lo = 9,
      hi = 12;
    for (let i = 0; i < 30; i++) {
      const f = (lo + hi) / 2;
      M.wireSolve(pts, 2, f, 0.001, null, WL / seg, 0).X < 0 ? (lo = f) : (hi = f);
    }
    return lo;
  };
  const coarse = fres(16),
    fine = fres(64);
  near(coarse / fine, 1, 0.006); // within 0.6% (the simple pulse scheme is 4% out here)
  assert.ok(fine > 10.2 && fine < 10.5, `bending the ends down raises the resonance a few percent: ${fine}`);
});
test('wire solver: a bent wire gives the same answer listed from either end', () => {
  const pts = [
      [0, 0, 8],
      [6, 0, 12],
      [6, 5, 12],
      [14, 5, 9],
    ],
    a = M.wireSolve(pts, 1, 10, 0.001, [1, 0], 0.6, 0),
    b = M.wireSolve([...pts].reverse(), 2, 10, 0.001, [1, 0], 0.6, 0);
  near(a.R, b.R, 1e-6 * Math.abs(a.R) + 1e-6);
  near(a.X, b.X, 1e-6 * Math.abs(a.X) + 1e-6);
});
test('real ground: reflections reduce to a perfect mirror, and soil loses power', () => {
  assert.deepEqual(M.groundImage(7, Infinity, 0), [1, 0]);
  assert.deepEqual(M.groundReflect(0.5, 7, Infinity, 0), [-1, 0, 1, 0]);
  const g = M.groundImage(3.75, 13, 0.005);
  assert.ok(Math.hypot(...g) > 0.6 && Math.hypot(...g) < 0.9);
  const r = M.groundReflect(1e-4, 7, 13, 0.005);
  near(r[0], -1, 0.01);
  near(r[2], -1, 0.01); // grazing: both polarisations cancel at the horizon
  const m = {
    t: 'wires',
    pts: [
      [-0.2425 * WL, 0, 0.15 * WL],
      [0, 0, 0.15 * WL],
      [0.2425 * WL, 0, 0.15 * WL],
    ],
    feed: 1,
    gnd: { eps: 13, sigma: 0.005 },
    seg: WL / 40,
  };
  const z = M.antennaZ(m, 10, 0, 1e-4 * WL),
    [gain, sky] = wSky(z.sol, m.gnd, 0);
  assert.ok(sky > 0.5 && sky < 0.85, `radiated share ${sky}`);
  assert.ok(gain > 5 && gain < 7.5, `gain ${gain}`);
});
test('transformer: turns ratio, leakage and core loss', () => {
  const base = {
      t: 'wires',
      pts: [
        [-7, 0, 9],
        [0, 0, 9],
        [7, 0, 9],
      ],
      feed: 1,
      gnd: null,
      seg: 0.7,
    },
    z1 = M.antennaZ(base, 10, 0, 0.001),
    z2 = M.antennaZ({ ...base, np: 2, ns: 14 }, 10, 0, 0.001);
  near(z2.R, z1.R / 49, 1e-9);
  near(z2.X, z1.X / 49, 1e-9);
  near(z1.eff, 1, 1e-12);
  near(M.antennaZ({ ...base, lk: 10 }, 10, 0, 0.001).X - z1.X, 2 * Math.PI * 10e6 * 10e-6, 1e-6);
  const z3 = M.antennaZ({ ...base, rp: z1.Rw }, 10, 0, 0.001);
  assert.ok(z3.eff < 0.75 && z3.eff > 0.3);
});

test('J-pole: the usual published 2 m sizes come out matched', () => {
  const IN = 0.0254,
    swr = z => {
      const g = Math.sqrt(((z.R - 50) ** 2 + z.X ** 2) / ((z.R + 50) ** 2 + z.X ** 2));
      return (1 + g) / (1 - g);
    };
  const copper = { t: 'jpole', z0: 200, vf: 0.97, zc: 365, end: 0.12 },
    ladder = { t: 'jpole', z0: 400, vf: 0.9, zc: 725, end: 0.19 };
  assert.ok(
    swr(M.antennaZ({ ...copper, stub: 19.25 * IN, tap: 2.9 * IN }, 146, 58.2 * IN, 0.001)) < 1.15,
    'copper pipe: 58 in, 19.25 in, tap 2.9 in',
  );
  assert.ok(
    swr(M.antennaZ({ ...ladder, stub: 16.75 * IN, tap: 1.45 * IN }, 146, 53.8 * IN, 0.001)) < 1.15,
    'ladder line: 54 in, 16.75 in, tap 1.45 in',
  );
  // without zc and end, they follow the conductor: 1/2 in pipe and 2 mm wire give the two fitted builds back
  const sameAs = (m, a) => {
    const u = { stub: 19 * IN, tap: 2 * IN },
      p = M.antennaZ({ ...m, ...u }, 146, 56 * IN, 0.001),
      q = M.antennaZ({ t: 'jpole', z0: m.z0, vf: m.vf, ...u }, 146, 56 * IN, a);
    near(q.R / p.R, 1, 0.01);
    near(q.X, p.X, 1);
  };
  sameAs(copper, 0.0064);
  sameAs(ladder, 0.001);
  const at = tap => M.antennaZ({ ...copper, stub: 19.25 * IN, tap: tap * IN }, 146, 58.2 * IN, 0.001).R;
  assert.ok(at(1.5) < at(2.9) && at(2.9) < at(5.8), 'a higher tap gives more resistance');
  const dip = len => {
    let b = [9, 0];
    for (let f = 130; f < 165; f += 0.05) {
      const s = swr(M.antennaZ({ ...copper, stub: 19.25 * IN, tap: 2.9 * IN }, f, len * IN, 0.001));
      if (s < b[0]) b = [s, f];
    }
    return b[1];
  };
  assert.ok(dip(59.5) < dip(58.2) && dip(58.2) < dip(57), 'a longer element tunes lower');
});
test('slot: the satellite dish slot of QST March 2016 (39 in saw cut, fed 4.5 in from the end)', () => {
  const IN = 0.0254,
    m = { t: 'slot', feed: 4.5 / 39, aw: (0.0625 * IN) / 4 },
    swr = z => {
      const g = Math.sqrt(((z.R - 50) ** 2 + z.X ** 2) / ((z.R + 50) ** 2 + z.X ** 2));
      return (1 + g) / (1 - g);
    };
  for (const f of [144.5, 146, 148]) assert.ok(swr(M.antennaZ(m, f, 39 * IN, 0.001)) < 1.5, `under 1.5 : 1 at ${f} MHz`); // measured: under 1.5 : 1 from 144 to 148
  const mid = M.antennaZ({ t: 'slot', feed: 0.5, aw: (0.0625 * IN) / 4 }, 146.7, 39 * IN, 0.001);
  assert.ok(mid.R > 440 && mid.R < 600, `about 500 ohms across the middle: ${mid.R}`);
  near(
    M.antennaZ({ t: 'slot', feed: 0.5 }, 146, 39 * IN, 0.001).R,
    M.antennaZ({ t: 'slot', feed: 0.5, aw: 0.001 }, 146, 39 * IN, 0.005).R,
    1e-9,
  ); // the width, when given, replaces the wire
});
console.log(`\n${n} tests passed`);
