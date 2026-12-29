// Browser checks for the whole page, run in headless Chrome.
//   node test/browser/run.mjs            compare against test/browser/snapshot.txt and run the checks
//   node test/browser/run.mjs --update   rewrite the snapshot (after a change that is meant to alter results)
// Set CHROME to the browser binary if it is not in the usual place.
//
// 1. Snapshot: every antenna type on eight bands. The results the page shows (impedance, SWR, strongest angle,
//    gain, the sentences) are written to a text file, so a refactor can prove it changed nothing.
// 2. Lessons: every step of every lesson, pressing every button on the way.
// 3. Share link: a design survives the round trip, and broken links are refused.
// Any "NaN", "undefined" or "Infinity" on the page, or any thrown error, fails the run.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const SNAP = join(here, 'snapshot.txt');
const CHROME =
  process.env.CHROME ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find(existsSync);
if (!CHROME) {
  console.error('No Chrome found. Set CHROME to its path.');
  process.exit(2);
}

// This runs inside the page, after the page's own script.
function probe() {
  const out = { snap: [], fail: [] };
  const badText = () => /NaN|undefined|Infinity/.test(document.body.innerText + $('patPlots').innerHTML);
  const txt = id => $(id).textContent.replace(/\s+/g, ' ').trim();
  const pick = i => {
    $('presets').value = i;
    $('presets').dispatchEvent(new Event('change'));
  };
  const guard = (what, fn) => {
    try {
      fn();
    } catch (e) {
      out.fail.push(`${what}: threw ${e.message}`);
    }
  };

  // 1. snapshot
  const BANDS = [1.9, 7.15, 14.2, 28.4, 50.1, 146, 446, 1296];
  LOAD_LIST.forEach((p, i) => {
    for (const f of BANDS)
      guard(`${p.n} @ ${f}`, () => {
        S.f = f;
        bandSel.clear();
        for (const b of [f, 14.2, 146]) bandSel.add(b);
        pick(i);
        if (S.f !== f) {
          S.f = f;
          applyPreset();
        } // a type that moves the band when picked: put it back
        setMid('pat');
        render();
        if (p.fixed) wireFlush(); // a drawn wire is solved in the background: finish it before reading the page
        out.snap.push(
          [
            `## ${p.n} @ ${f} MHz`,
            `Z ${S.R.toPrecision(6)} ${S.X.toPrecision(6)} ok=${modelOk} len=${S.antLen.toPrecision(6)}`,
            `swr ${txt('tabSwr')} | fix ${txt('tabFix')} | pat ${txt('tabPat')}`,
            `gain ${txt('patGain')}`,
            `say ${txt('patMidSay')}`,
            `bands ${txt('patBands')}`,
            `caps ${txt('patElCap')} | ${txt('patAzCap')}`,
            `ant ${txt('antOut')} | ${txt('antMeans')}`,
            `q ${txt('qOut')}`,
            `sweep ${txt('swSay')}`,
            `nums ${['oZ', 'oEq', 'oSwr', 'oSwrL', 'oG', 'oRl', 'oLoss', 'oReach'].map(txt).join(' | ')}`,
            `tuner ${txt('tV')} | ${txt('tS')}`,
          ].join('\n'),
        );
        if (badText()) out.fail.push(`${p.n} @ ${f}: bad text on the page`);
      });
  });

  // 2. lessons
  for (const L of Object.keys(GUIDES)) {
    // the words live in js/lesson-text.js, matched by title
    for (const st of GUIDES[L]) if (!st.x) out.fail.push(`lesson ${L}: no text in lesson-text.js for step "${st.t}"`);
    for (const t of Object.keys(LESSON_TEXT[L] || {}))
      if (!GUIDES[L].some(st => st.t === t)) out.fail.push(`lesson ${L}: lesson-text.js has text for "${t}", which is not a step`);
  }
  for (const L of Object.keys(LESSON_NAMES))
    guard(`lesson ${L}`, () => {
      S.f = 14.2;
      $('modeDipole').click();
      $('lessonMenu').querySelector(`[data-l="${L}"]`).click();
      if (mode !== L) out.fail.push(`lesson ${L}: did not start`);
      for (let i = 0; i < GUIDES[L].length; i++) {
        if (antMode() && cur().fixed) wireFlush();
        out.snap.push(`## lesson ${L} step ${i + 1}: ${txt('gTitle')}\nlive ${txt('gLive')}`);
        for (let k = 0; k < guideActs.length; k++) {
          const label = guideActs[k][0];
          guideActs[k][1]();
          shownStep = '';
          render();
          if (antMode() && cur().fixed) wireFlush(); // finish the background solving, so the line read below is the settled one
          out.snap.push(`act ${label} -> ${txt('gLive')}`);
          if (badText()) out.fail.push(`lesson ${L} step ${i + 1} "${label}": bad text`);
        }
        const play = $('gPlay'); // the Play button presses the step's buttons in turn
        if (!!play !== (guideActs.length > 1 && !GUIDES[L][i].noPlay))
          out.fail.push(`lesson ${L} step ${i + 1}: Play button ${play ? 'shown' : 'missing'}`);
        if (play) {
          play.click();
          const lit = () => [...$('gActs').children].findIndex(b => b.getAttribute('aria-pressed') === 'true');
          if ($('gPlay').textContent !== '■ Stop' || lit() !== 1)
            out.fail.push(`lesson ${L} step ${i + 1}: Play did not start on the first button`);
          playNext();
          if (lit() !== 2) out.fail.push(`lesson ${L} step ${i + 1}: Play did not move to the second button`);
          if (badText()) out.fail.push(`lesson ${L} step ${i + 1}: bad text while playing`);
          $('gPlay').click();
          if ($('gPlay').textContent !== '▶ Play' || lit() !== -1 || playTimer)
            out.fail.push(`lesson ${L} step ${i + 1}: Play did not stop`);
          $('gPlay').click(); // leave it running, to check that moving on stops it
        }
        $('gNext').click();
        if (playTimer) out.fail.push(`lesson ${L} step ${i + 1}: Play kept running after Next`);
      }
      if (mode !== 'all') out.fail.push(`lesson ${L}: did not finish in expert mode`);
    });

  // 3. share link
  guard('share', () => {
    pick(LOAD_LIST.findIndex(p => p.m && p.m.t === 'endfed' && p.m.ratio === 49));
    S.f = 7.15;
    bandSel.clear();
    for (const b of [7.15, 14.2, 28.4]) bandSel.add(b);
    S.antLen = 20.33;
    S.h = 9.5;
    S.hFeed = 3.2;
    S.patEl = 22;
    S.len = 17.7;
    S.wire = 'ins';
    $('cables').value = 'rg8x';
    $('cables').dispatchEvent(new Event('change'));
    setMid('pat');
    render();
    const want = JSON.stringify(shareState()),
      hash = '#' + shareLink().split('#')[1];
    pick(0);
    S.f = 146;
    S.h = 3;
    S.hFeed = null;
    bandSel.clear();
    bandSel.add(146);
    setMid('chart');
    render();
    {
      const a = $('reportLink');
      a.dispatchEvent(new Event('focus'));
      const b = decodeURIComponent(a.href.split('?body=')[1] || '');
      if (!a.href.startsWith('https://github.com/DerfOh/tenna/issues/new?body='))
        out.fail.push('issue link: wrong address ' + a.href.slice(0, 80));
      if (!b.includes(shareLink())) out.fail.push('issue link: the share link for this setup is not in it');
      if (!b.includes('What looks wrong') || !b.includes('What you expected')) out.fail.push('issue link: the form is missing');
      if (a.href.length > 8000) out.fail.push('issue link: too long for GitHub, ' + a.href.length);
    }
    if (!loadShared(hash)) out.fail.push('share: a good link was refused');
    setMid(midView);
    render();
    if (JSON.stringify(shareState()) !== want) out.fail.push('share: the design changed on the round trip');
    const before = JSON.stringify(shareState());
    for (const bad of ['#d=garbage!!', '#d=' + b64u('[1,2]'), '#d=' + b64u('{"v":0}')]) {
      if (loadShared(bad)) out.fail.push(`share: accepted ${bad}`);
    }
    if (JSON.stringify(shareState()) !== before) out.fail.push('share: a refused link still changed the design');
    loadShared('#d=' + b64u('{"v":1,"f":"x","antLen":1e99,"h":-5,"cable":"__proto__","wire":"zz","a":"nope","b":[1,"x"],"yagiN":2.6}'));
    render();
    if (S.antLen !== 3000 || S.h !== 0.3 || S.cable !== 'rg8x' || S.wire !== 'ins' || S.preset !== '' || S.yagiN !== 3)
      out.fail.push('share: out-of-range values were not clamped or ignored');
    if (badText()) out.fail.push('share: bad text after a hostile link');
    $('shareBtn').click();
    if ($('eqPop').hidden || !$('eqPop').querySelector('.shareRow button')) out.fail.push('share: popup or copy button missing');
  });

  // 3b. the custom wire: editor, background solving, share link
  guard('wires', () => {
    S.f = 14.2;
    pick(presetIndex('wires'));
    render();
    if (!cur().fixed || $('cwBox').hidden || !$('antNums').offsetParent === false) out.fail.push('wires: editor not shown');
    if ($('cwTab').tBodies[0].rows.length !== 3) out.fail.push('wires: a new wire should be a three-point dipole');
    const z0 = wireZ(S.f);
    if (!(z0.Rw > 40 && z0.Rw < 110)) out.fail.push(`wires: a level dipole should be near 70 ohms, got ${z0.Rw}`);
    $('cwTpl').value = 'twowire';
    $('cwTpl').dispatchEvent(new Event('change'));
    if (S.f !== 3.75 || S.cw.pts.length !== 6 || $('cwTab').tBodies[0].rows.length !== 6)
      out.fail.push('wires: the two-wire shape did not load');
    render();
    if (!wireQ.size) out.fail.push('wires: the SWR graph should be queued, not solved in one go');
    wireFlush();
    if (wireQ.size) out.fail.push('wires: queue not emptied');
    out.snap.push(
      [
        '## custom wire: two-wire end-fed on 80 m',
        `ant ${txt('antOut')}`,
        `gain ${txt('patGain')}`,
        `say ${txt('patMidSay')}`,
        `sweep ${txt('swSay')}`,
        `swr ${txt('tabSwr')}`,
      ].join('\n'),
    );
    const before = wireZ(S.f),
      sides = cwSides();
    $('cwFlip').click();
    const flipped = wireZ(S.f);
    if (Math.abs(flipped.R - before.R) > 1e-6 * before.R || S.cw.feed !== 3)
      out.fail.push('wires: listing the points the other way changed the antenna');
    $('cwFlip').click();
    $('cwA').value = 110;
    $('cwA').dispatchEvent(new Event('input'));
    if (Math.abs(cwSides()[0] * FT_PER_M - 110) > 0.01 || Math.abs(cwSides()[1] - sides[1]) > 1e-9)
      out.fail.push('wires: trimming one side went wrong');
    $('cwAdd').click();
    if (S.cw.pts.length !== 7) out.fail.push('wires: add a point');
    $('cwTab').querySelector('[data-del="6"]').click();
    if (S.cw.pts.length !== 6) out.fail.push('wires: remove a point');
    const inp = $('cw0_2');
    inp.value = -5;
    inp.dispatchEvent(new Event('input'));
    if (!(S.cw.pts[0][2] >= 0.15)) out.fail.push('wires: a point went below the ground');
    wireFlush();
    const want = JSON.stringify(shareState()),
      hash = '#' + shareLink().split('#')[1],
      zWant = wireZ(S.f).R;
    pick(0);
    S.cw = structuredClone(CW_START);
    render();
    if (!loadShared(hash)) out.fail.push('wires: share link refused');
    render();
    wireFlush();
    if (JSON.stringify(shareState()) !== want || Math.abs(wireZ(S.f).R - zWant) > 1e-3 * zWant)
      out.fail.push('wires: the wire changed on the share round trip');
    const keep = JSON.stringify(S.cw);
    loadShared(
      '#d=' +
        b64u(
          JSON.stringify({
            v: 1,
            cw: {
              pts: [
                [0, 0, 5],
                [1, 0, 5],
              ],
              feed: 9,
            },
          }),
        ),
    );
    loadShared(
      '#d=' +
        b64u(
          JSON.stringify({
            v: 1,
            cw: {
              pts: [
                [0, 0, 5],
                [1, 0, 'x'],
                [2, 0, 5],
              ],
            },
          }),
        ),
    );
    loadShared('#d=' + b64u(JSON.stringify({ v: 1, cw: 'nope' })));
    if (JSON.stringify(S.cw) !== keep) out.fail.push('wires: a broken wire in a link was accepted');
    if (badText()) out.fail.push('wires: bad text on the page');
  });

  // 4. info popups
  // 3c. the J-pole material calculator
  guard('jpole calculator', () => {
    S.f = 146;
    pick(presetIndex('jpole'));
    render();
    if ($('jCalc').hidden) out.fail.push('jpole: calculator not shown');
    const type = (id, v) => {
      $(id).value = v;
      $(id).dispatchEvent(new Event('input'));
    };
    if (!/About 20\d Ω/.test(txt('jcZ'))) out.fail.push(`jpole: 5/8 in pipe at 1.75 in should be about 200 ohms, got "${txt('jcZ')}"`);
    type('jcXo', -390);
    type('jcXs', 410);
    type('jcL', 36);
    type('jcF', 73.8);
    if (txt('jcZv') !== 'About 400 Ω' || txt('jcV') !== 'Velocity factor 0.90')
      out.fail.push(`jpole: VNA sums wrong: "${txt('jcZv')}", "${txt('jcV')}"`);
    $('jcZvUse').click();
    $('jcVUse').click();
    if (S.jZ0 !== 400 || S.jVf !== 0.9) out.fail.push('jpole: Use it did not set the material');
    $('wire').value = 'w14';
    $('wire').dispatchEvent(new Event('change'));
    $('jFit').click();
    const sw = parseFloat(txt('oSwr'));
    if (!(sw < 1.1) || Math.abs(S.antLen / 0.0254 - 53.8) > 1 || Math.abs(S.jTap / 0.0254 - 1.44) > 0.2)
      out.fail.push(
        `jpole: re-matching for ladder line gave ${(S.antLen / 0.0254).toFixed(1)} in, tap ${(S.jTap / 0.0254).toFixed(2)} in, SWR ${sw}`,
      );
    type('jcXs', -5);
    if (!$('jcZvUse').disabled) out.fail.push('jpole: two negative readings should not give an impedance');
    if (badText()) out.fail.push('jpole: bad text');
  });

  guard('popups', () => {
    for (const s of document.querySelectorAll('details.info > summary')) {
      s.click();
      if (s.parentElement.open || $('eqPop').hidden) out.fail.push(`popup: "${s.textContent}" did not open as a popup`);
    }
    $('eqPop').querySelector('.x').click();
    if (!$('eqPop').hidden) out.fail.push('popup: × did not close it');
    if (document.querySelectorAll('[data-eq]').length < 15) out.fail.push('popup: formula markers missing');
  });

  const pre = document.createElement('pre');
  pre.id = 'probeOut';
  pre.hidden = true;
  pre.textContent = JSON.stringify(out);
  document.body.append(pre);
}

