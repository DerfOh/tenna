// Drawing the page: the Smith chart grid, number formatting, the main render, what to change, the coax strip.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- static grid -------------------------------------------------------
const R_VALS = [0.2, 0.5, 1, 2, 5],
  X_VALS = [0.2, 0.5, 1, 2, 5];
function buildGrid(g) {
  const inner = el('g', { 'clip-path': 'url(#unit)' });
  for (const r of R_VALS) inner.append(el('circle', { class: r === 1 ? 'g unitR' : 'g', cx: r / (1 + r), cy: 0, r: 1 / (1 + r) }));
  for (const x of X_VALS) for (const s of [-1, 1]) inner.append(el('circle', { class: 'g', cx: 1, cy: s / x, r: 1 / x }));
  inner.append(el('line', { class: 'g', x1: -1, y1: 0, x2: 1, y2: 0 }));
  g.append(inner, el('circle', { class: 'g rim', r: 1 }));
}
buildGrid($('grid'));
buildGrid($('adm'));

const ohms = v => +v.toPrecision(3) + '';
// Grid view: 'z' impedance (resistance circles, ohms), 'y' admittance (the same chart flipped: conductance circles,
// millisiemens), 'zy' both grids with impedance labels.
let gridMode = 'z',
  labelsKey = '';
function buildLabels() {
  const key = S.z0 + gridMode;
  if (labelsKey === key) return;
  labelsKey = key;
  const g = $('labels'),
    adm = gridMode === 'y',
    sg = adm ? -1 : 1,
    val = v => ohms(adm ? (v / S.z0) * 1000 : v * S.z0);
  g.replaceChildren();
  g.append(el('text', { x: -1.03, y: 0.02, 'text-anchor': 'end' }, adm ? '∞' : '0'));
  g.append(el('text', { x: 1.03, y: 0.02 }, adm ? '0' : '∞'));
  for (const r of R_VALS) g.append(el('text', { x: (sg * (r - 1)) / (r + 1) + 0.012, y: 0.07 }, val(r)));
  for (const x of X_VALS)
    for (const sn of [1, -1]) {
      const gx = (sg * (x * x - 1)) / (x * x + 1),
        gy = (sg * 2 * x) / (x * x + 1); // point on the rim
      g.append(
        el(
          'text',
          {
            x: gx * 1.1,
            y: -sn * gy * 1.1 + 0.02,
            'text-anchor': gx < -0.3 ? 'end' : gx > 0.3 ? 'start' : 'middle',
          },
          (sn > 0 ? '+j' : '−j') + val(x),
        ),
      );
    }
  $('grid').style.display = adm ? 'none' : '';
  $('adm').style.display = gridMode === 'z' ? 'none' : '';
  $('gridUnit').textContent = adm
    ? 'Admittance view: conductance circles, labels in millisiemens (mS). Dots stay where they are.'
    : gridMode === 'zy'
      ? 'Both grids: grey is impedance (labels in ohms), green is admittance.'
      : 'Impedance view: resistance circles, labels in ohms.';
  for (const b of $('gridMode').children) b.setAttribute('aria-pressed', b.dataset.m === gridMode);
}
$('gridMode').addEventListener('click', e => {
  if (e.target.dataset.m) {
    gridMode = e.target.dataset.m;
    buildLabels();
  }
});

// ---- formatting --------------------------------------------------------
const fx = (v, n) => v.toFixed(n).replace('-', '−');
function fmtZ(z) {
  if (!isFinite(z.R) || z.R > 1e5 || Math.abs(z.X) > 1e5) return '∞ (open circuit)';
  const d = Math.max(z.R, Math.abs(z.X)) >= 1000 ? 0 : 1;
  return `${fx(z.R, d)} ${z.X < 0 ? '−' : '+'} j${Math.abs(z.X).toFixed(d)} Ω`;
}
function fmtEq(z) {
  if (!isFinite(z.R) || z.R > 1e5 || Math.abs(z.X) > 1e5) return 'open';
  const e = seriesEquiv(z.X, S.f);
  if (!e || Math.abs(z.X) < 0.05) return 'pure resistance';
  return 'R + ' + fmtComp(e);
}
function fmtComp(e) {
  const units =
    e.type === 'L'
      ? [
          [1e-3, 'mH'],
          [1e-6, 'µH'],
          [1e-9, 'nH'],
        ]
      : [
          [1e-6, 'µF'],
          [1e-9, 'nF'],
          [1e-12, 'pF'],
        ];
  const [k, u] = units.find(([k]) => e.value >= k) || units[2];
  return `${+(e.value / k).toPrecision(3)} ${u} ${e.type === 'L' ? 'coil (inductor)' : 'capacitor'}`;
}
// What a tuner at the radio end would do with this impedance, and how much power still reaches the antenna.
function tunerInfo(zIn, gIn, gL) {
  const a = Math.pow(10, (S.loss * S.len * FT_PER_M) / 1000),
    g2 = Math.min(mag(gL), 0.9999) ** 2;
  const ok = isFinite(zIn.R) && zIn.R > 0.05 && zIn.R <= 1e5 && Math.abs(zIn.X) <= 1e5 && S.R >= 0.05;
  const all = ok ? lNetworks(zIn.R, zIn.X, RADIO_Z, S.f) : [];
  const sol = all.find(o => o.Xs >= 0 && o.Bs >= 0) || all[0]; // prefer coil in line, capacitor across: what autotuners have
  return {
    sol,
    auto: !!sol && sol.Xs >= 0 && sol.Bs >= 0,
    s: swr(gIn),
    lossy: S.loss * S.len > 0.5,
    reach: (100 * a * (1 - g2)) / (a * a - g2),
  }; // percent of the power, with the radio end matched
}
const tunerParts = o =>
  [o.series && `${fmtComp(o.series)} in line`, o.shunt && `${fmtComp(o.shunt)} across the ${o.side} side`].filter(Boolean).join(' and a ');
