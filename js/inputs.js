// Inputs, the all-bands table and the tabs.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- inputs ------------------------------------------------------------
// A typed or dragged number: ignore an empty or unfinished entry, otherwise store it and redraw.
// Leaving the box redraws too, which puts the stored (clamped) value back in it.
function onNum(ids, set) {
  for (const id of [].concat(ids)) {
    $(id).addEventListener('input', e => {
      if (e.target.value !== '' && isFinite(+e.target.value)) {
        set(+e.target.value);
        render();
      }
    });
    $(id).addEventListener('blur', render);
  }
}
function bind(id, key, lo, hi, fromSlider) {
  const apply = v => {
    if (isFinite(v)) {
      if (key === 'vf' || key === 'z0' || key === 'loss') S.cable = null;
      if (key === 'R' || key === 'X') S.preset = '';
      S[key] = clamp(v, lo, hi);
      render();
    }
  };
  if ($(id)) $(id).addEventListener('input', e => apply(fromSlider ? fromSlider(+e.target.value) : +e.target.value));
  $(id + 'N').addEventListener('input', e => {
    if (e.target.value !== '') apply(+e.target.value);
  });
  $(id + 'N').addEventListener('blur', render);
}
bind('f', 'f', 0.1, 3000, v => +Math.pow(10, v).toPrecision(4));
bind('vf', 'vf', 0.3, 1);
bind('z0', 'z0', 1, 1000);
bind('loss', 'loss', 0, 50);
bind('R', 'R', 0, 1e7);
bind('X', 'X', -1e7, 1e7);

$('len').addEventListener('input', e => {
  stop();
  S.len = e.target.value / FT_PER_M;
  render();
});
$('lenFine').addEventListener('input', e => {
  stop();
  const half = maxLen() / 2,
    v = Math.min(+e.target.value, 999.5); // stay inside the current lap
  S.len = Math.floor(S.len / half + 1e-9) * half + (v / 1000) * half;
  render();
});
onNum('lenFt', v => {
  stop();
  S.len = v / FT_PER_M;
});
onNum('lenM', v => {
  stop();
  S.len = v;
});
$('lenChips').addEventListener('click', e => {
  if (e.target.dataset.l == null) return;
  stop();
  S.len = e.target.dataset.l * maxLen();
  render();
});
$('cables').addEventListener('change', e => {
  S.cable = e.target.value || null;
  render();
});
// Bands are multi-select. Clicking one adds it and works on it; clicking a selected one removes it.
function pickBand(f, toggle) {
  if (toggle && bandSel.has(f)) {
    if (Math.abs(f - S.f) > 1e-6) bandSel.delete(f);
    else if (bandSel.size > 1) {
      bandSel.delete(f);
      S.f = [...bandSel].pop();
    }
  } else {
    bandSel.add(f);
    S.f = f;
  }
  render();
}
$('bands').addEventListener('click', e => {
  const f = +e.target.dataset.f;
  if (f) pickBand(f, true); // plain toggle: click to add, click again to remove
});
$('presets').addEventListener('change', e => {
  stop();
  S.preset = e.target.value;
  const p = cur();
  S.f0 = S.f; // a loading coil is chosen for the band in use when the type is picked
  S.rg = (p && p.rg) || 0;
  S.hFeed = null;
  if (p && p.onPick) p.onPick(p); // before the length: it may change the band or the wire
  if (p && p.m) {
    S.antLen = typicalLen(p);
    S.coilLen = S.antLen;
  }
  if (p && !p.m) {
    S.R = p.R === null ? S.z0 : p.R;
    S.X = p.X;
  } // a fixed test load
  render();
});
$('ant').addEventListener('input', e => {
  stop();
  S.antLen = e.target.value / FT_PER_M;
  render();
});
for (const [id, u] of [
  ['antFt', 1 / FT_PER_M],
  ['antM', 1],
]) {
  $(id).addEventListener('input', e => {
    if (e.target.value !== '' && +e.target.value > 0) {
      stop();
      S.antLen = +e.target.value * u;
      render();
    }
  });
  $(id).addEventListener('blur', render);
}
$('antRes').addEventListener('click', () => {
  stop();
  const p = cur(),
    b = bestLength(p),
    r = !b && p.res && resLen(p);
  if (b) S.antLen = b.len;
  else if (r) S.antLen = r;
  render();
});
$('antCoil').addEventListener('click', () => {
  stop();
  recoil(cur());
  render();
});
$('wire').addEventListener('change', e => {
  S.wire = e.target.value;
  render();
});

