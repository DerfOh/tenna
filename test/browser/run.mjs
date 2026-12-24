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
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(existsSync);
if (!CHROME) { console.error('No Chrome found. Set CHROME to its path.'); process.exit(2); }

// This runs inside the page, after the page's own script.
function probe() {
  const out = { snap: [], fail: [] };
  const badText = () => /NaN|undefined|Infinity/.test(document.body.innerText + $('patPlots').innerHTML);
  const txt = id => $(id).textContent.replace(/\s+/g, ' ').trim();
  const pick = i => { $('presets').value = i; $('presets').dispatchEvent(new Event('change')); };
  const guard = (what, fn) => { try { fn(); } catch (e) { out.fail.push(`${what}: threw ${e.message}`); } };

  // 1. snapshot
  const BANDS = [1.9, 7.15, 14.2, 28.4, 50.1, 146, 446, 1296];
  LOAD_LIST.forEach((p, i) => {
    for (const f of BANDS) guard(`${p.n} @ ${f}`, () => {
      S.f = f; bandSel.clear(); for (const b of [f, 14.2, 146]) bandSel.add(b);
      pick(i);
      if (S.f !== f) { S.f = f; applyPreset(); }           // a type that moves the band when picked: put it back
      setMid('pat'); render();
      out.snap.push([`## ${p.n} @ ${f} MHz`,
        `Z ${S.R.toPrecision(6)} ${S.X.toPrecision(6)} ok=${modelOk} len=${S.antLen.toPrecision(6)}`,
        `swr ${txt('tabSwr')} | fix ${txt('tabFix')} | pat ${txt('tabPat')}`,
        `gain ${txt('patGain')}`, `say ${txt('patMidSay')}`, `bands ${txt('patBands')}`,
        `caps ${txt('patElCap')} | ${txt('patAzCap')}`,
        `ant ${txt('antOut')} | ${txt('antMeans')}`, `q ${txt('qOut')}`, `sweep ${txt('swSay')}`,
        `nums ${['oZ', 'oEq', 'oSwr', 'oSwrL', 'oG', 'oRl', 'oLoss', 'oReach'].map(txt).join(' | ')}`,
        `tuner ${txt('tV')} | ${txt('tS')}`].join('\n'));
      if (badText()) out.fail.push(`${p.n} @ ${f}: bad text on the page`);
    });
  });

  // 2. lessons
  for (const L of Object.keys(LESSON_NAMES)) guard(`lesson ${L}`, () => {
    S.f = 14.2;
    $('modeDipole').click(); $('lessonMenu').querySelector(`[data-l="${L}"]`).click();
    if (mode !== L) out.fail.push(`lesson ${L}: did not start`);
    for (let i = 0; i < GUIDES[L].length; i++) {
      out.snap.push(`## lesson ${L} step ${i + 1}: ${txt('gTitle')}\nlive ${txt('gLive')}`);
      for (let k = 0; k < guideActs.length; k++) {
        const label = guideActs[k][0];
        guideActs[k][1](); shownStep = ''; render();
        out.snap.push(`act ${label} -> ${txt('gLive')}`);
        if (badText()) out.fail.push(`lesson ${L} step ${i + 1} "${label}": bad text`);
      }
      const play = $('gPlay');                             // the Play button presses the step's buttons in turn
      if (!!play !== (guideActs.length > 1 && !GUIDES[L][i].noPlay)) out.fail.push(`lesson ${L} step ${i + 1}: Play button ${play ? 'shown' : 'missing'}`);
      if (play) {
        play.click();
        const lit = () => [...$('gActs').children].findIndex(b => b.getAttribute('aria-pressed') === 'true');
        if ($('gPlay').textContent !== '■ Stop' || lit() !== 1) out.fail.push(`lesson ${L} step ${i + 1}: Play did not start on the first button`);
        playNext();
        if (lit() !== 2) out.fail.push(`lesson ${L} step ${i + 1}: Play did not move to the second button`);
        if (badText()) out.fail.push(`lesson ${L} step ${i + 1}: bad text while playing`);
        $('gPlay').click();
        if ($('gPlay').textContent !== '▶ Play' || lit() !== -1 || playTimer) out.fail.push(`lesson ${L} step ${i + 1}: Play did not stop`);
        $('gPlay').click();                                // leave it running, to check that moving on stops it
      }
      $('gNext').click();
      if (playTimer) out.fail.push(`lesson ${L} step ${i + 1}: Play kept running after Next`);
    }
    if (mode !== 'all') out.fail.push(`lesson ${L}: did not finish in expert mode`);
  });

  // 3. share link
  guard('share', () => {
    pick(LOAD_LIST.findIndex(p => p.m && p.m.t === 'endfed' && p.m.ratio === 49));
    S.f = 7.15; bandSel.clear(); for (const b of [7.15, 14.2, 28.4]) bandSel.add(b);
    S.antLen = 20.33; S.h = 9.5; S.hFeed = 3.2; S.patEl = 22; S.len = 17.7; S.wire = 'ins';
    $('cables').value = 'rg8x'; $('cables').dispatchEvent(new Event('change'));
    setMid('pat'); render();
    const want = JSON.stringify(shareState()), hash = '#' + shareLink().split('#')[1];
    pick(0); S.f = 146; S.h = 3; S.hFeed = null; bandSel.clear(); bandSel.add(146); setMid('chart'); render();
    if (!loadShared(hash)) out.fail.push('share: a good link was refused');
    setMid(midView); render();
    if (JSON.stringify(shareState()) !== want) out.fail.push('share: the design changed on the round trip');
    const before = JSON.stringify(shareState());
    for (const bad of ['#d=garbage!!', '#d=' + b64u('[1,2]'), '#d=' + b64u('{"v":0}')]) {
      if (loadShared(bad)) out.fail.push(`share: accepted ${bad}`);
    }
    if (JSON.stringify(shareState()) !== before) out.fail.push('share: a refused link still changed the design');
    loadShared('#d=' + b64u('{"v":1,"f":"x","antLen":1e99,"h":-5,"cable":"__proto__","wire":"zz","a":"nope","b":[1,"x"],"yagiN":2.6}'));
    render();
    if (S.antLen !== 3000 || S.h !== 0.3 || S.cable !== 'rg8x' || S.wire !== 'ins' || S.preset !== '' || S.yagiN !== 3) out.fail.push('share: out-of-range values were not clamped or ignored');
    if (badText()) out.fail.push('share: bad text after a hostile link');
    $('shareBtn').click();
    if ($('eqPop').hidden || !$('eqPop').querySelector('.shareRow button')) out.fail.push('share: popup or copy button missing');
  });

  // 4. info popups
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
  pre.id = 'probeOut'; pre.hidden = true; pre.textContent = JSON.stringify(out);
  document.body.append(pre);
}