function tunerPath(z, o) {
  const pts = [],
    N = 20,
    inv = (a, b) => {
      const d = a * a + b * b;
      return [a / d, -b / d];
    };
  const push = ([R, X]) => {
    const g = gammaFromZ(R, X, S.z0);
    pts.push(g.re.toFixed(4) + ' ' + (-g.im).toFixed(4));
  };
  if (o.side === 'antenna') {
    const [G, B] = inv(z.R, z.X),
      [r, x] = inv(G, B + o.Bs);
    for (let i = 0; i <= N; i++) push(inv(G, B + (o.Bs * i) / N));
    for (let i = 1; i <= N; i++) push([r, x + (o.Xs * i) / N]);
  } else {
    const [G, B] = inv(z.R, z.X + o.Xs);
    for (let i = 0; i <= N; i++) push([z.R, z.X + (o.Xs * i) / N]);
    for (let i = 1; i <= N; i++) push(inv(G, B + (o.Bs * i) / N));
  }
  return 'M' + pts.join('L');
}
const fmtSwr = s => (!isFinite(s) || s > 999 ? '∞' : s.toFixed(2) + ' : 1');

// ---- render ------------------------------------------------------------
// a length in feet, or in inches and centimetres when it is short (VHF and up)
const lenName = m =>
  m * FT_PER_M < 3 ? `${(m * FT_PER_M * 12).toFixed(2)} in (${(m * 100).toFixed(1)} cm)` : `${(m * FT_PER_M).toFixed(2)} ft`;
let lastPreset = S.preset;
// The stretch of antenna lengths (metres) drawn as the orange line and covered by the antenna sweep:
// the slider's normal travel, or half a wavelength around the current length for types that run to many wavelengths.
let antWin = null; // the sweep's range, fixed while it runs
// The sweep runs the whole travel of the length slider (0 to 250 ft), as far as this antenna type's model allows.
const ANT_MAX = 250 / FT_PER_M;
function sweepWindow(p) {
  const [lo, hi] = validRange(p, S.f);
  return lo < ANT_MAX ? [lo, Math.min(hi, ANT_MAX)] : [lo, hi];
}
function antWindow(p) {
  const l0 = C_M_MHZ / S.f,
    [vlo, vhi] = validRange(p, S.f);
  if (p.r[1] - p.r[0] <= 1.2 && S.antLen >= p.r[0] * l0 && S.antLen <= p.r[1] * l0)
    return [Math.max(vlo, p.r[0] * l0), Math.min(vhi, p.r[1] * l0)];
  return [Math.max(vlo, S.antLen - 0.25 * l0), Math.min(vhi, S.antLen + 0.25 * l0)];
}
// The green and amber zones are where a 50 ohm radio sees SWR up to 1.5 and 3. On a 50 ohm line they sit at the
// centre; on any other line they are circles off to one side.
function placeZones() {
  for (const [sel, sw] of [
    ['.zone.ok', 1.5],
    ['.zone.mid', 3],
  ]) {
    const g1 = (RADIO_Z / sw - S.z0) / (RADIO_Z / sw + S.z0),
      g2 = (RADIO_Z * sw - S.z0) / (RADIO_Z * sw + S.z0);
    const c = document.querySelector('#chart ' + sel);
    c.setAttribute('cx', (g1 + g2) / 2);
    c.setAttribute('r', (g2 - g1) / 2);
  }
}
function setNum(id, v) {
  const e = $(id);
  if (document.activeElement !== e) e.value = v;
}