// drag the load on the chart (mouse may also click anywhere inside the chart)
const chart = $('chart');
function loadFromPointer(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(chart.getScreenCTM().inverse());
  const g = { re: p.x, im: -p.y },
    m = mag(g);
  if (m > 0.995) {
    g.re *= 0.995 / m;
    g.im *= 0.995 / m;
  }
  const z = zFromGamma(g, S.z0);
  S.preset = '';
  S.R = Math.max(0, +z.R.toFixed(1));
  S.X = +z.X.toFixed(1);
  render();
}
let dragging = false;
chart.addEventListener('pointerdown', e => {
  const onHandle = e.target.id === 'loadHandle';
  if (!onHandle && e.pointerType !== 'mouse') return; // keep touch scrolling outside the handle
  if (!onHandle) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(chart.getScreenCTM().inverse());
    if (Math.hypot(p.x, p.y) > 1) return;
  }
  dragging = true;
  e.target.setPointerCapture(e.pointerId);
  e.preventDefault();
  loadFromPointer(e);
});
chart.addEventListener('pointermove', e => {
  if (dragging) loadFromPointer(e);
});
for (const t of ['pointerup', 'pointercancel'])
  chart.addEventListener(t, () => {
    dragging = false;
  });

// sweep animation: one wavelength every 12 seconds
let raf = 0,
  last = 0,
  sweeping = '',
  antDir = 1;
function tick(t) {
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
  last = t;
  if (sweeping === 'coax') {
    // one wavelength every 12 seconds
    S.len += (maxLen() * dt) / 12;
    if (S.len >= MAX_LEN) S.len = 0;
  } else {
    // antenna: back and forth along the whole slider, 0.07 wavelengths a second
    if (!antMode()) return stop();
    const [lo, hi] = antWin;
    S.antLen += ((antDir * 0.07 * C_M_MHZ) / S.f) * dt;
    if (S.antLen >= hi) {
      S.antLen = hi;
      antDir = -1;
    }
    if (S.antLen <= lo) {
      S.antLen = lo;
      antDir = 1;
    }
  }
  render();
  raf = requestAnimationFrame(tick);
}
function stop() {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
  last = 0;
  sweeping = '';
  antWin = null;
  for (const id of ['play', 'antPlay']) {
    $(id).setAttribute('aria-pressed', 'false');
    $(id).textContent = '▶ Sweep';
  }
  render();
}
for (const [id, kind] of [
  ['play', 'coax'],
  ['antPlay', 'ant'],
])
  $(id).addEventListener('click', () => {
    const was = sweeping;
    stop();
    if (was === kind) return;
    if (kind === 'ant') antWin = sweepWindow(cur());
    sweeping = kind;
    $(id).setAttribute('aria-pressed', 'true');
    $(id).textContent = '❚❚ Pause';
    raf = requestAnimationFrame(tick);
  });

