// Share link.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- share link: the whole setup packed into the page address ------------------------------------------------
// Format: #d=<base64url of JSON>. v is the format version; a is the antenna type by name (so adding types later does
// not shift old links), b the ticked bands, m the middle view. Everything read back is checked before it is used.
const SHARE_V = 1;
const SHARE_LIM = {
  f: [0.1, 3000],
  vf: [0.1, 1],
  z0: [1, 1000],
  R: [0, 1e6],
  X: [-1e6, 1e6],
  len: [0, MAX_LEN],
  loss: [0, 100],
  antLen: [0.02, 3000],
  h: [H_MIN, H_MAX],
  q: [5, 2000],
  span: [0.02, 0.4],
  patEl: [1, 89],
  rg: [0, 60],
  f0: [0.1, 3000],
  coilLen: [0, 3000],
  vAngle: [60, 180],
  yagiN: [2, 12],
  yagiD: [0.08, 0.4],
  slotEdge: [0, 100],
  slotFeed: [3, 50],
  slotW: [0.02, 6],
  jStub: [0.01, 20],
  jZ0: [50, 800],
  jVf: [0.5, 1],
  jTap: [0.001, 20],
  dbPos: [20, 80],
  dbCoil: [0, 2],
  hFeed: [H_MIN, H_MAX],
};
const SHARE_NULL = ['patEl', 'swMatch', 'hFeed', 'cable', 'slotFeed'];
const b64u = t =>
  btoa(unescape(encodeURIComponent(t)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64u = t => decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));
function shareState() {
  const o = { v: SHARE_V, a: cur() ? cur().n : '', b: [...bandSel], m: midView };
  for (const k in S) if (k !== 'preset') o[k] = typeof S[k] === 'number' ? +S[k].toPrecision(7) : S[k];
  if (cur() && cur().fixed) o.cw = { ...S.cw, pts: S.cw.pts.map(q => q.map(n => +n.toFixed(3))) };
  else delete o.cw; // the drawn wire travels only when it is in use
  return o;
}
const shareLink = () => location.href.split('#')[0] + '#d=' + b64u(JSON.stringify(shareState()));
// "Report an issue": a new GitHub issue with a short form and the link to the setup on screen already in it.
// A drawn wire can make the link too long for GitHub's address limit; then the form asks for it to be pasted.
function issueLink() {
  const link = shareLink(),
    p = cur();
  const body = [
    '**What looks wrong**',
    '(for example: "6 m shows SWR 1.5 with no tuner, which cannot be right")',
    '',
    '**What you expected instead**',
    '',
    '',
    '**How you know** (optional: a measurement, a book or article, your own antenna)',
    '',
    '',
    '**Your setup**',
    link.length < 5000 ? link : '(press Share on the page and paste the link here)',
    '',
    `Antenna: ${p ? p.n : 'a fixed R and X'}. Band: ${S.f} MHz.`,
    `Browser: ${navigator.userAgent}`,
  ].join('\n');
  return 'https://github.com/DerfOh/tenna/issues/new?body=' + encodeURIComponent(body);
}
// Set as the link is reached, by pointer or keyboard, so opening it in a new tab or copying it gets the same thing.
for (const ev of ['pointerdown', 'focus', 'click']) $('reportLink').addEventListener(ev, e => (e.currentTarget.href = issueLink()));
// Returns true when a design was loaded. Anything missing or out of range keeps its present value.
function loadShared(hash) {
  let o;
  try {
    o = JSON.parse(unb64u(hash.replace(/^#d=/, '')));
  } catch (e) {
    return false;
  }
  if (!o || typeof o !== 'object' || !(o.v >= 1)) return false;
  for (const k in S) {
    if (k === 'preset' || !(k in o)) continue;
    const v = o[k],
      lim = SHARE_LIM[k];
    if (k === 'cw') {
      const c = cwClean(v);
      if (c) S.cw = c;
      continue;
    }
    if (v === null) {
      if (SHARE_NULL.includes(k)) S[k] = null;
    } else if (k === 'cable') {
      if (Object.hasOwn(CABLES, v)) S.cable = v;
    } else if (k === 'wire') {
      if (Object.hasOwn(WIRES, v)) S.wire = v;
    } else if (k === 'loopFlat' || k === 'swMatch' || k === 'slotLevel') {
      if (typeof v === 'boolean') S[k] = v;
    } else if (typeof v === 'number' && isFinite(v) && lim)
      S[k] = k === 'yagiN' ? Math.round(clamp(v, lim[0], lim[1])) : clamp(v, lim[0], lim[1]);
  }
  if (typeof o.a === 'string') {
    const i = LOAD_LIST.findIndex(p => p.n === o.a);
    S.preset = i < 0 ? '' : String(i);
  }
  if (Array.isArray(o.b)) {
    const ok = o.b.filter(f => ALL_BANDS.some(b => b[1] === f));
    bandSel.clear();
    for (const f of ok) bandSel.add(f);
    if (!bandSel.size) bandSel.add(S.f);
  }
  if (o.m === 'pat' || o.m === 'chart' || o.m === 'sw') midView = o.m;
  return true;
}
let showPop;
$('shareBtn').addEventListener('click', e => {
  e.stopPropagation();
  const link = shareLink(),
    body = document.createElement('div'),
    say = document.createElement('p'),
    box = document.createElement('input');
  say.textContent = 'Copy this link. Anyone who opens it sees this same band, antenna, heights and coax.';
  box.type = 'text';
  box.readOnly = true;
  box.value = link;
  box.className = 'shareUrl';
  box.setAttribute('aria-label', 'Link to this design');
  box.addEventListener('focus', () => box.select());
  const row = document.createElement('div'),
    btn = document.createElement('button');
  row.className = 'shareRow';
  btn.textContent = 'Copy';
  btn.className = 'primary';
  row.append(box, btn);
  body.append(say, row);
  showPop($('shareBtn'), 'Share this design', body, true);
  const done = () => {
    btn.textContent = 'Copied ✓';
    say.textContent = 'Link copied. Anyone who opens it sees this same band, antenna, heights and coax.';
  };
  const old = () => {
    box.focus();
    box.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {}
    if (ok) done();
    else say.textContent = 'Copying is blocked here. The link is selected: press Ctrl+C or ⌘C to copy it.';
  };
  const copy = () => {
    try {
      navigator.clipboard.writeText(link).then(done, old);
    } catch (err) {
      old();
    }
  };
  btn.addEventListener('click', copy);
  copy();
});
function openShared() {
  if (!/^#d=/.test(location.hash) || !loadShared(location.hash)) return false;
  mode = 'all';
  step = 0;
  shownStep = '';
  try {
    history.replaceState(null, '', location.href.split('#')[0]);
  } catch (e) {} // so a reload does not undo later changes
  return true;
}
addEventListener('hashchange', () => {
  if (openShared()) {
    stop();
    setMid(midView);
    render();
  }
});