// The sliders, number boxes and band buttons, set from the state.
function renderControls(v) {
  const { lam, el8 } = v;
  const laps = S.len / (lam / 2),
    lapStart = (Math.floor(laps + 1e-9) * lam) / 2;
  $('len').value = S.len * FT_PER_M;
  $('lenFine').value = Math.round(((S.len - lapStart) / (lam / 2)) * 1000);
  setNum('lenFt', +(S.len * FT_PER_M).toFixed(2));
  setNum('lenM', +S.len.toFixed(2));
  $('lenOut').textContent =
    `${el8.toFixed(3)} wavelengths · ${laps.toFixed(2)} laps of the chart · ${((el8 * 360) % 360).toFixed(0)}° into the current wavelength`;
  setNum('fN', +S.f.toPrecision(5));
  $('vf').value = S.vf;
  setNum('vfN', S.vf);
  $('lambdaOut').textContent = `One wavelength in this line: ${lam.toFixed(2)} m (${(lam * FT_PER_M).toFixed(1)} ft)`;
  setNum('z0N', S.z0);
  $('loss').value = S.loss;
  setNum('lossN', S.loss);
  $('R').value = S.R;
  setNum('RN', +S.R.toFixed(1));
  $('X').value = S.X;
  setNum('XN', +S.X.toFixed(1));
  $('cables').value = S.cable || '';
  [...document.querySelectorAll('#bands button')].forEach((b, i) => {
    b.setAttribute('aria-pressed', Math.abs(+b.dataset.f - S.f) < 1e-6);
    b.classList.toggle('sel', bandSel.has(+b.dataset.f));
    b.style.setProperty('--bc', bandColor(i));
  });
  for (const b of $('lenChips').children) b.setAttribute('aria-pressed', Math.abs(+b.dataset.l - el8) < 0.0006);
}
// The custom wire's editor: the table of points, the lengths, the transformer, the little drawing and the feed-point figures.
let cwRows = -1;
function renderWires() {
  const p = cur(),
    on = !!(p && p.fixed),
    c = S.cw;
  $('antCtl').classList.toggle('fixedLen', on);
  $('cwBox').hidden = !on;
  if (!on) return;
  const body = $('cwTab').tBodies[0];
  if (cwRows !== c.pts.length) {
    // rebuilt only when a point is added or removed, so typing is not interrupted
    cwRows = c.pts.length;
    body.replaceChildren(
      ...c.pts.map((_, i) => {
        const tr = document.createElement('tr'),
          td = h => {
            const d = document.createElement('td');
            d.innerHTML = h;
            return d;
          },
          mid = i > 0 && i < c.pts.length - 1;
        tr.append(
          td(String(i + 1)),
          ...[0, 1, 2].map(k =>
            td(
              `<input type="number" step="any" data-i="${i}" data-k="${k}" id="cw${i}_${k}" aria-label="${['x', 'y', 'height'][k]} of point ${i + 1}, feet">`,
            ),
          ),
          td(mid ? `<input type="radio" name="cwFeed" data-feed="${i}" aria-label="Feed at point ${i + 1}">` : ''),
          td(`<span id="cwL${i}" class="muted"></span>`),
          td(c.pts.length > 3 ? `<button data-del="${i}" title="Remove this point" aria-label="Remove point ${i + 1}">×</button>` : ''),
        );
        return tr;
      }),
    );
  }
  c.pts.forEach((pt, i) => {
    for (let k = 0; k < 3; k++) setNum(`cw${i}_${k}`, +(pt[k] * FT_PER_M).toFixed(2));
    $('cwL' + i).textContent = i + 1 < c.pts.length ? `${(cwDist(pt, c.pts[i + 1]) * FT_PER_M).toFixed(1)} ft` : '';
    const r = body.querySelector(`[data-feed="${i}"]`);
    if (r) r.checked = i === c.feed;
  });
  const [a, b] = cwSides(),
    n2 = (c.ns / c.np) ** 2;
  setNum('cwA', +(a * FT_PER_M).toFixed(2));
  setNum('cwB', +(b * FT_PER_M).toFixed(2));
  setNum('cwNp', c.np);
  setNum('cwNs', c.ns);
  setNum('cwLk', c.lk);
  setNum('cwCp', c.cp);
  setNum('cwRp', c.rp);
  setNum('cwLm', c.lm);
  setNum('cwRl', c.rl);
  $('cwRatio').textContent = n2 === 1 ? 'no transformer' : `${+n2.toPrecision(3)} : 1, so 50 Ω looks like ${ohms(50 * n2)} Ω`;
  $('cwGnd').value = c.gnd;
  $('cwTpl').value = '';
  // drawing: from above (x across, y up the page) and from the side (x across, height up), to one scale
  const xs = c.pts.map(q => q[0]),
    ys = c.pts.map(q => q[1]),
    zs = c.pts.map(q => q[2]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys),
    z1 = Math.max(...zs);
  const sc = Math.min(296 / Math.max(1, x1 - x0), 52 / Math.max(1, y1 - y0), 52 / Math.max(1, z1)),
    ox = 160 - ((x0 + x1) / 2) * sc,
    V = $('cwView');
  const top = q => [ox + q[0] * sc, 40 + ((y0 + y1) / 2 - q[1]) * sc],
    side = q => [ox + q[0] * sc, 140 - q[2] * sc],
    path = fn =>
      c.pts
        .map(
          (q, i) =>
            (i ? 'L' : 'M') +
            fn(q)
              .map(v => v.toFixed(1))
              .join(' '),
        )
        .join('');
  V.replaceChildren(
    el('text', { x: 4, y: 10 }, 'from above'),
    el('path', { class: 'w', d: path(top) }),
    el('circle', { cx: top(c.pts[c.feed])[0], cy: top(c.pts[c.feed])[1], r: 3, fill: 'var(--ink)' }),
    el('text', { x: 4, y: 84 }, 'from the side'),
    el('line', { class: 'gl', x1: 4, x2: 316, y1: 140, y2: 140 }),
    el('path', { class: 'w', d: path(side) }),
    el('circle', { cx: side(c.pts[c.feed])[0], cy: side(c.pts[c.feed])[1], r: 3, fill: 'var(--ink)' }),
    ...c.pts.map((q, i) => el('text', { x: top(q)[0] + 3, y: top(q)[1] - 3 }, String(i + 1))),
  );
  if (!modelOk) return;
  const z = wireZ(S.f),
    l0 = C_M_MHZ / S.f;
  {
    // current along the wire, laid out straight: where on the wire the work is being done on this band
    const { P, Ir, Ii, feedNode } = z.sol,
      d = [0],
      I = [...Ir].map((r, i) => Math.hypot(r, Ii[i])),
      pk = Math.max(...I) || 1;
    for (let i = 1; i < P.length; i++) d.push(d[i - 1] + cwDist(P[i - 1], P[i]));
    const X = i => 8 + (304 * d[i]) / d[d.length - 1],
      Y = i => 200 - (34 * I[i]) / pk;
    V.append(
      el('text', { x: 4, y: 160 }, `current along the wire on ${+S.f.toPrecision(4)} MHz (point 1 at the left, dot: feed)`),
      el('path', {
        d: `M8 200${P.map((_, i) => `L${X(i).toFixed(1)} ${Y(i).toFixed(1)}`).join('')}L312 200Z`,
        fill: 'color-mix(in srgb, var(--load) 30%, transparent)',
        stroke: 'var(--load)',
        'stroke-width': 1,
      }),
      el('circle', { cx: X(feedNode), cy: 200, r: 3, fill: 'var(--ink)' }),
    );
  }
  $('antOut').textContent =
    `${lenName(a + b).split(' (')[0]} of wire, ${((a + b) / l0).toFixed(2)} wavelengths on this band. At the wire the feed point is ${fmtZ({ R: z.Rw, X: z.Xw })}` +
    (n2 === 1 && !c.lk && !c.cp && !c.rp && !c.lm
      ? '.'
      : `; through the transformer the coax sees ${fmtZ(z)}.` +
        (z.eff < 0.995 ? ` The core takes ${Math.round((1 - z.eff) * 100)}% of the power.` : '')) +
    ' ' +
    p.resNote;
}