const html = readFileSync(join(here, '../../index.html'), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'tenna-'));
const page = join(dir, 'page.html');
// The copy lives in a temporary folder, so point it back at the project for its stylesheet and scripts.
const base = `<head><base href="${pathToFileURL(join(here, '../../')).href}">`;
writeFileSync(page, html.replace('<head>', base).replace('</body>', `<script>(${probe})();</script></body>`));
let dom;
try {
  dom = execFileSync(CHROME, ['--headless', '--disable-gpu', '--virtual-time-budget=120000', '--dump-dom', pathToFileURL(page).href], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const m = dom.match(/<pre id="probeOut"[^>]*>([\s\S]*?)<\/pre>/);
if (!m) {
  console.error('The page script did not finish: no results came back.');
  process.exit(1);
}
const unescape = t =>
  t
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
const res = JSON.parse(unescape(m[1]));
const snap = res.snap.join('\n\n') + '\n';

let failed = res.fail.length;
for (const f of res.fail) console.error('FAIL ' + f);
if (process.argv.includes('--update') || !existsSync(SNAP)) {
  writeFileSync(SNAP, snap);
  console.log(`snapshot written: ${res.snap.length} entries`);
} else {
  const old = readFileSync(SNAP, 'utf8');
  if (old !== snap) {
    failed++;
    const a = old.split('\n'),
      b = snap.split('\n');
    let shown = 0;
    for (let i = 0; i < Math.max(a.length, b.length) && shown < 12; i++)
      if (a[i] !== b[i]) {
        console.error(`DIFF line ${i + 1}\n  was: ${(a[i] || '').slice(0, 220)}\n  now: ${(b[i] || '').slice(0, 220)}`);
        shown++;
      }
    console.error('The page no longer matches the snapshot. If the change is intended, run with --update.');
  } else console.log(`snapshot matches: ${res.snap.length} entries`);
}
console.log(failed ? `${failed} problem(s)` : 'browser checks passed');
process.exit(failed ? 1 : 0);