const html = readFileSync(join(here, '../../index.html'), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'tenna-'));
const page = join(dir, 'page.html');
writeFileSync(page, html.replace('</body>', `<script>(${probe})();</script></body>`));
let dom;
try {
  dom = execFileSync(CHROME, ['--headless', '--disable-gpu', '--virtual-time-budget=120000', '--dump-dom', pathToFileURL(page).href],
    { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
} finally { rmSync(dir, { recursive: true, force: true }); }
const m = dom.match(/<pre id="probeOut"[^>]*>([\s\S]*?)<\/pre>/);
if (!m) { console.error('The page script did not finish: no results came back.'); process.exit(1); }
const unescape = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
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
    const a = old.split('\n'), b = snap.split('\n');
    let shown = 0;
    for (let i = 0; i < Math.max(a.length, b.length) && shown < 12; i++) if (a[i] !== b[i]) {
      console.error(`DIFF line ${i + 1}\n  was: ${(a[i] || '').slice(0, 220)}\n  now: ${(b[i] || '').slice(0, 220)}`); shown++;
    }
    console.error('The page no longer matches the snapshot. If the change is intended, run with --update.');
  } else console.log(`snapshot matches: ${res.snap.length} entries`);
}
console.log(failed ? `${failed} problem(s)` : 'browser checks passed');
process.exit(failed ? 1 : 0);
