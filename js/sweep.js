// What "antenna length" means for each type, and the SWR graph.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- what "antenna length" measures for each type, and the sizes of its other parts ------
// One sentence per kind of length, chosen by the type's `means` entry. lenFt writes a length (metres) in feet or inches.
const lenFt = m => lenName(m).split(' (')[0];
const MEANS = {
  dipole: (p, L) => `One straight wire, tip to tip, fed in the middle. Each leg is ${lenFt(L / 2)}.`,
  yagi: (p, L) =>
    `This is the driven element only: the one the coax connects to, tip to tip. The other elements are not set here. As a guide, the reflector is about 5% longer (${lenFt(L * 1.05)}) and the first director about 5% shorter (${lenFt(L * 0.95)}).`,
  folded: (p, L) =>
    `The width of the folded loop, end to end. Both parallel wires are this long, so it takes about ${lenFt(2 * L)} of wire.`,
  invV: (p, L) => `Both sloping legs added together, not the distance between the ends on the ground. Each leg is ${lenFt(L / 2)}.`,
  ocf: (p, L) =>
    `The whole wire, end to end. The feed point splits it into a short leg of ${lenFt(L * p.m.feed)} and a long leg of ${lenFt(L * (1 - p.m.feed))}.`,
  endfed: () =>
    'The radiating wire, from the transformer or feed point to the far end. The coax and any counterpoise wire are not counted.',
  bazooka: (p, L) => {
    const st = (L * 0.25 * p.m.vf) / 0.486;
    return `The whole antenna, tip to tip. The coax part in the middle is ${lenFt(2 * st)} (${lenFt(st)} each side of the feed point), and a plain wire tail of ${lenFt(L / 2 - st)} finishes each end.`;
  },
  loadedDipole: (p, L) =>
    `The whole antenna, tip to tip, with the coils in place. Each leg is ${lenFt(L / 2)}; the wire wound into the coils is not counted.`,
  magloop: (p, L) => {
    const z = antZ(p, S.f, L),
      eff = z.Rrad / (z.Rrad + z.Rloss),
      v = Math.sqrt(100 / (z.Rrad + z.Rloss)) * 2 * Math.PI * S.f * 1e6 * z.Lh * Math.SQRT2;
    return (
      `All the way round the loop: as a circle it is ${lenFt(L / Math.PI)} across. On this frequency the tuning capacitor is about ${z.C * 1e12 < 10 ? (z.C * 1e12).toFixed(1) : Math.round(z.C * 1e12)} pF, with about ${v >= 1000 ? (v / 1000).toFixed(1) + ' kV' : Math.round(v) + ' V'} across it at 100 W. ` +
      `About ${eff < 0.095 ? (eff * 100).toFixed(1) : Math.round(eff * 100)}% of the power is radiated; the rest heats the tubing.`
    );
  },
  dual: (p, L) =>
    `The whip from its base to its tip, with the phasing coil in place (${lenFt((L * S.dbPos) / 100)} up). The wire wound into the coil and the matching parts in the base are not counted.`,
  loadedWhip: () => 'The whip from its base to its tip, with the coil in place. The wire wound into the coil is not counted.',
  whip: () => 'The whip from its base to its tip. The vehicle body or ground it works against is not counted.',
  radiator: () => `The upright radiator only. Radials are not counted: make each about a quarter wave, ${lenFt(C_M_MHZ / S.f / 4)}.`,
  loop: (p, L) => `All the wire around the loop. As a square, each side is ${lenFt(L / 4)}; as a triangle, each side is ${lenFt(L / 3)}.`,
  wires: () => {
    const [a, b] = cwSides();
    return `All the wire in the shape above: ${lenFt(a)} on one side of the feed and ${lenFt(b)} on the other.`;
  },
  slot: (p, L) => {
    const fd = slotFeed(p),
      l0 = C_M_MHZ / S.f;
    return (
      `The long dimension of the slot cut in the metal sheet. The coax connects across it ${fd > 0.49 ? 'in the middle' : `${lenFt(L * fd)} from one end`}. ` +
      `The sheet should be at least half a wavelength by three quarters (${lenFt(l0 / 2)} by ${lenFt(0.75 * l0)}); smaller ones have been made to work.`
    );
  },
  jpole: (p, L) =>
    `The long element, from the shorted bottom of the J to the top. Its lowest ${lenFt(S.jStub)} is one side of the matching stub, and the ${lenFt(Math.max(0, L - S.jStub))} above that is the half wave that radiates. ` +
    `The short element is ${lenFt(S.jStub)} long, and the coax connects ${lenFt(S.jTap)} up from the bottom: centre wire to one element, braid to the other.`,
};
const lengthMeans = (p, L) => MEANS[p.means || 'dipole'](p, L);