// The "2. Antenna" tab: type, length, what the length means, and the antenna's own trace on the chart.
function renderAntenna(v) {
  const { gL } = v;
  $('presets').value = S.preset;
  if (S.preset === '' && lastPreset !== '') $('rxBox').open = true;
  lastPreset = S.preset;
  $('presetNote').textContent = cur() ? cur().note : 'Typical feedpoint values. Real antennas vary with height, ground and surroundings.';
  $('antCtl').style.display = antMode() ? '' : 'none';
  $('wireCtl').style.display = antMode() ? 'flex' : 'none';
  $('wire').value = S.wire;
  let ad = '';
  if (antMode() && modelOk && !cur().fixed) {
    const p = cur(),
      [lo, hi] = antWindow(p),
      n = 160;
    for (let i = 0; i <= n; i++) {
      const z = antZ(p, S.f, lo + ((hi - lo) * i) / n);
      if (!isFinite(z.R) || !isFinite(z.X)) continue;
      const g = gammaFromZ(Math.max(0, z.R), z.X, S.z0);
      ad += (ad ? 'L' : 'M') + g.re.toFixed(4) + ' ' + (-g.im).toFixed(4);
    }
  }
  $('antTrace').setAttribute('d', ad);
  if (antMode()) {
    const p = cur(),
      l0 = C_M_MHZ / S.f,
      res = modelOk && p.res && resLen(p),
      off = res ? (S.antLen / res - 1) * 100 : 0;
    const loaded = p.m.t === 'loaded',
      coilOff = loaded && !res,
      many = multiBand(p),
      canCoil = S.antLen <= coilMax(p); // coilOff: this coil cannot tune a length near this one here
    $('antCoil').style.display = loaded && modelOk && (coilOff || Math.abs(off) >= 0.15) ? '' : 'none';
    $('antCoil').textContent = canCoil ? 'Choose a coil for this length' : 'Reset to a typical loaded length';
    $('ant').value = S.antLen * FT_PER_M;
    setNum('antFt', +(S.antLen * FT_PER_M).toFixed(S.antLen * FT_PER_M < 3 ? 3 : 2));
    setNum('antM', +S.antLen.toFixed(3));
    $('antWhat').textContent = `(${p.what})`;
    $('antMeans').textContent = lengthMeans(p, S.antLen);
    if (p.means === 'magloop') $('antMeans').dataset.eq = EQ_MAGLOOP;
    else $('antMeans').removeAttribute('data-eq');
    const best = bestLength(p),
      [vlo, vhi] = validRange(p, S.f),
      wl = `${(S.antLen / l0).toFixed(3)} wavelengths. `;
    $('antRes').style.display = res || best ? '' : 'none';
    $('antRes').textContent = best ? `Best length for the ${best.n} selected bands` : 'Trim to resonance';
    $('antOut').textContent = !modelOk
      ? `${wl}Not modelled: on this band the page can only work out this antenna type between ${lenName(vlo)} and ${lenName(vhi)}. The chart shows an open circuit.`
      : wl +
        (coilOff
          ? canCoil
            ? `The loading coil was chosen to tune ${lenName(S.coilLen)} on ${+(S.f0 || S.f).toPrecision(4)} MHz, so here the antenna is far from resonance.`
            : 'At this length the antenna needs no loading coil: pick a full-size type instead.'
          : p.resNote
            ? p.resNote
            : !res
              ? 'This type is not resonant anywhere near this length.'
              : (many
                  ? `Nearest resonant length: ${lenName(res)} (${(res / l0).toFixed(2)} wavelengths). `
                  : `Resonant at about ${lenName(res)}. `) +
                (Math.abs(off) < 0.15
                  ? 'You are right on it.'
                  : `You are ${Math.abs(off).toFixed(1)}% too ${off > 0 ? 'long' : 'short'}.` +
                    (loaded ? ' Trim it, or choose a coil to suit this length.' : ''))) +
        (best
          ? ` Best single length for the ${best.n} selected bands: ${lenName(best.len)}, where the SWR at the antenna runs from ${fmtSwr(Math.min(...best.swrs))} to ${fmtSwr(Math.max(...best.swrs))}` +
            (Math.max(...best.swrs) > 3 ? ', so no one length suits them all.' : '.')
          : bandSel.size > 1 && !many
            ? ' This is a single-band antenna type: the other selected bands are there for comparison.'
            : '');
  }
  renderWires();
  $('z0Echo').textContent = ohms(S.z0);
  $('loadSay').textContent = describeLoad(gL);
}
// The Smith chart: zones, the coax trace and the two dots.
function renderChart(v) {
  const { lam, alpha, gL, gIn } = v;
  buildLabels();
  placeZones();
  $('swr').setAttribute('r', mag(gL));
  // the last wavelength (two laps) is drawn bold, up to 250 earlier laps thin
  const d1 = Math.max(0, S.len - lam),
    d0 = Math.max(0, S.len - (250 * lam) / 2);
  const arc = (from, to, perLap) => {
    const n = Math.max(1, Math.ceil(((to - from) / (lam / 2)) * perLap));
    let d = '';
    for (let i = 0; i <= n; i++) {
      const g = gammaAt(gL, from + ((to - from) * i) / n, lam, alpha);
      d += (i ? 'L' : 'M') + g.re.toFixed(4) + ' ' + (-g.im).toFixed(4);
    }
    return d;
  };
  $('trace').setAttribute('d', arc(d1, S.len, 180));
  $('traceOld').setAttribute('d', d1 > d0 ? arc(d0, d1, S.loss > 0 ? 48 : 0) : '');
  place('loadDot', gL);
  place('loadHandle', gL);
  place('inDot', gIn);
  tag('loadTag', gL, -1);
  tag('inTag', gIn, 1);
}
// The SWR meter and what a tuner at the radio would have to do.
function renderTuner(v) {
  const { gL, zIn, gR, odd } = v;
  meter(
    'm1',
    gR,
    odd
      ? `Your antenna, through this ${ohms(S.z0)} Ω line, straight into a 50 Ω radio with no tuner or balun. This line is not 50 Ω, so its length changes this reading.`
      : S.loss > 0
        ? 'Your antenna, through this coax, with no tuner. Cable loss improves this a little, but only by burning power.'
        : 'Your antenna, through this coax, with no tuner. Changing the antenna moves this needle; coax length does not.',
  );
  const tu = tunerInfo(zIn, gR, gL),
    noTuner = !tunerBand(S.f) && tu.s > 1.5,
    need = !!tu.sol && tu.s > 1.5 && !noTuner;
  $('fix').setAttribute('d', need ? tunerPath(zIn, tu.sol) : '');
  $('fixDot').style.display = need ? '' : 'none';
  place('fixDot', gammaFromZ(RADIO_Z, 0, S.z0));
  const power = tu.lossy
    ? `Of every 100 W, about ${tu.reach.toFixed(0)} W reaches the antenna. The coax turns the rest into heat, and a tuner at the radio cannot get that back.`
    : 'Almost nothing is lost in this coax, so nearly all the power still reaches the antenna.';
  const short = e => fmtComp(e).replace(' (inductor)', '');
  $('tV').textContent = noTuner ? 'not on this band' : !tu.sol ? 'cannot match' : need ? 'SWR 1 : 1 at the radio' : 'not needed';
  $('tP').textContent = need ? 'tuner set to ' + [tu.sol.series, tu.sol.shunt].filter(Boolean).map(short).join(' + ') : 'tuner';
  $('tR').hidden = !need && !noTuner;
  $('tRb').className = 'badge ' + (noTuner ? 'poor' : tu.s <= 3 ? 'matched' : tu.s <= 10 ? 'compromise' : 'poor');
  $('tRb').textContent = noTuner
    ? 'Antenna tuners cover about 1.8 to 54 MHz, not this band'
    : tu.s <= 3
      ? 'Within the range of most tuners, including the one built into a radio'
      : tu.s <= 10
        ? 'Within the range of most external tuners, too much for a built-in one'
        : 'Outside the range of most tuners: fix the antenna first';
  $('tS').textContent = noTuner
    ? `On this band the match has to be made at the antenna: its length, or the matching section made for this type. ${power}`
    : !tu.sol
      ? 'Nothing here is absorbing power, so a tuner has nothing to match.'
      : !need
        ? `The SWR is already low enough for any radio. ${power}`
        : `The coil goes in line and the capacitor goes across the ${tu.sol.side} side. ` +
          (tu.auto
            ? ''
            : 'This one needs a different arrangement from a simple autotuner (coil in line, capacitor across); a manual tuner usually copes. ') +
          power;
  $('oReach').textContent = `${tu.reach.toFixed(0)}%`;
}
// The "Numbers at the radio end of the coax" readouts.
function renderReadouts(v) {
  const { gL, zIn, gR, el8 } = v;
  $('oZ').textContent = fmtZ(zIn);
  $('oEq').textContent = fmtEq(zIn).replace(' (inductor)', '');
  $('oSwr').textContent = fmtSwr(swr(gR));
  $('oSwrL').textContent = fmtSwr(swr(gL));
  $('oG').textContent = `${mag(gR).toFixed(3)} ∠ ${fx((Math.atan2(gR.im, gR.re) * 180) / Math.PI, 0)}°`;
  const rl = returnLoss(gR);
  $('oRl').textContent = isFinite(rl) && rl < 99 ? rl.toFixed(1) + ' dB' : '∞ (no reflection)';
  const lossDb = (S.loss * S.len * FT_PER_M) / 100;
  $('oLoss').textContent = `${lossDb.toFixed(2)} dB (${(100 - 100 * Math.pow(10, -lossDb / 10)).toFixed(0)}% lost)`;
  $('note').textContent = note(gL, el8);
}
// Everything on the page, from the state. Called after every change.
function render() {
  applyCable();
  applyPreset();
  const lam = maxLen(),
    alpha = alphaNpPerM(S.loss);
  S.len = clamp(S.len, 0, MAX_LEN);
  const gL = gammaFromZ(S.R, S.X, S.z0);
  const gIn = gammaAt(gL, S.len, lam, alpha);
  const zIn = zFromGamma(gIn, S.z0);
  const gR = radioG(zIn),
    odd = Math.abs(S.z0 - RADIO_Z) > 0.5; // gR: what a 50 ohm radio sees. odd: the line is not 50 ohms
  const el8 = S.len / lam;
  const v = { lam, alpha, gL, gIn, zIn, gR, odd, el8 };
  renderControls(v);
  renderAntenna(v);
  renderChart(v);
  renderTuner(v);
  renderReadouts(v);

  renderStrip(gL, lam, alpha);
  renderFixes(gL, gR, zIn, lam, alpha);
  const band = ALL_BANDS.find(b => Math.abs(b[1] - S.f) < 1e-6);
  $('tabBand').textContent = bandSel.size > 1 ? `Multi (${bandSel.size})` : band ? band[0] : `${+S.f.toPrecision(5)} MHz`;
  $('tabSwr').textContent = fmtSwr(swr(gR));
  $('tabSel').textContent = `${bandSel.size} selected`;
  $('tabAnt').textContent = antMode() ? lenName(S.antLen).split(' (')[0] : 'R and X';
  $('tabCoax').textContent = `${+(S.len * FT_PER_M).toFixed(1)} ft`;
  renderBands();
  renderSweep();
  if (wireQ.size && antMode() && cur().fixed)
    $('swSay').textContent = 'Still working out the curve: it fills in over a second or two. ' + $('swSay').textContent;
  renderPattern();
  renderGuide(gL, gR, lam);
}

