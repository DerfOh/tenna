// Custom bent wire: the editor.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- custom wire editor ---------------------------------------------------------------------------------
// Ready-made shapes, sized for the band in use. Lengths in metres.
function cwTemplate(name) {
  const l0 = C_M_MHZ / S.f,
    half = (0.485 * l0) / WIRES[S.wire].k,
    h = S.f > 30 ? l0 : clamp(l0 / 4, 6, 15),
    c = Math.cos(30 * RAD),
    s = Math.sin(30 * RAD),
    ft = FT_PER_M;
  const plain = { np: 1, ns: 1, lk: 0, cp: 0, rp: 0, lm: 0, rl: 0, gnd: S.cw.gnd };
  const T = {
    dipole: () => ({
      ...plain,
      feed: 1,
      pts: [
        [-half / 2, 0, h],
        [0, 0, h],
        [half / 2, 0, h],
      ],
    }),
    invv: () => {
      const top = Math.max(h, (half / 2) * s + 2);
      return {
        ...plain,
        feed: 1,
        pts: [
          [(-half / 2) * c, 0, top - (half / 2) * s],
          [0, 0, top],
          [(half / 2) * c, 0, top - (half / 2) * s],
        ],
      };
    },
    sloper: () => {
      const mid = Math.max(h, (half / 2) * s + 2);
      return {
        ...plain,
        feed: 1,
        pts: [
          [(-half / 2) * c, 0, mid - (half / 2) * s],
          [0, 0, mid],
          [(half / 2) * c, 0, mid + (half / 2) * s],
        ],
      };
    },
    efhw: () => {
      const rise = Math.min(half * 0.5, Math.max(3, h - 2.5)),
        run = Math.sqrt(half * half - rise * rise); // feed low, far end up a tree
      return {
        ...plain,
        np: 2,
        ns: 14,
        feed: 1,
        pts: [
          [-0.05 * l0, 0, 2.5],
          [0, 0, 2.5],
          [run, 0, 2.5 + rise],
        ],
      };
    },
    // QEX Nov/Dec 2026, W6MSD: a 100 ft level L and a 131 ft wire (up, across to a tree at 50 ft, down as an inverted V) either
    // side of a floating 2 : 13 transformer with 14 uH of leakage. The article gives lengths and heights, not a survey, so this layout is a reading of its drawings.
    twowire: () => ({
      ...plain,
      np: 2,
      ns: 13,
      lk: 14,
      feed: 2,
      pts: [
        [60, -40, 22],
        [0, -40, 22],
        [0, 0, 18],
        [0, 0, 32],
        [57, 0, 50],
        [106.4, 0, 21.5],
      ].map(q => q.map(n => n / ft)),
    }),
  };
  if (!T[name]) return;
  if (name === 'twowire') {
    S.f = 3.75;
    bandSel.clear();
    for (const b of [3.75, 7.15, 14.2]) bandSel.add(b);
  }
  S.cw = cwClean(T[name]()) || S.cw;
  cwRows = -1;
  S.patEl = null;
}
const cwSet = fn => {
  const before = JSON.stringify(S.cw);
  fn(S.cw);
  const ok = cwClean(S.cw);
  S.cw = ok || JSON.parse(before);
  render();
}; // an edit that breaks the wire is undone
$('cwTpl').addEventListener('change', e => {
  cwTemplate(e.target.value);
  render();
});
$('cwTab').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.feed)
    return cwSet(c => {
      c.feed = +t.dataset.feed;
    });
  if (t.dataset.k == null || t.value === '' || !isFinite(+t.value)) return;
  cwSet(c => {
    c.pts[+t.dataset.i][+t.dataset.k] = +t.value / FT_PER_M;
  });
});
$('cwTab').addEventListener('focusout', () => render());
$('cwTab').addEventListener('click', e => {
  const d = e.target.dataset.del;
  if (d != null && S.cw.pts.length > 3)
    cwSet(c => {
      c.pts.splice(+d, 1);
      c.feed = clamp(c.feed > +d ? c.feed - 1 : c.feed, 1, c.pts.length - 2);
      cwRows = -1;
    });
});
$('cwAdd').addEventListener('click', () => {
  if (S.cw.pts.length < 12)
    cwSet(c => {
      // carry on 10 ft past the last point, in the same direction
      const a = c.pts[c.pts.length - 2],
        b = c.pts[c.pts.length - 1],
        l = cwDist(a, b);
      c.pts.push(b.map((n, k) => n + ((b[k] - a[k]) / l) * 3.048));
      cwRows = -1;
    });
});
$('cwFlip').addEventListener('click', () =>
  cwSet(c => {
    c.pts.reverse();
    c.feed = c.pts.length - 1 - c.feed;
  }),
);
// Trim one side: move the far end of its last straight section in or out along that section.
const cwTrim = (side, want) =>
  cwSet(c => {
    const end = side ? c.pts.length - 1 : 0,
      nb = side ? end - 1 : 1,
      seg = cwDist(c.pts[nb], c.pts[end]),
      l = Math.max(0.3, want - (cwSides()[side] - seg));
    c.pts[end] = c.pts[end].map((n, k) => c.pts[nb][k] + ((n - c.pts[nb][k]) * l) / seg);
  });
