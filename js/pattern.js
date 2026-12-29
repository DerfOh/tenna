// Radiation pattern and gain.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- radiation pattern ----------------------------------------------------
// Which pattern model fits this antenna type: a level wire (with its feed point), a ground-mounted vertical,
// a Yagi, an upright full-wave loop, a slot in a metal sheet, or none.
// How this type's pattern is drawn: its `pat` entry, with the loop's flat or upright setting folded in.
function patKind(p) {
  if (!p || !p.m || !p.pat) return null;
  if (p.pat.jp) return { ...p.pat, vert: true, mast: true }; // an upright half wave on a mast (not a ground-mounted vertical: no ground loss)
  return p.pat.loop ? { ...p.pat, flat: S.loopFlat } : p.pat;
}
const RAD = Math.PI / 180;
// The middle panel shows the Smith chart, the SWR graph or the pattern plots. The SWR graph is one element: big in
// the middle on its own tab, otherwise under the meters on the right, so it can be watched beside the other two.
let midView = 'chart';
function setMid(v) {
  midView = v;
  for (const b of $('midView').children) b.setAttribute('aria-pressed', b.dataset.v === v);
  for (const id of ['chart', 'chartLegend', 'gridMode', 'gridUnit']) $(id).style.display = v === 'chart' ? '' : 'none';
  $('patPlots').hidden = v !== 'pat';
  $('swMid').hidden = v !== 'sw';
  $(v === 'sw' ? 'swMid' : 'swHome').append($('swBox'));
  $('patShow').textContent = v === 'pat' ? 'Back to the Smith chart' : 'Show the pattern';
}
$('midView').addEventListener('click', e => {
  if (e.target.dataset.v) setMid(e.target.dataset.v);
});
const flatCache = new Map(),
  vCache = new Map();