// ---- what to change to make it resonant ---------------------------------
const lenDelta = m => {
  const ft = m * FT_PER_M;
  return ft < 3 ? `${(ft * 12).toFixed(1)} in (${(m * 100).toFixed(1)} cm)` : `${ft.toFixed(2)} ft (${m.toFixed(2)} m)`;
};
function xNeedle(id, R, X) {
  const open = !isFinite(R) || R > 1e5,
    tol = 0.02 * S.z0;
  $(id + 'n').style.left = (open ? 50 : 50 + (100 / Math.PI) * Math.atan(X / S.z0)).toFixed(2) + '%';
  $(id + 'v').textContent = open
    ? 'open circuit'
    : Math.abs(X) <= tol
      ? `X = ${fx(X, 1)} Ω · resonant`
      : `X = ${fx(X, 1)} Ω · ${X < 0 ? 'capacitive' : 'inductive'}`;
  return !open && Math.abs(X) <= tol;
}
let fixActs = [],
  fixKey = '',
  fixTop = '';
function renderFixes(gL, gIn, zIn, lam, alpha) {
  const antOk = xNeedle('x1', S.R, S.X),
    radioOk = xNeedle('x2', zIn.R, zIn.X);
  const key = [
    wireVer,
    S.f,
    S.vf,
    S.z0,
    S.R,
    S.X,
    S.loss,
    S.len.toFixed(4),
    S.preset,
    S.antLen,
    S.wire,
    S.q,
    S.rg,
    S.f0,
    S.coilLen,
    modelOk,
  ].join();
  if (key === fixKey) return;
  fixKey = key;
  fixActs = [];
  const items = [],
    m = mag(gL),
    dead = S.R < 0.05 || S.R > 1e5; // short, open or pure reactance
  const add = (v, badge, head, body, act) => items.push({ v, badge, head, body, act });
  const swrTag = g => `SWR ${fmtSwr(swr(g))}`;

  // 1. the antenna: the standard fix
  const p = cur(),
    box = p && p.m && p.m.ratio; // box: this type has its own match box at the feedpoint
  const atAntenna = box
    ? 'That is the job of the match box at the feedpoint. Check the box and its connections; a different coax length will not help.'
    : 'Trimming cannot change that. It is normally fixed at the antenna with a transformer or match box made for this type, or left to a tuner.';
  const odd = Math.abs(S.z0 - RADIO_Z) > 0.5,
    line = odd ? 'line' : 'coax';
  if (antMode() && !modelOk)
    add(
      'poor',
      'Not modelled',
      'This length is outside what the page can work out for this antenna type on this band',
      'The chart shows an open circuit. Change the length or the band, or pick a different antenna type.',
    );
  else if (dead)
    add(
      'poor',
      'No fix',
      'Nothing is absorbing power',
      'A short, open or pure reactance cannot be made into a usable load by trimming, by a tuner or by coax length.',
    );
  else if (antOk && m <= 0.2001)
    add(
      'matched',
      (odd && swr(gIn) > 1.5 ? 'Antenna OK: ' : 'Done: ') + swrTag(gL) + (odd ? ' on the line' : ''),
      'The antenna is resonant and matched',
      `Nothing to change at the antenna. ` +
        `It is a plain ${fx(S.R, 1)} Ω, close enough to the ${ohms(S.z0)} Ω ${line}.` +
        (odd ? ' A 50 Ω radio still needs the right line length, a balun or a tuner at its end: see below.' : ''),
    );
  else if (antOk)
    add(
      'compromise',
      'Resonant: ' + swrTag(gL),
      'The antenna is resonant, but not matched to the coax',
      `${p && p.m ? 'It is the right length, a' : 'It is a'} plain ${fx(S.R, 1)} Ω with no reactance, but that is not ${ohms(S.z0)} Ω. ${atAntenna}`,
    );
  else if (p && p.fixed)
    add(
      'info',
      'Reshape',
      'Change the wire, not the coax',
      'This antenna is solved from the shape you drew. Under "2. Antenna", lengthen or shorten the wire each side of the feed and watch the SWR graph: the dip moves down in frequency as a side gets longer. If the dip is in the right place but not deep enough, try another transformer ratio.',
    );
  else if (p && p.m) {
    const res = p.res && resLen(p);
    if (res) {
      const z = antZ(p, S.f, res),
        g = gammaFromZ(z.R, z.X, S.z0),
        d = res - S.antLen;
      add(
        verdict(mag(g)),
        'First choice: ' + swrTag(g),
        `Make the antenna ${lenDelta(Math.abs(d))} ${d < 0 ? 'shorter' : 'longer'}`,
        `This is the standard fix: get the antenna itself resonant. That brings it to ${lenName(res)} (${p.what}${multiBand(p) ? `, ${(res / (C_M_MHZ / S.f)).toFixed(2)} wavelengths: the resonance nearest its present length` : ''}), a plain ${fx(z.R, 1)} Ω. ` +
          (d < 0 ? 'Fold the ends back before you cut, in case it needs to go the other way.' : 'It is too short for this frequency.') +
          (mag(g) > 0.2001 ? ` It will still not be ${ohms(S.z0)} Ω after that. ${atAntenna}` : ''),
        () => {
          S.antLen = res;
        },
      );
      if (p.m.t === 'loaded' && S.antLen <= coilMax(p))
        add(
          'info',
          'Or the coil',
          'Keep this length and change the coil',
          `About ${uH(coilFor(p))}${p.m.dip ? ' in each coil' : ''} would tune this length on ${+S.f.toPrecision(4)} MHz. On a real antenna that means a different coil, or moving its tap.`,
          () => recoil(p),
        );
    } else if (p.m.t === 'loaded' && S.antLen <= coilMax(p))
      add(
        'poor',
        'Wrong coil',
        `This antenna's coil was chosen to tune ${lenName(S.coilLen)} on ${+(S.f0 || S.f).toPrecision(4)} MHz`,
        `A loading coil only tunes one length on one band. Use the antenna made for this band, or click to choose a coil that tunes this length on ${+S.f.toPrecision(4)} MHz (about ${uH(coilFor(p))}${p.m.dip ? ' each' : ''}).`,
        () => recoil(p),
      );
    else if (p.m.t === 'loaded')
      add(
        'poor',
        'No coil needed',
        'This is too long to need a loading coil',
        'Pick a full-size antenna type for this length, or click to go back to a typical loaded length.',
        () => recoil(p),
      );
    else
      add(
        'poor',
        'Cannot trim',
        'This antenna type is not resonant near this length',
        'Antennas like this come with a coil or match box at the feedpoint made for the job. Without one, a tuner is the only option.',
      );
  } else if (S.R <= 1e5 && m <= 0.995)
    add(
      'compromise',
      'No length set',
      'This antenna has reactance',
      'These R and X values were typed in or dragged, so there is no length to trim here. Pick an antenna type with a length control to see how trimming fixes it at the source.',
    );

  // 2. a tuner at the radio end: the usual fallback
  const tu = tunerInfo(zIn, gIn, gL);
  if (dead) {
    /* nothing useful to add */
  } else if (!tunerBand(S.f) && tu.s > 1.5)
    add(
      'poor',
      'No tuner here',
      'A tuner is not the answer on this band',
      'Antenna tuners are made for about 1.8 to 54 MHz. On this band the match has to be made at the antenna: trim it, or use the matching section made for this type.',
    );
  else if (tu.s <= 1.5) add('matched', 'Not needed', 'No tuner needed', `The radio sees ${swrTag(gIn)}, which it is happy with as it is.`);
  else if (tu.sol)
    add(
      tu.s <= 10 ? 'compromise' : 'poor',
      tu.s <= 3 ? 'Fallback: any tuner' : tu.s <= 10 ? 'Fallback: external tuner' : 'Out of tuner range',
      'Or let a tuner at the radio handle it',
      `The usual answer when you cannot change the antenna. It would settle near a ${tunerParts(tu.sol)}. The radio then sees SWR 1 : 1, but the antenna is unchanged and the SWR on the coax is still ${fmtSwr(swr(gL))}` +
        (tu.lossy
          ? `, so about ${(100 - tu.reach).toFixed(0)} of every 100 W is lost in the coax.`
          : '. This coax loses almost nothing, so that costs you very little.'),
    );

  // 3. line length. On 50 ohm coax it is not a fix. A line of any other impedance works as a transformer, so it is.
  if (!dead && odd && m <= 0.995) {
    const at = d => swr(radioG(zFromGamma(gammaAt(gL, d, lam, alpha), S.z0)));
    let bd = S.len,
      bs = at(S.len);
    for (let i = -360; i <= 360; i++) {
      // a quarter wave either side covers every possibility
      const d = S.len + (i * lam) / 1440;
      if (d < 0 || d > MAX_LEN) continue;
      const v = at(d);
      if (v < bs - 1e-3) {
        bs = v;
        bd = d;
      }
    }
    const now = at(S.len),
      same = bs > now - 0.02;
    if (same)
      add(
        'info',
        'Line length',
        `This ${ohms(S.z0)} Ω line is acting as a transformer`,
        `Because the line is not 50 Ω, its length changes what a 50 Ω radio sees. This length is already the best one nearby: SWR ${fmtSwr(now)} at the radio.` +
          (now > 1.5 ? ' To do better, match at the radio end with a balun or transformer made for this line, or a tuner.' : ''),
      );
    else
      add(
        verdict((bs - 1) / (bs + 1)),
        `Line length: SWR ${fmtSwr(bs)}`,
        `Make the line ${lenDelta(Math.abs(bd - S.len))} ${bd > S.len ? 'longer' : 'shorter'}`,
        `This line is ${ohms(S.z0)} Ω, not 50 Ω, so it works as a transformer and its length changes what a 50 Ω radio sees. At ${lenName(bd)} the radio would see SWR ${fmtSwr(bs)} instead of ${fmtSwr(now)}. The SWR on the line itself stays ${fmtSwr(swr(gL))}.`,
        () => {
          S.len = bd;
        },
      );
  } else if (!dead && tu.s > 1.5 && m <= 0.995) {
    const tol = lam * 1e-4,
      resistive = start => usefulLengths(gL, lam, alpha, S.z0, start).filter(q => q.kind === 'resistive');
    const longer = resistive(S.len).find(q => q.d > S.len + tol && q.d <= MAX_LEN);
    const shorter = resistive(Math.max(0, S.len - lam / 2))
      .filter(q => q.d < S.len - tol)
      .pop();
    const how = [longer && `adding ${lenDelta(longer.d - S.len)}`, shorter && `cutting ${lenDelta(S.len - shorter.d)}`]
      .filter(Boolean)
      .join(' or ');
    add(
      'info',
      'Not a fix',
      'Changing the coax length',
      (radioOk
        ? 'At this length the radio already sees no reactance, which can look like a resonant antenna. It is not: '
        : how
          ? `You could hide the reactance from the radio by ${how}, but `
          : '') +
        `the SWR stays at ${fmtSwr(swr(gIn))} and the antenna is untouched. Coax length only changes what a tuner has to work with. Cut the coax to the length that reaches.` +
        (S.loss > 0
          ? ' Longer coax can make the SWR at the radio look better, but only because more power is being lost in the cable.'
          : ''),
    );
  }

  fixTop = items[0] ? items[0].head : '';
  $('tabFix').textContent = items[0] ? items[0].badge.split(':')[0] : '';
  $('fixes').replaceChildren(
    ...items.map(it => {
      const li = document.createElement('li'),
        box = document.createElement(it.act ? 'button' : 'div');
      const badge = document.createElement('span'),
        head = document.createElement('b'),
        body = document.createElement('span');
      if (it.act) {
        box.dataset.i = fixActs.push(it.act) - 1;
        box.title = 'Click to apply';
      } else box.className = 'item';
      badge.className = 'badge ' + it.v;
      badge.textContent = it.badge;
      head.textContent = it.head + (it.act ? '  (click to apply)' : '');
      body.textContent = it.body;
      box.append(badge, head, body);
      li.append(box);
      return li;
    }),
  );
}
$('fixes').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) {
    fixActs[b.dataset.i]();
    render();
  }
});