for (const [id, side] of [
  ['cwA', 0],
  ['cwB', 1],
]) {
  $(id).addEventListener('input', e => {
    if (e.target.value !== '' && +e.target.value > 0) cwTrim(side, +e.target.value / FT_PER_M);
  });
  $(id).addEventListener('blur', render);
}
for (const [id, k] of [
  ['cwNp', 'np'],
  ['cwNs', 'ns'],
  ['cwLk', 'lk'],
  ['cwCp', 'cp'],
  ['cwRp', 'rp'],
  ['cwLm', 'lm'],
  ['cwRl', 'rl'],
]) {
  $(id).addEventListener('input', e => {
    if (e.target.value !== '' && isFinite(+e.target.value))
      cwSet(c => {
        c[k] = +e.target.value;
      });
  });
  $(id).addEventListener('blur', render);
}
$('cwGnd').append(
  ...Object.entries(GROUNDS).map(([k, g]) => {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = g.n;
    return o;
  }),
);
$('cwGnd').addEventListener('change', e =>
  cwSet(c => {
    c.gnd = e.target.value;
  }),
);

// The three result sections on the right are tabs too.
let resTab = 'meters';
function showRes(id) {
  resTab = id;
  for (const b of $('resTabs').children) {
    b.setAttribute('aria-selected', b.dataset.r === id);
    $(b.dataset.r).hidden = b.dataset.r !== id;
  }
}
$('resTabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) showRes(b.dataset.r);
});
showRes(resTab);
// In "Expert" the three control groups are tabs; each tab shows its main value so nothing important is hidden.
let ctlTab = 'band';
$('ctlTabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) {
    ctlTab = b.dataset.g;
    shownStep = '';
    render();
  }
});
let mode = 'all',
  step = 0,
  shownStep = '';
function setMode(m, s = 0) {
  const steps = GUIDES[m],
    fwd = m !== mode || s > step;
  mode = m;
  step = steps ? clamp(s, 0, steps.length - 1) : 0;
  shownStep = '';
  stopPlay();
  if (steps && fwd && steps[step].enter) {
    stop();
    steps[step].enter();
  }
  try {
    localStorage.setItem('tennaMode', m === 'guide' ? m : 'all');
  } catch (e) {}
  render();
}
let guideActs = [];
// Play: press the step's buttons one after another, so the page shows what each value changes.
const PLAY_MS = 1800;
let playTimer = 0,
  playIdx = -1;