// ---- SWR against frequency, and coil Q ---------------------------------------
const SW_TOP = 6; // the graph clips here
// Loss controls: coil Q for loaded antennas, ground loss for anything worked against ground, and what they cost.
function renderLossControls(p, loaded, vert) {
  $('qCtl').hidden = !loaded && !vert;
  $('qRows').hidden = !loaded;
  $('rgCtl').hidden = !vert;
  if (loaded || vert) {
    setNum('qN', S.q);
    $('q').value = S.q;
    setNum('rgN', S.rg);
    $('rg').value = S.rg;
    const z = modelOk && antZ(p, S.f, S.antLen),
      eff = z && z.Rrad / (z.Rrad + z.Rloss + z.Rgnd);
    const pct = e => (e < 0.095 ? `${(e * 100).toFixed(1)}%` : `${Math.round(e * 100)}%`);
    $('qOut').textContent = !z
      ? ''
      : loaded
        ? `Coil${p.m.dip ? 's' : ''}: about ${fmtComp({ type: 'L', value: z.Xcoil / (p.m.dip ? 2 : 1) / (2 * Math.PI * S.f * 1e6) }).replace(' coil (inductor)', '')}${p.m.dip ? ' each' : ''}, chosen to tune ${lenName(S.coilLen || S.antLen)} on ${+(S.f0 || S.f).toPrecision(4)} MHz. ` +
          `The coil${p.m.dip ? 's add' : ' adds'} ${ohms(z.Rloss)} Ω of loss${vert ? ` and the ground ${ohms(z.Rgnd)} Ω` : ''}, against ${ohms(z.Rrad)} Ω of useful (radiation) resistance. About ${pct(eff)} of the power is radiated and the rest becomes heat. ` +
          'A higher Q wastes less and makes the SWR dip narrower. Loss makes the dip wider and often makes the SWR look better: see the SWR graph.'
        : `Ground loss adds ${ohms(z.Rgnd)} Ω to ${ohms(z.Rrad)} Ω of useful (radiation) resistance, so about ${pct(eff)} of the power is radiated. ` +
          'Loss in the ground widens the SWR dip and can make the SWR look better: a quarter-wave vertical that reads 1 : 1 on 50 Ω coax usually has about 14 Ω of ground loss.';
  }
}
// SWR against frequency for this antenna, at this length, through this coax.
// Returns the frequencies fs and, for each, v = [SWR at the radio, SWR at the antenna] (null where the model does not hold).
function sweepCalc(p, ant, loaded) {
  const c = CABLES[S.cable];
  const magL = ant && !!p.zoom,
    span = S.span * ((p && p.zoom) || 1); // a magnetic loop's dip is so narrow the window is zoomed in ten times
  const slow = ant && !!p.fixed,
    N = slow ? 80 : 200,
    NR = slow ? 160 : 400; // a solved wire costs far more per point, so it gets fewer
  const f1 = S.f * (1 - span),
    f2 = S.f * (1 + span),
    NONE = { R: NaN, X: NaN };
  const zAt = f => {
    if (!ant) return { R: S.R, X: S.X };
    const [lo, hi] = validRange(p, f);
    return S.antLen >= lo && S.antLen <= hi ? antZ(p, f, S.antLen) : NONE;
  };
  // "Matched at the dip": as if a transformer or matching section at the feed point turned the antenna's resistance
  // at its resonance into the line impedance. This shows the bandwidth of an antenna whatever its raw SWR is.
  let rDip = 0,
    reson = false;
  if (ant) {
    let pz = null,
      bd = Infinity;
    for (let i = 0; i <= NR; i++) {
      const f = f1 + ((f2 - f1) * i) / NR,
        z = zAt(f);
      if (!isFinite(z.X) || !isFinite(z.R)) {
        pz = null;
        continue;
      }
      if (pz && pz.X * z.X <= 0 && pz.X !== z.X && Math.abs(f - S.f) < bd) {
        // reactance changes sign: a resonance
        bd = Math.abs(f - S.f);
        rDip = pz.R + ((z.R - pz.R) * pz.X) / (pz.X - z.X);
        reson = true;
      }
      pz = z;
    }
  }
  const wantMatch = ant && (S.swMatch == null ? loaded : S.swMatch),
    matched = wantMatch && reson && rDip > 0,
    ratio = matched ? S.z0 / rDip : 1;
  const at = f => {
    const z0 = zAt(f),
      z = { R: z0.R * ratio, X: z0.X * ratio };
    if (!isFinite(z.R) || !isFinite(z.X)) return null;
    const loss = c ? c.k1 * Math.sqrt(f) + c.k2 * f : S.loss;
    const gL = gammaFromZ(Math.max(0, z.R), z.X, S.z0),
      gIn = gammaAt(gL, S.len, wavelength(f, S.vf), alphaNpPerM(loss));
    return [swr(radioG(zFromGamma(gIn, S.z0))), swr(gL)];
  };
  const fs = Array.from({ length: N + 1 }, (_, i) => f1 + ((f2 - f1) * i) / N);
  return { N, f1, f2, span, magL, fs, v: fs.map(at), rDip, reson, wantMatch, matched };
}
function renderSweep() {
  const p = cur(),
    ant = !!(p && p.m),
    loaded = ant && p.m.t === 'loaded',
    vert = ant && isVert(p);
  renderLossControls(p, loaded, vert);
  for (const b of $('swSpan').children) b.setAttribute('aria-pressed', +b.dataset.s === S.span);
  const { N, f1, f2, span, magL, fs, v, rDip, reson, wantMatch, matched } = sweepCalc(p, ant, loaded);
  $('swMatchRow').hidden = !ant;
  for (const b of $('swMatch').children) b.setAttribute('aria-pressed', (b.dataset.k === '1') === wantMatch);
  const X = f => 34 + ((f - f1) / (f2 - f1)) * 358,
    Y = sw => 172 - ((Math.min(sw, SW_TOP) - 1) / (SW_TOP - 1)) * 160;
  const g = $('swG');
  g.replaceChildren();
  g.append(el('rect', { x: 34, width: 358, y: Y(3), height: Y(1.5) - Y(3), fill: 'var(--amber, #f59f00)', opacity: 0.13 }));
  g.append(el('rect', { x: 34, width: 358, y: Y(1.5), height: Y(1) - Y(1.5), fill: 'var(--adm)', opacity: 0.22 }));
  for (const sw of [1, 1.5, 2, 3, 4, 5, 6]) {
    g.append(el('line', { class: 'ax', x1: 34, x2: 392, y1: Y(sw), y2: Y(sw) }));
    g.append(el('text', { x: 29, y: Y(sw) + 4, 'text-anchor': 'end' }, sw === SW_TOP ? '6+' : String(sw)));
  }
  const dp = span < 0.03 ? 3 : S.f < 3 ? 3 : S.f < 100 ? 2 : S.f < 1000 ? 1 : 0;
  for (let i = 0; i <= 4; i++) {
    const f = f1 + ((f2 - f1) * i) / 4;
    g.append(el('line', { class: 'ax', x1: X(f), x2: X(f), y1: 12, y2: 176 }));
    g.append(
      el(
        'text',
        { x: X(f), y: 190, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle' },
        f.toFixed(dp) + (i === 4 ? ' MHz' : ''),
      ),
    );
  }
  const path = k => {
    let d = '',
      pen = false;
    v.forEach((q, i) => {
      if (!q) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${X(fs[i]).toFixed(1)} ${Y(q[k]).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  g.append(el('path', { class: 'cv', d: path(1), stroke: 'var(--load)', 'stroke-dasharray': '5 4', opacity: 0.9 }));
  g.append(el('path', { class: 'cv', d: path(0), stroke: 'var(--in)' }));
  g.append(el('line', { x1: X(S.f), x2: X(S.f), y1: 12, y2: 172, stroke: 'var(--ink)', 'stroke-dasharray': '2 3', 'stroke-width': 1 }));
  // words: the dip and how wide it is
  const fm = f => `${f.toFixed(Math.max(dp, 2))} MHz`,
    wide = w => (w < 1 ? `${Math.round(w * 1000)} kHz` : `${w.toFixed(2)} MHz`);
  let iMin = -1;
  v.forEach((q, i) => {
    if (q && (iMin < 0 || q[0] < v[iMin][0])) iMin = i;
  });
  if (!ant) {
    $('swSay').textContent =
      'A typed-in R and X stay the same at every frequency here, so this only shows what the coax does. Pick an antenna type with a length to see its SWR dip.';
    return;
  }
  if (iMin < 0) {
    $('swSay').textContent = 'This antenna is not modelled at this length anywhere in this window.';
    return;
  }
  let a = iMin,
    b = iMin;
  while (a > 0 && v[a - 1] && v[a - 1][0] <= 2) a--;
  while (b < N && v[b + 1] && v[b + 1][0] <= 2) b++;
  // edge markers: where the blue line crosses 2 : 1 on each side of the dip (interpolated between samples)
  const cross = (i, j) => {
    const u = v[i][0],
      w = v[j] ? v[j][0] : u;
    return w === u ? fs[i] : fs[i] + (fs[j] - fs[i]) * clamp((2 - u) / (w - u), 0, 1);
  };
  const eA = a > 0 && v[a - 1] ? cross(a, a - 1) : null,
    eB = b < N && v[b + 1] ? cross(b, b + 1) : null;
  if (v[iMin][0] <= 2) {
    const xa = eA == null ? X(f1) : X(eA),
      xb = eB == null ? X(f2) : X(eB),
      EC = 'var(--adm)';
    g.append(el('rect', { x: xa, width: Math.max(0, xb - xa), y: 12, height: 160, fill: EC, opacity: 0.1 }));
    g.append(el('line', { x1: 34, x2: 392, y1: Y(2), y2: Y(2), stroke: EC, 'stroke-width': 1, 'stroke-dasharray': '6 3' }));
    for (const [e, x, left] of [
      [eA, xa, true],
      [eB, xb, false],
    ])
      if (e != null) {
        g.append(el('line', { x1: x, x2: x, y1: 12, y2: 172, stroke: EC, 'stroke-width': 1.5 }));
        g.append(el('circle', { cx: x, cy: Y(2), r: 3.2, fill: EC }));
        const lab = el('text', { x: left ? x - 3 : x + 3, y: 22, 'text-anchor': left ? 'end' : 'start' }, e.toFixed(Math.max(dp, 2)));
        lab.style.fill = EC;
        lab.style.fontWeight = 600;
        g.append(lab);
      }
    if (eA != null && eB != null && xb - xa > 46) g.append(el('text', { x: (xa + xb) / 2, y: 34, 'text-anchor': 'middle' }, wide(eB - eA)));
  }
  const pre = matched
    ? `Shown as if a transformer or matching section at the feed point matched the antenna's ${ohms(rDip)} Ω to the ${ohms(S.z0)} Ω line${loaded ? ', which is how these are usually set up' : ''}. `
    : wantMatch
      ? 'There is no resonance in this window to match, so this is shown as connected. '
      : '';
  const low = `${magL ? `This window is zoomed in ten times (±${+(span * 100).toFixed(2)}%) because a magnetic loop tunes so sharply. ` : ''}${pre}Lowest SWR at the radio is ${fmtSwr(v[iMin][0])} at ${fm(fs[iMin])}.`;
  $('swSay').textContent =
    v[iMin][0] > 2
      ? `${low} It never gets under 2 : 1 in this window.` +
        (!wantMatch && reson
          ? ' Switch to "Matched at the dip" to see how wide the dip would be with the right match at the feed point.'
          : '')
      : eA == null && eB == null
        ? `${low} It stays under 2 : 1 across this whole window.`
        : eA == null || eB == null
          ? `${low} Under 2 : 1 ${eA == null ? 'up to ' + fm(eB) : 'from ' + fm(eA)}; the rest is outside this window.`
          : `${low} Under 2 : 1 from ${fm(eA)} to ${fm(eB)}, which is ${wide(eB - eA)} wide.`;
}
$('swMatch').addEventListener('click', e => {
  if (e.target.dataset.k) {
    S.swMatch = e.target.dataset.k === '1';
    render();
  }
});
onNum(['rg', 'rgN'], v => {
  S.rg = clamp(v, 0, 60);
});
$('swSpan').addEventListener('click', e => {
  if (e.target.dataset.s) {
    S.span = +e.target.dataset.s;
    render();
  }
});
onNum(['q', 'qN'], v => {
  S.q = clamp(v, 10, 1000);
});