function describeLoad(gL) {
  if (antMode() && !modelOk)
    return 'This length is outside what the page can work out for this antenna type on this band, so it is shown as an open circuit.';
  if (S.R > 1e5) return 'Open end: nothing is connected, so all the power bounces back. This sits on the right-hand edge of the chart.';
  if (S.R < 0.05 && Math.abs(S.X) < 0.05) return 'Shorted end: all the power bounces back. This sits on the left-hand edge of the chart.';
  const k = S.R / S.z0,
    z = ohms(S.z0);
  const r =
    k > 1.1
      ? `Resistance is ${+k.toPrecision(2)} times the coax's ${z} Ω, so the orange dot sits to the right of centre`
      : k < 0.9
        ? `Resistance is ${+k.toPrecision(2)} times the coax's ${z} Ω, so the orange dot sits to the left of centre`
        : `Resistance is about the same as the coax's ${z} Ω`;
  const x =
    Math.abs(S.X) < 0.05 * S.z0
      ? 'There is almost no reactance, so it stays on the centre line (resonant).'
      : S.X < 0
        ? 'The reactance is capacitive (negative), which pushes the dot into the lower half.'
        : 'The reactance is inductive (positive), which pushes the dot into the upper half.';
  const m = mag(gammaFromZ(S.R, S.X, RADIO_Z)); // the zones are drawn for a 50 ohm radio
  return `${r}. ${x} Result: SWR ${fmtSwr(swr(gL))}, ${m <= 0.2001 ? 'already in the green zone' : m <= 0.5001 ? 'in the amber zone' : 'outside both zones'}.`;
}
const verdict = m => (m <= 0.2001 ? 'matched' : m <= 0.5001 ? 'compromise' : 'poor');
function meter(id, g, sub) {
  const m = Math.min(1, mag(g));
  $(id + 'n').style.left = (m * 100).toFixed(2) + '%';
  $(id + 'v').textContent = `SWR ${fmtSwr(swr(g))} · ${verdict(m)}`;
  $(id + 's').textContent = sub;
}
function place(id, g) {
  $(id).setAttribute('cx', g.re);
  $(id).setAttribute('cy', -g.im);
}
function tag(id, g, side) {
  const t = $(id);
  t.setAttribute('x', g.re + 0.045 * side);
  t.setAttribute('y', -g.im - 0.045);
  t.setAttribute('text-anchor', side < 0 ? 'end' : 'start');
}