// ---- the same antenna and coax on every band ----------------------------
function bandRow(f) {
  const p = cur(),
    c = CABLES[S.cable];
  let z = { R: S.R, X: S.X };
  if (p && p.m) {
    const [lo, hi] = validRange(p, f);
    if (S.antLen < lo || S.antLen > hi) return null;
    z = antZ(p, f, S.antLen, f);
  }
  if (!isFinite(z.R) || !isFinite(z.X)) return null;
  const loss = c ? c.k1 * Math.sqrt(f) + c.k2 * f : S.loss;
  const gL = gammaFromZ(Math.max(0, z.R), z.X, S.z0),
    gIn = gammaAt(gL, S.len, wavelength(f, S.vf), alphaNpPerM(loss));
  const a = Math.pow(10, (loss * S.len * FT_PER_M) / 1000),
    g2 = Math.min(mag(gL), 0.9999) ** 2;
  return { z, gIn, s: swr(radioG(zFromGamma(gIn, S.z0))), reach: (100 * a * (1 - g2)) / (a * a - g2) };
}
let bandKey = '';
const bandSel = new Set([14.2]); // selected bands: the working one, plus any added to compare (faint dots on the chart)
const bandColor = i => `hsl(${Math.round(i * 137.5 + 200) % 360} 80% 55%)`; // golden-angle steps keep neighbours apart
function renderBands() {
  const key = [
    wireVer,
    S.f,
    S.vf,
    S.z0,
    S.R,
    S.X,
    S.loss,
    S.len,
    S.preset,
    S.antLen,
    S.cable,
    S.wire,
    S.q,
    S.rg,
    S.f0,
    S.coilLen,
    ...bandSel,
  ].join();
  if (key === bandKey) return;
  bandKey = key;
  const p = cur(),
    td = (tr, t) => {
      const c = document.createElement('td');
      c.textContent = t;
      tr.append(c);
      return c;
    };
  $('bandHint').textContent =
    p && p.m
      ? `Your ${p.n.toLowerCase()} stays ${lenName(S.antLen)} long and the coax stays ${(S.len * FT_PER_M).toFixed(1)} ft. This is how that one setup behaves on each band.` +
        (multiBand(p) ? '' : p.bandsNote || ' This is a single-band design, so expect the other bands to be far off.')
      : 'This load is a fixed R and X, so only the coax changes from band to band.';
  $('idealNote').hidden = S.loss > 0;
  const ghosts = [];
  $('bandRows').replaceChildren(
    ...ALL_BANDS.map(([name, f], i) => {
      const tr = document.createElement('tr'),
        r = bandRow(f),
        now = Math.abs(f - S.f) < 1e-6;
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = bandSel.has(f);
      box.dataset.b = f;
      box.disabled = !r;
      box.style.accentColor = bandColor(i);
      box.setAttribute('aria-label', `Show ${name} on the chart`);
      td(tr, '').append(box);
      td(tr, name).style.color = box.checked && r ? bandColor(i) : '';
      if (now) tr.className = 'on';
      if (!r) {
        td(tr, '—');
        td(tr, '—');
        td(tr, '—');
        td(tr, '—');
        return tr;
      }
      if (box.checked && !now)
        ghosts.push(
          el('circle', { cx: r.gIn.re, cy: -r.gIn.im, r: 0.034, fill: bandColor(i) }),
          el('text', { x: r.gIn.re + 0.045, y: -r.gIn.im + 0.018, fill: bandColor(i) }, name.split(' (')[0].replace(' ', '')),
        );
      tr.classList.add('pick');
      tr.dataset.f = f;
      td(tr, fmtZ(r.z).replace(' Ω', ''));
      td(tr, fmtSwr(r.s).replace(' : 1', ''));
      const b = document.createElement('span'),
        v =
          r.s <= 3 && r.reach < 35
            ? ['poor', 'coax loss'] // a low SWR at the radio only because the coax soaks up the power both ways
            : r.s <= 1.5
              ? ['matched', 'none']
              : !tunerBand(f)
                ? [r.s <= 3 ? 'compromise' : 'poor', 'no tuner']
                : r.s <= 3
                  ? ['matched', 'built-in']
                  : r.s <= 10
                    ? ['compromise', 'external']
                    : ['poor', 'too far'];
      b.className = 'badge ' + v[0];
      b.textContent = v[1];
      td(tr, '').append(b);
      td(tr, r.reach.toFixed(0));
      return tr;
    }),
  );
  $('ghosts').replaceChildren(...ghosts);
}
$('bandRows').addEventListener('click', e => {
  if (e.target.dataset.b) {
    // a tick in the table adds the band without switching to it
    const f = +e.target.dataset.b;
    if (bandSel.has(f)) return pickBand(f, true);
    bandSel.add(f);
    return render();
  }
  const tr = e.target.closest('tr.pick');
  if (tr) pickBand(+tr.dataset.f, false);
});

// ---- tabs --------------------------------------------------------------