const cachePut = (m, k, v) => {
  m.set(k, v);
  if (m.size > 24) m.delete(m.keys().next().value);
  return v;
};
// Strength in every direction of a bent or sloping wire, by adding up the current along it. seg: pieces of wire as
// [x, z, tx, tz, current] in wavelengths, z measured from height h. h = null: free space, else the ground's mirror image is added.
function segTable(seg, h, eLo) {
  // seg: [x, z, tx, tz, current] for each short piece of wire, all in the upright x-z plane (lengths in wavelengths).
  // h: height of the origin above the ground, or null for free space. Returns a lookup (az, e) => strength,
  // tabulated every 4° round the compass and every 1° of elevation from eLo to 90.
  // The wire lies in one upright plane, so the pattern is the same either side of it: only half the compass is
  // worked out. The phase of each piece splits into a part that depends on the compass direction (A) and a part
  // that depends only on elevation (B), so the elevation part is worked out once per row.
  const n = seg.length,
    rows = 90 - eLo + 1,
    t = new Float64Array(rows * 90);
  const cB = new Float64Array(n),
    sB = new Float64Array(n);
  for (let e = eLo; e <= 90; e++) {
    const ce = Math.cos(e * RAD),
      rz = Math.sin(e * RAD),
      row = (e - eLo) * 90;
    for (let k = 0; k < n; k++) {
      const B = 2 * Math.PI * (seg[k][1] + (h || 0)) * rz;
      cB[k] = Math.cos(B);
      sB[k] = Math.sin(B);
    }
    for (let i = 0; i <= 45; i++) {
      const rx = ce * Math.cos(i * 4 * RAD);
      let ax = 0,
        bx = 0,
        az2 = 0,
        bz = 0;
      for (let k = 0; k < n; k++) {
        const [x, , tx, tz, c] = seg[k],
          A = 2 * Math.PI * x * rx,
          cA = Math.cos(A),
          sA = Math.sin(A);
        const cc = c * cA * cB[k],
          ss = c * sA * sB[k],
          sc = c * sA * cB[k],
          cs = c * cA * sB[k];
        if (h == null) {
          ax += (cc - ss) * tx;
          bx += (sc + cs) * tx;
          az2 += (cc - ss) * tz;
          bz += (sc + cs) * tz;
        } else {
          ax -= 2 * ss * tx;
          bx += 2 * cs * tx;
          az2 += 2 * cc * tz;
          bz += 2 * sc * tz;
        } // wire plus its image: level part reversed, upright part the same way up
      }
      const dr = ax * rx + az2 * rz,
        di = bx * rx + bz * rz; // the part pointing along the direction does not radiate
      t[row + i] = t[row + ((90 - i) % 90)] = Math.sqrt(Math.max(0, ax * ax + bx * bx + az2 * az2 + bz * bz - dr * dr - di * di));
    }
  }
  return (az, e) => {
    const a = (((az % 360) + 360) % 360) / 4,
      i = Math.floor(a) % 90,
      r = (Math.round(clamp(e, eLo, 90)) - eLo) * 90;
    return t[r + i] + (t[r + ((i + 1) % 90)] - t[r + i]) * (a - Math.floor(a));
  };
}
// The strongest angle reported is the lowest lobe within this fraction of the peak (about half a dB):
// two lobes that close are equal in practice, and the lower one is the one that matters for distance.
const LOBE_PICK = 0.94;
// The pattern of this antenna on frequency f (MHz): strength in any direction, and where it is strongest.
function patCalc(p, kind, f) {
  const lam0 = C_M_MHZ / f,
    hWl = S.h / lam0,
    L = (S.antLen * WIRES[S.wire].k) / lam0;
  const noH = !!((kind.vert && !kind.mast) || kind.slot);
  // strength in a direction: lookup table over the cosine of the angle to the wire, then the ground reflection.
  // Many wavelengths above ground the reflection slices the pattern into layers too thin to draw, so only the overall shape is shown.
  const fine = !noH && !kind.wires && hWl > 6;
  const jr = kind.jp ? Math.max(0.05, L - S.jStub / lam0) : 0; // J-pole: only the part above the stub radiates
  const tabLen = kind.jp ? jr : kind.vert ? 2 * L : kind.loop ? L / 2 : L; // a loop radiates from its two level halves, each half the wire
  const T = Array.from({ length: 401 }, (_, i) =>
    wirePattern(tabLen, kind.vert ? 0.5 : kind.feed == null ? 0.5 : kind.feed, (i - 200) / 200),
  );
  const tab = c => {
    const x = (c + 1) * 200,
      i = Math.min(399, Math.floor(x));
    return T[i] + (T[i + 1] - T[i]) * (x - i);
  };
  // Yagi: elements evenly spaced along the boom, each lagging the one behind it so the signals add up toward
  // the directors (an end-fire arrangement, set so the gain comes out near real Yagis), with the reflector's rear cancellation. A typical shape, not a design.
  const N = S.yagiN,
    kd = 2 * Math.PI * S.yagiD,
    dl = -(kd + (0.3 * Math.PI) / N);
  const boom = c => {
    const ps = (kd * c + dl) / 2,
      d = Math.sin(ps);
    return Math.hypot((Math.abs(d) < 1e-9 ? N : Math.abs(Math.sin(N * ps) / d)) * Math.hypot(0.17, (1 + c) / 2), 0.08 * N);
  }; // the last term: a real Yagi never cancels perfectly off the back
  const side = L / 8,
    hLoop = Math.max(hWl, side + 0.02); // loop: half its height, and its centre cannot be lower than that
  // Flat loop (skywire): a square lying level, fed at the middle of one side. Add up the current round the wire for each direction.
  let flat = null;
  if (kind.flat) {
    const key = L.toFixed(4);
    let flatTab = flatCache.get(key);
    if (!flatTab) {
      flatTab = cachePut(flatCache, key, []);
      const sd = L / 4,
        M = 96,
        seg = [];
      for (let i = 0; i < M; i++) {
        // distance round the wire from the feed point, and where that is on the square
        const d = ((i + 0.5) / M) * L,
          u = (d + sd / 2) % L,
          k = Math.floor(u / sd) % 4,
          t = u - k * sd - sd / 2;
        const [x, y, tx, ty] =
          k === 0 ? [t, -sd / 2, 1, 0] : k === 1 ? [sd / 2, t, 0, 1] : k === 2 ? [-t, sd / 2, -1, 0] : [-sd / 2, -t, 0, -1];
        seg.push([x, y, tx, ty, Math.cos(2 * Math.PI * Math.min(d, L - d))]);
      }
      for (let e = 0; e <= 90; e++)
        for (let az = 0; az < 360; az += 2) {
          const rx = Math.cos(e * RAD) * Math.cos(az * RAD),
            ry = Math.cos(e * RAD) * Math.sin(az * RAD);
          let ax = 0,
            bx = 0,
            ay = 0,
            by = 0;
          for (const [x, y, tx, ty, c] of seg) {
            const ph = 2 * Math.PI * (x * rx + y * ry),
              cr = c * Math.cos(ph),
              ci = c * Math.sin(ph);
            ax += cr * tx;
            bx += ci * tx;
            ay += cr * ty;
            by += ci * ty;
          }
          const dr = ax * rx + ay * ry,
            di = bx * rx + by * ry; // the part pointing along the direction does not radiate
          flatTab.push(Math.sqrt(Math.max(0, ax * ax + bx * bx + ay * ay + by * by - dr * dr - di * di)));
        }
    }
    flat = (az, e) => flatTab[Math.round(clamp(e, 0, 90)) * 180 + (Math.round((((az % 360) + 360) % 360) / 2) % 180)];
  }
  // Inverted V: two legs sloping down from the feed point at the top. Height is the top; the legs are kept clear of the ground.
  // Worked out by adding up the current along both legs, and its mirror image in the ground, for each direction.
  let vFree = null,
    vGnd = null,
    droop = 0,
    endH = hWl;
  if (kind.invV) {
    droop = ((180 - S.vAngle) / 2) * RAD;
    const maxDrop = Math.max(0, hWl - 0.02); // the ends stay at least 0.02 wavelengths up
    if ((L / 2) * Math.sin(droop) > maxDrop) droop = Math.asin(Math.min(1, maxDrop / (L / 2)));
    endH = hWl - (L / 2) * Math.sin(droop);
    const M = Math.max(24, Math.ceil(L * 24)),
      seg = [],
      cd = Math.cos(droop),
      sd = Math.sin(droop);
    for (let i = 0; i < M; i++) {
      const d = (((i + 0.5) / M) * L) / 2,
        c = Math.sin(2 * Math.PI * (L / 2 - d));
      seg.push([d * cd, -d * sd, cd, -sd, c], [-d * cd, -d * sd, cd, sd, c]);
    }
    const kF = ['vf', L.toFixed(4), droop.toFixed(4)].join(),
      kG = [kF, hWl.toFixed(4)].join(); // the free-space table does not depend on height
    vFree = vCache.get(kF) || cachePut(vCache, kF, segTable(seg, null, -90));
    vGnd = vCache.get(kG) || cachePut(vCache, kG, segTable(seg, hWl, 0));
  }
  // End-fed wire with its feed point at a different height from its far end: a straight sloping wire.
  let sl = null,
    slope = 0;
  const hfWl = kind.ef && S.hFeed != null && Math.abs(S.hFeed - S.h) > 0.05 ? S.hFeed / lam0 : null;
  if (hfWl != null) {
    slope = Math.asin(clamp((hWl - hfWl) / L, -1, 1));
    const key = ['s', L.toFixed(4), slope.toFixed(4), hfWl.toFixed(4)].join();
    sl = vCache.get(key);
    if (!sl) {
      const M = Math.max(24, Math.ceil(L * 24)),
        seg = [],
        cs = Math.cos(slope),
        sn = Math.sin(slope);
      for (let i = 0; i < M; i++) {
        const d = ((i + 0.5) / M) * L;
        seg.push([d * cs, d * sn, cs, sn, Math.sin(2 * Math.PI * (L - d))]);
      }
      sl = cachePut(vCache, key, [segTable(seg, null, -90), segTable(seg, hfWl, 0)]);
    }
  }
  const dc = kind.dual && dualI(antM(p), f, S.antLen * WIRES[S.wire].k, WIRES[S.wire].a);
  const dT = dc && Array.from({ length: 91 }, (_, e) => dualField(dc, Math.sin(e * RAD)));
  const free = kind.wires
    ? cwPattern(f) // a drawn wire: from its solved currents, ground reflection included
    : kind.dual
      ? (az, e) => dT[Math.round(clamp(e, 0, 90))]
      : kind.mag
        ? (az, e) => Math.sqrt(Math.max(0, 1 - (Math.cos(e * RAD) * Math.sin(az * RAD)) ** 2)) // small upright loop: nothing through its opening, full strength in its own plane
        : sl
          ? sl[0]
          : kind.vert
            ? (az, e) => tab(Math.sin(e * RAD))
            : kind.invV
              ? vFree
              : kind.flat
                ? flat
                : kind.slot && S.slotLevel
                  ? (az, e) =>
                      tab(Math.cos(e * RAD) * Math.cos(az * RAD)) *
                      (S.slotEdge / 100 + (1 - S.slotEdge / 100) * Math.cos(e * RAD) * Math.abs(Math.sin(az * RAD))) // a level slot in an upright sheet: nothing off its ends
                  : kind.slot
                    ? (az, e) => tab(Math.sin(e * RAD)) * (S.slotEdge / 100 + (1 - S.slotEdge / 100) * Math.abs(Math.sin(az * RAD))) // an upright slot; a real sheet is weaker along its own plane
                    : kind.yagi
                      ? (az, e) => tab(Math.cos(e * RAD) * Math.cos(az * RAD)) * boom(Math.cos(e * RAD) * Math.sin(az * RAD))
                      : kind.loop
                        ? (az, e) =>
                            tab(Math.cos(e * RAD) * Math.cos(az * RAD)) * Math.abs(Math.cos(2 * Math.PI * side * Math.sin(e * RAD))) // top and bottom halves, stacked
                        : (az, e) => tab(Math.cos(e * RAD) * Math.cos(az * RAD));
  // Ground plane up a mast: the radiator and its sloping radials act like an upright dipole centred on the feed point.
  // The ground's reflection of an upright antenna adds at the horizon, then splits the signal into layers higher up.
  const hMast = kind.jp
    ? hWl + L - jr / 2 // J-pole: height is its bottom, and the middle of the radiator is what counts
    : Math.max(hWl, 0.71 * L + 0.02); // the radial tips (sloping 45°) must clear the ground
  const g =
    noH || fine || kind.wires
      ? free
      : kind.mast
        ? (az, e) => free(az, e) * 2 * Math.abs(Math.cos(2 * Math.PI * hMast * Math.sin(e * RAD)))
        : kind.invV
          ? vGnd
          : sl
            ? sl[1]
            : kind.mag
              ? (az, e) => free(az, e) * 2 * Math.abs(Math.cos(2 * Math.PI * Math.max(hWl, L / 6.28 + 0.01) * Math.sin(e * RAD))) // its reflection adds at the horizon, like a vertical's
              : (az, e) => free(az, e) * groundFactor(kind.loop && !kind.flat ? hLoop : hWl, e * RAD);
  let best = 0,
    azB = 90,
    elB = 0;
  const azMax = kind.vert ? 0 : kind.yagi || kind.flat || kind.wires ? 358 : 180,
    e0 = noH || kind.vert || kind.mag ? 0 : 1;
  for (let e = e0; e <= 89; e++)
    for (let az = 0; az <= azMax; az += 2) {
      const v = g(az, e);
      if (v > best * 1.0005) {
        best = v;
        azB = az;
        elB = e;
      }
    }
  best = best || 1;
  // Ground reflections often give two or more lobes of almost equal strength. The lowest of them is the one that
  // matters for distance, so report that one unless a higher lobe is clearly stronger (more than about half a dB).
  if (!kind.vert) {
    const rowMax = e => {
      let m = 0,
        a = 90;
      for (let az = 0; az <= azMax; az += 2) {
        const v = g(az, e);
        if (v > m * 1.0005) {
          m = v;
          a = az;
        }
      }
      return [m, a];
    };
    for (let e = e0; e <= 89; e++) {
      const [m, a] = rowMax(e);
      if (m >= LOBE_PICK * best && (e === 89 || rowMax(e + 1)[0] <= m)) {
        elB = e;
        azB = a;
        break;
      }
    }
  }
  return { L, hWl, fine, free, g, best, azB, elB, azMax, e0, hMast, droop, endH, N, sloped: !!sl, slope, hfWl };
}
// Shared by both plots: points along a curve as an SVG list, and the three guide rings (full, half and a tenth of the peak power).
const patPts = (n, f) =>
  Array.from({ length: n + 1 }, (_, i) => f(i))
    .map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`)
    .join(' ');
const PAT_RINGS = [1, Math.SQRT1_2, Math.sqrt(0.1)];
// Gain of a drawn wire. Its pattern table already holds true gain (field worked out from the solved currents, for
// the power going into the coax end of the transformer), so nothing is compared or estimated here.
function wireGainText(v) {
  const { g, best } = v,
    c = S.cw,
    z = wireZ(S.f),
    gn = GROUNDS[c.gnd],
    dBi = 10 * Math.log10(best * best);
  const sg = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  let sky = 0; // share of the power that leaves as radiation into the sky
  for (let e = 0; e <= 90; e++)
    for (let az = 0; az < 360; az += 4) sky += g(az, e) ** 2 * Math.cos(e * RAD) * (e === 0 || e === 90 ? 0.5 : 1);
  sky = Math.min(1, (sky * RAD * 4 * RAD) / (4 * Math.PI));
  lastGain = dBi;
  $('patGain').textContent = $('patGainMid').textContent =
    `Gain: about ${sg(dBi)} dBi (${sg(dBi - 2.15)} dBd) over ${gn.n.split(' (')[0].toLowerCase()}${isFinite(gn.eps) ? ' ground' : ' ground (an ideal mirror)'}. ` +
    `About ${Math.round(sky * 100)}% of the power is radiated into the sky; the rest is lost in the ground${z.eff < 0.995 ? ', the transformer core' : ''} and the wire.`;
  const html =
    '<p>For a wire you draw, the page first solves for the current at each point along the wire, then adds up the signal those currents send in each direction:</p>' +
    '<p class="eq">gain (dBi) = 10 × log<sub>10</sub>( 4π × power sent per unit of solid angle in that direction ÷ power fed in )</p>' +
    '<p class="eq">signal in a direction = Σ over the wire of current × length × e<sup>j × phase</sup>, plus the same from the ground\'s reflection</p>' +
    "<p>The reflection uses the ground you chose: its strength and phase change with the angle and with the wave's polarisation (Fresnel reflection), which is why real ground gives less at low angles than a perfect mirror. " +
    "Power fed in is what goes into the feed point, so loss in the copper, in the ground's reflection and in the transformer core all lower the figure. Loss in the coax is not included.</p>" +
    `<p class="eq">this antenna: strongest direction ${sg(dBi)} dBi, ${Math.round(sky * 100)}% radiated${z.eff < 0.995 ? `, ${Math.round((1 - z.eff) * 100)}% lost in the core` : ''}</p>` +
    '<p>dBd = dBi − 2.15. The ground loss here is the far-field kind (energy that hits the soil and is not reflected). Loss from wires lying very close to the soil is under-estimated.</p>';
  for (const b of document.querySelectorAll('.gainBox')) {
    b.hidden = false;
    const d = b.querySelector('.gainHow');
    if (d.innerHTML !== html) d.innerHTML = html;
  }
}
// The gain line, and the working behind it for the "How this gain is worked out" popup.
function patGainText(v) {
  const { p, kind, hWl, noH, fine, free, g, sloped, up } = v;
  if (kind.wires) return wireGainText(v);
  // Gain: the strongest direction compared with the same power spread evenly over the whole sky (dBi).
  // Every model here is the same above and below the level plane, so the free-space figure uses the upper half twice.
  const sums = f => {
    let pk = 0,
      tot = 0;
    for (let e = 0; e <= 90; e++) {
      const w = Math.cos(e * RAD) * (e === 0 || e === 90 ? 0.5 : 1);
      for (let az = 0; az < 360; az += 2) {
        const v = f(az, e) ** 2;
        if (v > pk) pk = v;
        tot += v * w;
      }
    }
    return [pk, tot * RAD * 2 * RAD];
  };
  const dB = x => 10 * Math.log10(x),
    sg = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  const zE = antZ(p, S.f, S.antLen),
    eff = zE.Rrad > 0 ? zE.Rrad / (zE.Rrad + (zE.Rloss || 0) + (zE.Rgnd || 0)) : 1;
  let [pf, tf] = sums(free);
  if (kind.invV || sloped) {
    const lower = sums((az, e) => free(az, -e));
    pf = Math.max(pf, lower[0]);
    tf = (tf + lower[1]) / 2;
  } // a V is not the same above and below
  const dFree = dB(((4 * Math.PI * pf) / (2 * tf)) * eff);
  const [pg, tg] = (noH && !kind.vert) || fine ? [0, 1] : sums(g),
    dGnd = pg ? dB(((4 * Math.PI * pg) / tg) * eff) : null;
  const both = x => `${sg(x)} dBi (${sg(x - 2.15)} dBd)`;
  lastGain = dGnd == null ? dFree : dGnd;
  $('patGain').textContent = $('patGainMid').textContent =
    (kind.vert && dGnd != null
      ? `Gain: about ${both(dGnd)} over perfect ground${kind.mast ? `, ${sg(dFree)} dBi in free space` : ''}. Real ground gives a few dB less at low angles.`
      : dGnd == null
        ? `Gain: about ${both(dFree)} in free space.` + (fine ? ' Over ground the peaks of the thin layers are up to 6 dB stronger.' : '')
        : `Gain: about ${both(dGnd)} over perfect ground, ${sg(dFree)} dBi in free space. Real ground gives a little less.`) +
    (!noH && hWl < 0.1 ? ' This close to the ground, real soil soaks up a good part of the power, so expect several dB less.' : '') +
    (eff < 0.995
      ? ` This includes the antenna's losses: ${eff < 0.095 ? (eff * 100).toFixed(1) : Math.round(eff * 100)}% of the power is radiated (${sg(dB(eff))} dB).`
      : '') +
    (kind.yagi || kind.slot ? ' Rough figure: it follows the settings under "2. Antenna", not a particular real antenna.' : '');
  // the working behind the gain figure, with this antenna's numbers in it
  {
    const Df = (4 * Math.PI * pf) / (2 * tf),
      Dg = pg ? (4 * Math.PI * pg) / tg : null,
      n2 = x => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
    const refl =
      kind.invV || sloped
        ? "the signal from the antenna's mirror image in the ground, added up piece by piece along the wire"
        : kind.vert || kind.mag
          ? "F<sub>ground</sub> = F × 2 × |cos(2π × h × sin(el))|, with h the height in wavelengths (an upright antenna's reflection adds at the horizon)"
          : "F<sub>ground</sub> = F × 2 × |sin(2π × h × sin(el))|, with h the height in wavelengths (a level wire's reflection cancels at the horizon)";
    const html =
      '<p>Gain compares the strongest direction with the same power spread evenly over every direction:</p>' +
      '<p class="eq">gain (dBi) = 10 × log<sub>10</sub>( 4π × F<sub>peak</sub>² ÷ ∬ F(az, el)² × cos(el) d el d az × efficiency )</p>' +
      '<p>F is the signal strength the pattern model gives in a direction (az = compass direction, el = angle above the horizon), added up here in steps of 2° by 1°. The first part, before efficiency, is called directivity.</p>' +
      '<p><b>Free space:</b> the sum covers the whole sphere.' +
      (Dg == null
        ? ''
        : ` <b>Over perfect ground:</b> the sum covers only the sky, and each direction uses ${refl}. The ground sends everything upward and can double the signal where the reflection adds, which is why this figure can be up to 6 dB higher.`) +
      '</p>' +
      '<p class="eq">efficiency = R<sub>radiation</sub> ÷ (R<sub>radiation</sub> + R<sub>coil or metal loss</sub> + R<sub>ground loss</sub>)</p>' +
      '<p class="eq">dBd = dBi − 2.15 &nbsp; (a half-wave dipole in free space is 2.15 dBi)</p>' +
      "<p><b>With this antenna's numbers:</b></p>" +
      `<p class="eq">free space: 10 × log<sub>10</sub>( ${n2(Df)} × ${eff.toFixed(3)} ) = ${sg(dFree)} dBi</p>` +
      (Dg == null ? '' : `<p class="eq">over ground: 10 × log<sub>10</sub>( ${n2(Dg)} × ${eff.toFixed(3)} ) = ${sg(dGnd)} dBi</p>`) +
      `<p>Here the directivity is ${n2(Df)} in free space${Dg == null ? '' : ` and ${n2(Dg)} over ground`}, and ${eff >= 0.9995 ? 'the antenna is taken as loss-free (efficiency 1)' : `${(eff * 100).toFixed(eff < 0.095 ? 1 : 0)}% of the power is radiated`}. Loss in the coax is not included.</p>`;
    for (const b of document.querySelectorAll('.gainBox')) {
      b.hidden = false;
      const d = b.querySelector('.gainHow');
      if (d.innerHTML !== html) d.innerHTML = html;
    }
  }
}
// The other ticked bands that can be drawn at this length, and the names of those that cannot.
function patOthers(v) {
  const { p, kind } = v;
  // The other selected bands, drawn as outlines over the working band so the change in shape is plain to see.
  // Each is scaled to its own strongest direction. Yagis and slots are single-band designs, so they get none.
  const sel =
    kind.yagi || kind.slot
      ? []
      : ALL_BANDS.map((b, i) => [b[0], b[1], bandColor(i)]).filter(b => bandSel.has(b[1]) && Math.abs(b[1] - S.f) > 1e-6);
  let others = sel.map(([name, f, col]) => {
    const [lo, hi] = validRange(p, f),
      Lf = (S.antLen * WIRES[S.wire].k * f) / C_M_MHZ,
      z = antZ(p, f, S.antLen);
    if (S.antLen < lo || S.antLen > hi || (kind.vert ? 2 * Lf : Lf) > 12 || !isFinite(z.R) || !isFinite(z.X)) return null;
    return { name, col, ...patCalc(p, kind, f) };
  });
  const skipped = sel.filter((b, i) => !others[i]).map(b => b[0]);
  return { others: others.filter(Boolean), skipped };
}
// Side view: signal against the angle above the horizon.
function patSideView(v) {
  const { g, best, azB, elV, others } = v;
  // side view: angle above the horizon, strongest direction to the right and the opposite direction to the left
  const elS = $('patEl');
  elS.replaceChildren();
  for (const [i, r] of PAT_RINGS.entries())
    elS.append(el('path', { class: 'ring' + (i ? ' in' : ''), d: `M${-r} 0 A${r} ${r} 0 0 1 ${r} 0` }));
  elS.append(el('line', { class: 'ring', x1: -1.15, x2: 1.15, y1: 0, y2: 0 }));
  for (const a of [30, 60, 90, 120, 150]) {
    elS.append(el('line', { class: 'ring in', x1: 0, y1: 0, x2: Math.cos(a * RAD), y2: -Math.sin(a * RAD) }));
    elS.append(
      el('text', { x: 1.08 * Math.cos(a * RAD), y: -1.06 * Math.sin(a * RAD), 'text-anchor': 'middle' }, `${a > 90 ? 180 - a : a}°`),
    );
  }
  elS.append(el('text', { x: 0, y: 0.11, 'text-anchor': 'middle' }, 'ground'));
  elS.append(
    el('polygon', {
      class: 'lobe',
      points:
        patPts(180, i => {
          const e = Math.min(i, 180 - i),
            r = g(i <= 90 ? azB : azB + 180, e) / best;
          return [r * Math.cos(i * RAD), -r * Math.sin(i * RAD)];
        }) + ' 0,0',
    }),
  );
  for (const o of others)
    elS.append(
      el('polygon', {
        class: 'lobe2',
        stroke: o.col,
        points:
          patPts(180, i => {
            const e = Math.max(o.e0, Math.min(i, 180 - i)),
              r = o.g(i <= 90 ? o.azB : o.azB + 180, e) / o.best;
            return [r * Math.cos(i * RAD), -r * Math.sin(i * RAD)];
          }) + ' 0,0',
      }),
    );
  elS.append(el('line', { class: 'aim', x1: 0, y1: 0, x2: 1.02 * Math.cos(elV * RAD), y2: -1.02 * Math.sin(elV * RAD) }));
  {
    // camera mark: the angle the top view is taken at
    const cx = 0.92 * Math.cos(elV * RAD),
      cy = -0.92 * Math.sin(elV * RAD),
      cam = el('g', { class: 'cam', transform: `translate(${cx.toFixed(4)} ${cy.toFixed(4)})` });
    cam.append(
      el('title', {}, `The top view shows the signal at this angle, ${elV}° above the horizon`),
      el('circle', { class: 'camBg', r: 0.075 }),
      el('rect', { x: -0.05, y: -0.028, width: 0.1, height: 0.064, rx: 0.012 }),
      el('rect', { x: -0.022, y: -0.044, width: 0.044, height: 0.02, rx: 0.006 }),
      el('circle', { cy: 0.004, r: 0.019 }),
    );
    elS.append(cam);
  }
}
// Top view: signal against compass direction, at the camera angle.
function patTopView(v) {
  const { kind, L, g, best, droop, N, sloped, elV, others } = v;
  // top view: compass direction around the antenna, at the take-off angle
  const azS = $('patAz');
  azS.replaceChildren();
  for (const [i, r] of PAT_RINGS.entries()) azS.append(el('circle', { class: 'ring' + (i ? ' in' : ''), r }));
  for (const a of [0, 45, 90, 135])
    azS.append(
      el('line', { class: 'ring in', x1: -Math.cos(a * RAD), y1: Math.sin(a * RAD), x2: Math.cos(a * RAD), y2: -Math.sin(a * RAD) }),
    );
  azS.append(
    el('polygon', {
      class: 'lobe',
      points: patPts(360, i => {
        const r = g(i, elV) / best;
        return [r * Math.cos(i * RAD), -r * Math.sin(i * RAD)];
      }),
    }),
  );
  for (const o of others)
    azS.append(
      el('polygon', {
        class: 'lobe2',
        stroke: o.col,
        points: patPts(360, i => {
          const r = Math.min(1, o.g(i, Math.max(o.e0, elV)) / o.best);
          return [r * Math.cos(i * RAD), -r * Math.sin(i * RAD)];
        }),
      }),
    );
  const cap = t => azS.append(el('text', { x: 0, y: 1.17, 'text-anchor': 'middle' }, t));
  if (kind.vert) azS.append(el('circle', { r: 0.035, fill: 'var(--load)' }));
  else if (kind.yagi) {
    for (let i = 0; i < N; i++) {
      const w = i === 0 ? 0.17 : i === 1 ? 0.16 : 0.145,
        y = 0.09 - 0.09 * i;
      azS.append(el('line', { class: 'wire', x1: -w, x2: w, y1: y, y2: y }));
    }
    azS.append(el('circle', { r: 0.03, fill: 'var(--ink)' }));
    cap('orange lines: the elements, fed at the dot, reflector at the back');
  } else if (kind.wires) {
    // the drawn wire itself, seen from above, to the same compass as the pattern
    const c = S.cw,
      xs = c.pts.map(q => q[0]),
      ys = c.pts.map(q => q[1]),
      mx = (Math.min(...xs) + Math.max(...xs)) / 2,
      my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const sc = 0.5 / Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
      at = q => [(q[0] - mx) * sc, -(q[1] - my) * sc];
    azS.append(
      el('polyline', {
        class: 'wire',
        fill: 'none',
        points: c.pts
          .map(q =>
            at(q)
              .map(n => n.toFixed(4))
              .join(','),
          )
          .join(' '),
      }),
    );
    azS.append(el('circle', { cx: at(c.pts[c.feed])[0], cy: at(c.pts[c.feed])[1], r: 0.03, fill: 'var(--ink)' }));
    cap('orange line: your wire from above, fed at the dot');
  } else if (kind.flat) {
    azS.append(el('rect', { class: 'wire', x: -0.16, y: -0.16, width: 0.32, height: 0.32, fill: 'none' }));
    azS.append(el('circle', { cy: 0.16, r: 0.03, fill: 'var(--ink)' }));
    cap('orange square: the loop seen from above, fed at the dot');
  } else {
    const fd = kind.feed == null ? 0.5 : kind.feed,
      w = kind.slot || kind.loop || kind.mag ? 0.22 : Math.min(0.5, Math.max(0.12, L * 0.25)) * Math.cos(droop),
      x0 = -w * 2 * fd,
      x1 = x0 + 2 * w;
    azS.append(el('line', { class: 'wire', x1: x0, x2: x1, y1: 0, y2: 0 }));
    azS.append(el('circle', { r: 0.03, fill: 'var(--ink)' }));
    cap(
      kind.slot
        ? 'orange line: the metal sheet seen from above, slot at the dot'
        : kind.loop || kind.mag
          ? 'orange line: the loop seen from above'
          : sloped
            ? 'orange line: the wire, fed at the dot, far end to the right'
            : fd
              ? 'orange line: the wire, dot: feed point'
              : 'orange line: the wire, fed at the dot',
    );
  }
}
// The legend under the plots: which shape is which band.
function patLegend(v) {
  const { kind, span, up, others, skipped } = v;
  // which shape is which band
  if (others.length || (!kind.yagi && !kind.slot)) {
    const here = ALL_BANDS.find(b => Math.abs(b[1] - S.f) < 1e-6),
      box = $('patBands');
    const sw = (col, fill) => {
      const i = document.createElement('i');
      i.style.cssText = `border-color:${col};background:${fill ? `color-mix(in srgb, ${col} 28%, transparent)` : 'none'}`;
      return i;
    };
    const item = (col, fill, t) => {
      const s = document.createElement('span');
      s.append(sw(col, fill), t);
      return s;
    };
    const where = o =>
      (kind.vert || o.e0 === 0) && o.elB <= 3
        ? 'toward the horizon'
        : o.fine && !kind.vert
          ? 'overall shape only'
          : o.elB >= 80 && !kind.vert
            ? 'straight up'
            : `${o.elB}° up`;
    box.append(item('var(--in)', true, `${here ? here[0] : S.f + ' MHz'} (the band you are on)`));
    for (const o of others) box.append(item(o.col, false, `${o.name}: ${where(o)}`));
    const n = document.createElement('span');
    n.className = 'muted';
    n.textContent =
      (others.length
        ? 'Each outline is scaled to its own strongest direction.'
        : skipped.length
          ? ''
          : 'Tick more bands under "1. Band" to lay their patterns over this one.') +
      (skipped.length ? ` Not drawn: ${skipped.join(', ')} (this antenna is not modelled at this length there).` : '');
    box.append(n);
  }
}
// The tab label, the two captions and the paragraph that describes the pattern.
function patWords(v) {
  const { kind, lam0, hWl, noH, L, fine, g, azB, elB, hMast, droop, endH, N, sloped, slope, up, elV, azV, share } = v;
  // words
  const offOf = a => (a > 90 ? 180 - a : a),
    off = offOf(azB);
  // which way the strongest signal goes, in words. off: degrees between that direction and the line of the wire
  const dirOf = off =>
    up && S.patEl == null
      ? 'much the same in every direction'
      : kind.wires
        ? 'in the direction shown in the top view'
        : kind.yagi
          ? 'along the boom, toward the directors'
          : kind.flat
            ? elB >= 75
              ? 'close to straight up'
              : 'in the direction shown in the top view'
            : kind.mag
              ? 'in line with the loop, both ways'
              : kind.loop
                ? 'straight through the opening of the loop, both ways'
                : kind.slot
                  ? 'straight out from both faces of the sheet'
                  : off >= 80
                    ? 'at right angles to the wire'
                    : off <= 10
                      ? 'off the ends of the wire'
                      : `about ${Math.round(off / 5) * 5}° off the line of the wire`;
  const sideOf = a => (sloped && !up && offOf(a) < 80 ? (a < 90 ? ', on the far end side' : ', on the feed point side') : '');
  const steep = sloped && Math.abs(slope) > 75 * RAD; // close to upright: it behaves as a vertical
  const dir = steep ? 'much the same in every compass direction' : dirOf(off) + sideOf(azB);
  const use =
    sloped && elB <= 3
      ? ' That comes from the upright part of the slope, which acts like a vertical. Real ground weakens the lowest angles, so the true peak sits a little above the horizon.'
      : up && sloped
        ? ' That is mostly straight up: good for contacts within a few hundred miles, poor for long distance.'
        : up
          ? ` That is because it is only ${hWl.toFixed(2)} wavelengths above the ground: a level antenna this low sends its signal upward whichever way it points` +
            (S.f > 30 ? '.' : ', which is good for contacts within a few hundred miles and poor for long distance.') +
            ` For a lower angle it needs to be about ${Math.round((lam0 / 2) * FT_PER_M)} ft up (half a wavelength) or more.`
          : S.f > 30
            ? ''
            : elB >= 60
              ? ' That is mostly straight up: good for contacts within a few hundred miles, poor for long distance.'
              : elB >= 25
                ? ' That is a general-purpose angle: fine for medium distances.'
                : ' That is a low angle: good for long distance.';
  const lowest = Math.asin(1 / (4 * hWl)) / RAD,
    layer = 90 / Math.PI / hWl; // fine layers: angle of the lowest one, and their spacing
  $('tabPat').textContent =
    (kind.mag || sloped) && elB <= 3
      ? 'toward the horizon'
      : kind.vert
        ? elB > 3
          ? `all round, ${elB}° up`
          : 'all round'
        : kind.slot
          ? 'both faces'
          : fine
            ? `${lowest.toFixed(1)}° up`
            : up
              ? 'straight up'
              : `${elB}° up`;
  $('patElCap').textContent =
    ((noH || kind.vert || kind.mag || sloped) && elB <= 3
      ? 'strongest toward the horizon'
      : fine
        ? 'overall shape only: the thin ground layers are not drawn'
        : `strongest at ${elB}° above the horizon`) + `. Camera: the angle the top view shows, ${elV}°.`;
  $('patAzCap').textContent = kind.vert
    ? `at ${elV}° up: the same in every direction`
    : S.patEl == null
      ? `at ${elV}° up (the strongest angle), strongest ${dir}`
      : `at ${elV}° up, strongest ${steep ? 'much the same in every compass direction' : dirOf(offOf(azV)) + sideOf(azV)}, ${share}% of the peak power`;
  const fb = kind.yagi ? 20 * Math.log10(g(90, elB) / Math.max(1e-6, g(270, elB))) : 0;
  const extra = kind.yagi
    ? ` This is a typical shape for a ${N}-element Yagi mounted flat, with elements ${S.yagiD} wavelengths apart: about ${Math.round(fb)} dB weaker off the back. A real one also depends on how its elements are tuned.`
    : kind.invV
      ? ` Drawn as an inverted V with its top at this height and ${Math.round(180 - (2 * droop) / RAD)}° between the legs, which puts the ends ${lenName(endH * lam0).split(' (')[0]} above the ground.` +
        (Math.round(180 - (2 * droop) / RAD) > S.vAngle + 1 ? ' The V has been opened out to keep the ends off the ground.' : '') +
        ' Sloping the legs fills in the dips off the ends of a flat dipole.'
      : sloped
        ? ` Drawn as a straight wire sloping ${slope > 0 ? 'up' : 'down'} from the feed point to the far end, ${Math.round(Math.abs(slope) / RAD)}° from level.` +
          (Math.abs(slope) / RAD > 89 ? ' The wire is shorter than the difference in height, so it hangs straight.' : '') +
          ' A sloping wire fills in the dips of a level one and sends some signal at lower angles.'
        : kind.low && hWl > 0.13
          ? ` Note: this antenna type takes its impedance from a wire under 1/8 wavelength high, which on this band is below ${Math.round((lam0 / 8) * FT_PER_M)} ft. At this height, "Half-wave dipole, up high" is the better match.`
          : kind.flat
            ? ' Drawn for a square loop lying flat (a skywire), one wavelength of wire around. On its lowest band it sends most of its signal upward, which suits nearby contacts. On higher bands a real skywire breaks into lower lobes, which this page does not work out.'
            : kind.loop
              ? ' Drawn for an upright loop fed at the bottom or top, with the height taken to the middle of the loop. A loop laid flat behaves differently.'
              : '';
  const tips = (hMast - 0.71 * L) * lam0,
    layers = Math.max(1, Math.round(2 * hMast));
  $('patMidSay').textContent = kind.wires
    ? `This wire sends its strongest signal ${elB >= 80 ? 'close to straight up, much the same in every direction' : `at ${elB}° above the horizon, in the direction shown in the top view`}.` +
      (S.f > 30
        ? ''
        : elB >= 60
          ? ' That is mostly straight up: good for contacts within a few hundred miles, poor for long distance. Level wire less than about a quarter of a wavelength up does this.'
          : elB >= 25
            ? ' That is a general-purpose angle: fine for medium distances.'
            : ' That is a low angle: good for long distance.') +
      ` Worked out from the currents solved along the wire as you drew it, over ${GROUNDS[S.cw.gnd].n.split(' (')[0].toLowerCase()} ground. ` +
      'The top view uses the same directions as the drawing under "2. Antenna": x to the right, y up the page.'
    : kind.jp
      ? `A J-pole with its bottom ${+(hWl * lam0 * FT_PER_M).toFixed(1)} ft up sends the same signal in every compass direction, strongest ${elB > 3 ? `at about ${elB}° above the horizon` : 'toward the horizon'}. ` +
        `Only the part above the stub radiates; its middle is ${+(hMast * lam0 * FT_PER_M).toFixed(1)} ft up (${hMast.toFixed(2)} wavelengths on this band). ` +
        (fine
          ? 'This high up, reflections from the ground slice the signal into layers too thin to draw, so the plots show the overall shape.'
          : hMast > 0.6
            ? `Being this high splits the signal into about ${layers + 1} layers with dips between them: the higher the mast, the more layers and the lower the bottom one hugs the horizon.`
            : 'This low it behaves much like a vertical standing on the ground.') +
        ' Not shown: current on the outside of the coax tilts the signal upward, which a choke just below the feed point cures. Real ground weakens the lowest angles, so the true peak sits a little above the horizon.'
      : kind.mast
        ? `A ground plane antenna with its feed point ${+(hMast * lam0 * FT_PER_M).toFixed(1)} ft up (${hMast.toFixed(2)} wavelengths on this band) sends the same signal in every compass direction, strongest ${L > 0.64 && elB > 3 ? `at about ${elB}° above the horizon, because the radiator is ${L.toFixed(2)} wavelengths tall on this band: past about 5/8 of a wavelength it sends its signal upward and loses the low angles` : 'toward the horizon'}. ` +
          (fine
            ? 'This high up, reflections from the ground slice the signal into layers too thin to draw, so the plots show the overall shape.'
            : hMast > 0.6
              ? `Being this high splits the signal into about ${layers + 1} layers with dips between them: the higher the mast, the more layers and the lower the bottom one hugs the horizon.`
              : 'This low it behaves much like a vertical standing on the ground.') +
          ` Height is the feed point, where the radials meet the radiator; the radial tips are then ${lenName(tips).split(' (')[0]} above the ground.` +
          (hMast > hWl + 1e-6 ? ' It has been raised to keep the radial tips off the ground.' : '') +
          ' Real ground weakens the lowest angles, so the true peak sits a little above the horizon.'
        : kind.slot
          ? (S.slotLevel
              ? 'A level slot in an upright metal sheet sends its signal out of both faces of the sheet, strongest toward the horizon, weaker straight up along the sheet, and nothing off the two ends of the slot. It is the mirror image of a dipole: a level slot gives an upright (vertical) signal, which is what FM repeaters and handhelds use. Face the sheet toward the stations you want. '
              : 'An upright slot in a metal sheet sends its signal out of both faces of the sheet, strongest toward the horizon and weaker along the sheet itself. It is the mirror image of a dipole: an upright slot gives a level (horizontal) signal. ') +
            'Drawn for a large sheet with no ground, since slots are mostly used at VHF and above.'
          : kind.mag
            ? `A small upright loop with its middle ${+(S.h * FT_PER_M).toFixed(1)} ft up sends its strongest signal ${elB <= 3 ? 'toward the horizon' : `at ${elB}° above the horizon`}, in line with the loop both ways, and nothing straight through its opening: turn the loop to aim it or to null out noise. ` +
              'It also sends a good part of its signal straight up, so it covers nearby and distant contacts alike, and it works much the same at any height. Real ground weakens the lowest angles, so the true peak sits a little above the horizon.'
            : kind.dual
              ? `A ${lenName(S.antLen).split(' (')[0]} whip with its phasing coil, on a large metal surface such as a car roof, sends the same signal in every compass direction, strongest ${elB > 3 ? `at ${elB}° above the horizon` : 'toward the horizon'}. ` +
                (S.dbCoil < 0.03
                  ? 'With no coil it is a plain whip: on 70 cm the upper and lower parts work against each other and the signal goes upward.'
                  : S.f > DUAL_SPLIT_MHZ
                    ? elB > 3
                      ? 'On this band the coil is meant to make the two halves of the whip work together; with this coil, position or length they do not line up, so part of the signal goes upward.'
                      : 'On this band the coil makes the two halves of the whip work together, which squeezes the signal down toward the horizon: that is where the extra gain comes from. ' +
                        'Set the coil to 0 to see what happens without it.'
                    : 'On this band the coil is too small to matter much and the whole whip acts as one radiator, about half a wave long on 2 m.') +
                ' A real car roof is smaller than the endless ground assumed here, which lifts the true peak a little above the horizon.'
              : kind.vert
                ? `A ${lenName(S.antLen).split(' (')[0]} vertical standing on the ground sends the same signal in every compass direction, strongest ${elB > 3 ? `at ${elB}° above the horizon, because it is ${L.toFixed(2)} wavelengths tall: past about 5/8 of a wavelength a vertical starts sending its signal upward and loses the low angles` : 'toward the horizon'}. ` +
                  `Height is not used for verticals here. Real ground weakens the lowest angles, so the true peak sits a little above the horizon.`
                : fine
                  ? `At ${+(S.h * FT_PER_M).toFixed(1)} ft up the antenna is ${hWl.toFixed(1)} wavelengths above the ground on this band. Reflections from the ground slice the signal into thin layers about ${layer.toFixed(1)}° apart, too fine to draw, so the plots show the overall shape. ` +
                    `The lowest layer leaves at about ${lowest.toFixed(1)}° above the horizon, strongest ${dir}.${extra}`
                  : `${sloped ? `With the feed point ${+(S.hFeed * FT_PER_M).toFixed(1)} ft up and the far end ${+(S.h * FT_PER_M).toFixed(1)} ft up` : `At ${+(S.h * FT_PER_M).toFixed(1)} ft up (${hWl.toFixed(2)} wavelengths on this band)`}, the strongest signal leaves ${up ? 'almost straight up' : sloped && elB <= 3 ? `toward the horizon, ${dir}` : `at ${elB}° above the horizon, ${dir}`}.${use}${extra}`;
}
// Set the antenna tab's pattern controls from the state, and show only the rows this type uses.
function patControls(kind, hWl, noH) {
  setNum('hFt', +(S.h * FT_PER_M).toFixed(1));
  setNum('hM', +S.h.toFixed(2));
  $('hgt').value = S.h * FT_PER_M;
  $('hWl').textContent = `${hWl.toFixed(2)} wavelengths up`;
  for (const id of ['hFt', 'hM', 'hgt']) $(id).disabled = !kind || noH || !!kind.wires; // a drawn wire carries its own heights
  $('yagiRow').hidden = $('yagiDRow').hidden = !(kind && kind.yagi);
  $('yagiN').value = S.yagiN;
  setNum('yagiD', S.yagiD);
  for (const id of ['slotRow', 'slotFeedRow', 'slotWRow', 'slotLieRow']) $(id).hidden = !(kind && kind.slot);
  setNum('slotEdge', S.slotEdge);
  setNum('slotWIn', S.slotW);
  $('slotLie').value = S.slotLevel ? '1' : '0';
  if (kind && kind.slot) setNum('slotFeedIn', +(slotFeed(cur()) * 100).toFixed(1));
  for (const id of ['jRow', 'jTapRow', 'jZ0Row', 'jVfRow', 'jCalc', 'jFitRow']) $(id).hidden = !(kind && kind.jp);
  setNum('jZ0In', S.jZ0);
  setNum('jVfIn', S.jVf);
  setNum('jStubIn', +(S.jStub / 0.0254).toFixed(2));
  setNum('jTapIn', +(S.jTap / 0.0254).toFixed(2));
  $('feedHRow').hidden = !(kind && kind.ef);
  setNum('hfFt', +((S.hFeed == null ? S.h : S.hFeed) * FT_PER_M).toFixed(1));
  $('hLbl').textContent = kind && kind.ef ? 'Far end height' : 'Height above ground';
  $('hfSame').setAttribute('aria-pressed', S.hFeed == null);
  $('hfR').hidden = $('hfEnds').hidden = $('feedHRow').hidden;
  $('hfR').value = (S.hFeed == null ? S.h : S.hFeed) * FT_PER_M;
  $('hfSay').textContent =
    S.hFeed == null || Math.abs(S.hFeed - S.h) <= 0.05
      ? 'level with the far end'
      : S.hFeed > S.h
        ? 'wire slopes down from the feed point'
        : 'wire slopes up from the feed point';
  $('dualRow').hidden = !(kind && kind.dual);
  setNum('dbCoil', S.dbCoil);
  setNum('dbPos', S.dbPos);
  $('vRow').hidden = !(kind && kind.invV);
  setNum('vAngle', S.vAngle);
  $('loopRow').hidden = !(kind && kind.loop);
  $('loopFlat').value = S.loopFlat ? '1' : '0';
  for (const id of ['pEl', 'pElN', 'pElAuto']) $(id).disabled = !kind;
}
// Nothing to draw: clear both plots and say why.
function patNone(why) {
  $('tabPat').textContent = 'n/a';
  $('patEl').replaceChildren();
  $('patAz').replaceChildren();
  for (const id of ['patElCap', 'patAzCap', 'pElSay', 'patGain', 'patGainMid']) $(id).textContent = '';
  $('patMidSay').textContent = why;
}
function renderPattern() {
  const p = cur(),
    kind = patKind(p),
    lam0 = C_M_MHZ / S.f,
    hWl = S.h / lam0;
  $('patBands').replaceChildren();
  for (const b of document.querySelectorAll('.gainBox')) b.hidden = true;
  const noH = !!kind && !!((kind.vert && !kind.mast) || kind.slot); // drawn without a height: verticals stand on the ground, slots are VHF and up
  patControls(kind, hWl, noH);
  if (!kind)
    return patNone(
      antMode()
        ? `This page cannot work out a pattern for this antenna type (${p.n.split(',')[0]}).`
        : 'A pattern needs an antenna with a length. Pick an antenna type under "2. Antenna".',
    );
  const L = (S.antLen * WIRES[S.wire].k) / lam0,
    span = kind.vert ? 2 * L : L;
  if (!modelOk || span > 12)
    return patNone(
      !modelOk
        ? 'No pattern: this antenna is not modelled at this length on this band.' // or too long: hundreds of hair-thin lobes
        : `On this band the antenna is ${L.toFixed(1)} wavelengths long. That splits the pattern into too many thin lobes to draw usefully.`,
    );
  const v = { p, kind, lam0, hWl, noH, L, span, ...patCalc(p, kind, S.f) };
  v.up = !kind.vert && !kind.slot && v.elB >= 80; // a low level wire fires straight up
  patGainText(v);
  const { g, best, azB, elB, azMax, e0 } = v;
  const elV = S.patEl == null ? elB : clamp(S.patEl, e0, 89); // angle the top view is drawn at
  let bestV = 0,
    azV = azB;
  for (let az = 0; az <= azMax; az += 2) {
    const r = g(az, elV);
    if (r > bestV * 1.0005) {
      bestV = r;
      azV = az;
    }
  }
  const share = Math.round((bestV / best) ** 2 * 100);
  setNum('pElN', elV);
  $('pEl').value = elV;
  $('pElAuto').setAttribute('aria-pressed', S.patEl == null);
  $('pElSay').textContent = S.patEl == null ? 'following the strongest angle' : `${share}% of peak power here`;
  Object.assign(v, { elV, azV, share }, patOthers(v));
  patSideView(v);
  patTopView(v);
  patLegend(v);
  patWords(v);
}
onNum(['pEl', 'pElN'], v => {
  S.patEl = clamp(Math.round(v), 1, 89);
});
$('pElAuto').addEventListener('click', () => {
  S.patEl = null;
  render();
});
onNum(['hfR', 'hfFt'], v => {
  S.hFeed = clamp(v / FT_PER_M, H_MIN, H_MAX);
});
$('hfSame').addEventListener('click', () => {
  S.hFeed = null;
  render();
});
$('patShow').addEventListener('click', () => setMid(midView === 'pat' ? 'chart' : 'pat'));
$('yagiN').addEventListener('change', e => {
  S.yagiN = +e.target.value;
  render();
});
onNum('vAngle', v => {
  S.vAngle = clamp(v, 60, 180);
});
$('loopFlat').addEventListener('change', e => {
  S.loopFlat = e.target.value === '1';
  S.patEl = null;
  render();
});
$('slotLie').addEventListener('change', e => {
  S.slotLevel = e.target.value === '1';
  S.patEl = null;
  render();
});
onNum('slotFeedIn', v => {
  S.slotFeed = clamp(v, 3, 50);
});
onNum('slotWIn', v => {
  S.slotW = clamp(v, 0.02, 6);
});
onNum('jZ0In', v => {
  S.jZ0 = clamp(v, 50, 800);
});
onNum('jVfIn', v => {
  S.jVf = clamp(v, 0.5, 1);
});
// Sizes that match the material as it is set now: the usual stub, then the tap and the long element.
function jRematch() {
  const p = cur();
  jpSetup(p, true);
  S.antLen = jpFit(p, S.jStub).len;
}
$('jFit').addEventListener('click', () => {
  stop();
  jRematch();
  render();
});
// The small calculator under the J-pole's material boxes: stub impedance from a ruler or from two VNA readings,
// velocity factor from the quarter-wave dip of a test piece. Its boxes are scratch values, not part of the design.
const jcOut = { z: null, zv: null, vf: null };
function jCalc() {
  const v = id => ($(id).value === '' ? NaN : +$(id).value);
  const d = v('jcD'),
    s = v('jcS'),
    xo = v('jcXo'),
    xs = v('jcXs'),
    len = v('jcL'),
    f = v('jcF');
  jcOut.z = d > 0 && s > d ? 120 * Math.acosh(s / d) : null;
  $('jcZ').textContent = jcOut.z
    ? `About ${Math.round(jcOut.z)} Ω`
    : s <= d
      ? 'The spacing must be more than the diameter'
      : 'Type both sizes';
  jcOut.zv = isFinite(xo) && isFinite(xs) && xo * xs < 0 ? Math.sqrt(-xo * xs) : null;
  $('jcZv').textContent = jcOut.zv
    ? `About ${Math.round(jcOut.zv)} Ω` + (Math.max(-xo / xs, -xs / xo) > 3 ? ' (readings far apart: try half the dip frequency)' : '')
    : isFinite(xo) && isFinite(xs) && xo * xs > 0
      ? 'One should be negative and the other positive: use a lower frequency'
      : 'Type both readings';
  const vf = (4 * len * 0.0254 * f) / C_M_MHZ;
  jcOut.vf = vf > 0.4 && vf <= 1.02 ? Math.min(1, vf) : null;
  $('jcV').textContent = jcOut.vf
    ? `Velocity factor ${jcOut.vf.toFixed(2)}`
    : isFinite(vf)
      ? 'That does not look right: check the length and the dip'
      : 'Type the length and the dip';
  $('jcZUse').disabled = !jcOut.z;
  $('jcZvUse').disabled = !jcOut.zv;
  $('jcVUse').disabled = !jcOut.vf;
}
for (const id of ['jcD', 'jcS', 'jcXo', 'jcXs', 'jcL', 'jcF']) $(id).addEventListener('input', jCalc);
const jcUse = (id, fn) =>
  $(id).addEventListener('click', () => {
    stop();
    fn();
    render();
  });