function note(gL, e) {
  if (mag(gL) < 0.005) return 'Matched load: the point sits at the centre and no length of line moves it. SWR stays 1 : 1.';
  const q = Math.round(e / 0.25),
    lossy = S.loss > 0 ? ' (approximately, because of the loss)' : '';
  if (q > 0 && Math.abs(e / 0.25 - q) < 0.02) {
    return q % 2
      ? `Odd quarter wavelength: the line inverts the load, Zin = Z0² ÷ Zload${lossy}. A short looks open, high looks low.`
      : `Whole half wavelength: the point is back on the load, so the radio sees Zload itself${lossy}.`;
  }
  if (S.loss > 0)
    return 'With loss the reflection shrinks on its way back, so the path spirals in toward the centre: the SWR at the radio looks better than it is at the load.';
  return 'Longer line moves the point clockwise around the dashed SWR circle. The SWR never changes; only the mix of resistance and reactance does.';
}

// ---- line strip --------------------------------------------------------
const X_LOAD = 560,
  X_FAR = 40,
  Y_BASE = 84,
  H = 60;
const sx = (d, span) => X_LOAD - (d / span) * (X_LOAD - X_FAR);
function renderStrip(gL, lam, alpha) {
  const span = Math.max(lam, S.len),
    waves = span / lam;
  const N = Math.round(clamp(waves * 24, 260, 5000)),
    // Voltage at d metres back from the antenna, with the wave leaving the radio as 1. The forward wave is biggest at
    // the radio and fades toward the antenna (the coax loss); the reflection adds the humps. 1 = twice the forward wave.
    fwd = d => Math.min(1.1, Math.exp(alpha * (d - S.len))) / 2,
    volt = d => {
      const g = gammaAt(gL, d, lam, alpha);
      return fwd(d) * Math.hypot(1 + g.re, g.im);
    },
    at = (d, v) => sx(d, span).toFixed(1) + ' ' + (Y_BASE - v * H).toFixed(1);
  let all = '',
    live = '',
    flat = '';
  for (let i = 0; i <= N; i++) all += (i ? 'L' : 'M') + at((span * i) / N, volt((span * i) / N));
  const m = Math.max(1, Math.round((N * S.len) / span));
  let hi = [0, -1],
    lo = [0, 9];
  for (let i = 0; i <= m; i++) {
    const d = (S.len * i) / m,
      v = volt(d);
    live += (i ? 'L' : 'M') + at(d, v);
    flat += (i ? 'L' : 'M') + at(d, fwd(d));
    if (v > hi[1]) hi = [d, v];
    if (v < lo[1]) lo = [d, v];
  }
  $('env').setAttribute('d', all);
  $('envLive').setAttribute('d', live);
  $('envFwd').setAttribute('d', flat);
  // the highest and lowest spots on the coax in use, named, when there is a hump worth pointing at
  const dot = ([d, v], name, up) => {
    const x = sx(d, span),
      y = Y_BASE - v * H;
    return [
      el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3.5, fill: 'var(--in)' }),
      el('text', { x: clamp(x, 70, 530).toFixed(1), y: (up ? Math.max(30, y - 7) : y + 17).toFixed(1), 'text-anchor': 'middle' }, name),
    ];
  };
  $('envMarks').replaceChildren(
    ...(hi[1] / Math.max(lo[1], 1e-9) > 1.15 && S.len > 0 ? [...dot(hi, 'highest', true), ...dot(lo, 'lowest', false)] : []),
  );
  // where 100 W from the radio ends up (with the radio end matched, as in the band table)
  const a = Math.exp(2 * alpha * S.len),
    g2 = Math.min(mag(gL), 0.9999) ** 2,
    reach = (100 * a * (1 - g2)) / (a * a - g2);
  $('stripPower').textContent =
    alpha > 0
      ? `100 W in: ${reach.toFixed(0)} W reaches the antenna, ${(100 - reach).toFixed(0)} W heats the coax`
      : 'This cable is set to no loss: all 100 W reaches the antenna';
  const xr = sx(S.len, span);
  $('lineRest').setAttribute('x1', X_FAR);
  $('lineRest').setAttribute('x2', xr);
  $('lineLive').setAttribute('x1', xr);
  $('lineLive').setAttribute('x2', X_LOAD);
  $('radio').setAttribute('transform', `translate(${xr.toFixed(1)} 0)`);

  // scale: quarter-wave marks while they are readable, feet from the load beyond that
  const marks = [];
  if (waves <= 2.5) {
    const names = ['λ/4', 'λ/2', '3λ/4', 'λ'];
    for (let i = 1; (i * lam) / 4 <= span * 1.0001; i++) marks.push([(i * lam) / 4, i <= 4 ? names[i - 1] : i % 4 ? '' : i / 4 + 'λ']);
  } else {
    const ft = span * FT_PER_M,
      step = [1, 2, 5, 10, 20, 25, 50, 100].find(v => ft / v <= 6) || 100;
    for (let v = step; v <= ft * 1.0001; v += step) marks.push([v / FT_PER_M, v + ' ft']);
  }
  $('ticks').replaceChildren(
    ...marks.flatMap(([d, t]) => {
      const x = sx(d, span).toFixed(1);
      return [el('line', { x1: x, x2: x, y1: 122, y2: 130, stroke: 'var(--grid)' }), el('text', { x, y: 144, 'text-anchor': 'middle' }, t)];
    }),
  );
}