function playNext() {
  if (!guideActs.length) return stopPlay();
  playIdx = (playIdx + 1) % guideActs.length;
  guideActs[playIdx][1]();
  shownStep = '';
  render();
}
function stopPlay() {
  if (!playTimer) return;
  clearInterval(playTimer);
  playTimer = 0;
  playIdx = -1;
  shownStep = '';
}
function renderGuide(gL, gIn, lam) {
  const steps = GUIDES[mode],
    on = !!steps,
    st = on && steps[step];
  $('modeSw').setAttribute('aria-checked', mode === 'all');
  $('modeAll').classList.toggle('on', mode === 'all');
  $('modeGuide').classList.toggle('on', mode === 'guide');
  $('modeDipole').setAttribute('aria-pressed', mode in LESSON_NAMES);
  for (const b of $('lessonMenu').querySelectorAll('button')) b.setAttribute('aria-current', b.dataset.l === mode);
  $('lessonEnd').hidden = !(mode in LESSON_NAMES);
  $('guide').hidden = !on;
  document.body.classList.toggle('lesson', mode === 'dipole');
  document.body.classList.toggle('guided', on);
  if (on) $('gLive').textContent = st.live(gL, gIn, lam);
  $('gLive').hidden = !on || !$('gLive').textContent;
  const key = mode + step;
  if (key === shownStep) return; // the rest only changes when the step does
  shownStep = key;
  let any = false;
  for (const g of document.querySelectorAll('.grp')) {
    g.hidden = on ? !st.grp.includes(g.dataset.g) : g.dataset.g !== ctlTab;
    any = any || !g.hidden;
  }
  $('ctlTabs').hidden = on;
  for (const b of $('ctlTabs').children) b.setAttribute('aria-selected', b.dataset.g === ctlTab);
  $('ctlPanel').hidden = !any;
  for (const id of ['chartPanel', 'meters', 'results']) $(id).classList.toggle('spot', on && st.spot === id);
  if (!on) return;
  if (st.spot === 'meters' || st.spot === 'results') showRes(st.spot); // bring the tab this step talks about to the front
  if (st.pat || st.sw) {
    const want = st.pat ? 'pat' : 'sw';
    if (midView !== want) setMid(want);
  } // a step about the radiation pattern or the SWR graph
  else if (midView !== 'chart' && (LESSON_NAMES[mode] || !st.spot || st.spot === 'chartPanel')) setMid('chart'); // the other steps talk about the Smith chart                           // the steps talk about the Smith chart, so make sure it is showing
  $('gNo').textContent = `${LESSON_NAMES[mode] ? LESSON_NAMES[mode] + ' · step' : 'Step'} ${step + 1} of ${steps.length}`;
  $('gTitle').textContent = st.t;
  $('gText').textContent = st.x;
  guideActs = st.acts ? st.acts() : [];
  $('gActs').hidden = !guideActs.length;
  $('gActs').replaceChildren(...guideActs.map(([label], i) => chip(label, 'i', i)));
  if (guideActs.length > 1 && !st.noPlay) {
    const b = chip(playTimer ? '■ Stop' : '▶ Play', 'play', 1);
    b.id = 'gPlay';
    b.title = 'Press each of these buttons in turn, to compare what they do';
    $('gActs').prepend(b);
    if (playTimer) $('gActs').children[playIdx + 1].setAttribute('aria-pressed', 'true'); // lit only while playing
  }
  $('gBack').style.visibility = step ? '' : 'hidden';
  $('gNext').textContent = step === steps.length - 1 ? 'Done: switch to expert' : 'Next →';
  if (!playTimer) $('colCtl').scrollTop = 0;
}
$('gActs').addEventListener('click', e => {
  if (e.target.dataset.play) {
    if (playTimer) {
      stopPlay();
      render();
    } else {
      playTimer = setInterval(playNext, PLAY_MS);
      playNext();
    }
    return;
  }
  const a = guideActs[e.target.dataset.i];
  if (a) {
    stopPlay();
    a[1]();
    shownStep = '';
    render();
  }
});
$('modeAll').addEventListener('click', () => setMode('all'));
$('modeGuide').addEventListener('click', () => setMode('guide'));
$('modeDipole').addEventListener('click', e => {
  e.stopPropagation();
  const m = $('lessonMenu');
  m.hidden = !m.hidden;
  m.style.right =
    Math.max(14, document.documentElement.clientWidth - m.offsetWidth - Math.max(14, e.currentTarget.getBoundingClientRect().left)) + 'px'; // open under the button, kept on screen
  $('modeDipole').setAttribute('aria-expanded', !m.hidden);
});
$('lessonMenu').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  $('lessonMenu').hidden = true;
  setMode(b.dataset.l || 'all');
});
document.addEventListener('click', e => {
  if (!e.target.closest('#lessonMenu')) $('lessonMenu').hidden = true;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $('lessonMenu').hidden = true;
});
$('modeSw').addEventListener('click', () => setMode(mode === 'all' ? 'guide' : 'all'));
$('gBack').addEventListener('click', () => setMode(mode, step - 1));
$('gNext').addEventListener('click', () => (step === GUIDES[mode].length - 1 ? setMode('all') : setMode(mode, step + 1)));
try {
  if (localStorage.getItem('tennaMode') === 'guide') mode = 'guide';
} catch (e) {}

const phone = matchMedia('(max-width: 699px)');
const placeSide = () => (phone.matches ? $('colRes') : $('chartRow')).append($('side'));
phone.addEventListener('change', placeSide);
placeSide();