// What each "Use it" button does (the lesson's buttons call these too).
const jcApply = {
  z: () => {
    if (!jcOut.z) return;
    S.jZ0 = clamp(Math.round(jcOut.z), 50, 800);
    S.jVf = 0.97;
  },
  zv: () => {
    if (jcOut.zv) S.jZ0 = clamp(Math.round(jcOut.zv), 50, 800);
  },
  vf: () => {
    if (jcOut.vf) S.jVf = clamp(+jcOut.vf.toFixed(2), 0.5, 1);
  },
};
jcUse('jcZUse', jcApply.z);
jcUse('jcZvUse', jcApply.zv);
jcUse('jcVUse', jcApply.vf);
jCalc();
onNum('jStubIn', v => {
  S.jStub = clamp(v, 0.5, 600) * 0.0254;
  S.jTap = Math.min(S.jTap, S.jStub);
});
onNum('jTapIn', v => {
  S.jTap = clamp(v * 0.0254, 0.001, S.jStub);
});
for (const [k, lo, hi] of [
  ['yagiD', 0.08, 0.4],
  ['slotEdge', 0, 100],
  ['dbCoil', 0, 2],
  ['dbPos', 20, 80],
])
  onNum(k, v => {
    S[k] = clamp(v, lo, hi);
  });
onNum(['hFt', 'hgt'], v => {
  S.h = clamp(v / FT_PER_M, H_MIN, H_MAX);
});
onNum('hM', v => {
  S.h = clamp(v, H_MIN, H_MAX);
});
