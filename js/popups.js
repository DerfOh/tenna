// Popups that explain how each result is worked out.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- how each result is worked out: hover for a tooltip, click or tap for the same text in a box --------------
const EQ_SWR =
  'SWR = (1 + |Γ|) ÷ (1 − |Γ|)\nΓ = (Z − 50) ÷ (Z + 50), with Z the impedance at the radio end of the coax and 50 Ω what the radio expects.';
const EQ_MAGLOOP =
  'Capacitor: C = 1 ÷ ((2πf)² × L)\nLoop inductance: L = μ0 × r × (ln(8r ÷ a) − 2), r = loop radius, a = tube radius\nRadiation resistance: 197 × (circumference ÷ wavelength)⁴ Ω\nCopper loss: circumference ÷ (2πa) × √(π × f × μ0 ÷ σ), σ = 5.8 × 10⁷ S/m\nVolts across the capacitor (peak): √2 × I × 2πfL, with I = √(100 W ÷ (R radiation + R loss))\nPower radiated: R radiation ÷ (R radiation + R loss)';
const EQS = [
  [
    'oZ',
    'prev',
    'Z = Z0 × (1 + Γin) ÷ (1 − Γin)\nΓin = Γantenna × e^(−2αℓ) × e^(−j4πℓ ÷ λ)\nΓantenna = (Zantenna − Z0) ÷ (Zantenna + Z0)\nℓ = coax length, λ = wavelength inside the coax (299.79 ÷ MHz × velocity factor, in metres), α = coax loss, Z0 = coax impedance.',
  ],
  [
    'oEq',
    'prev',
    'The resistor plus one coil or capacitor that would read the same on this frequency.\nCoil when X is positive: L = X ÷ (2πf)\nCapacitor when X is negative: C = 1 ÷ (2πf × |X|)',
  ],
  ['oSwr', 'prev', EQ_SWR],
  [
    'oSwrL',
    'prev',
    'SWR = (1 + |Γ|) ÷ (1 − |Γ|)\nΓ = (Zantenna − Z0) ÷ (Zantenna + Z0), taken at the antenna against the coax impedance Z0. This is the SWR standing on the coax itself.',
  ],
  [
    'oG',
    'prev',
    'Γ = (Z − Z0) ÷ (Z + Z0) at the radio end, shown as size and angle.\n0 = nothing reflected, 1 = everything reflected. The angle is where the point sits around the chart.',
  ],
  ['oRl', 'prev', 'Return loss (dB) = −20 × log10(|Γ|)\nHow far down the reflected signal is. Bigger is better.'],
  [
    'oLoss',
    'prev',
    "Matched loss (dB) = (k1 × √MHz + k2 × MHz) × length ÷ 100 ft\nk1 and k2 come from the cable's catalogue loss figures.\nPercent lost = 1 − 10^(−dB ÷ 10)",
  ],
  [
    'oReach',
    'prev',
    'Share reaching the antenna = a × (1 − |Γ|²) ÷ (a² − |Γ|²)\na = 10^(matched loss in dB ÷ 10), Γ = the reflection at the antenna.\nThis includes the extra loss a high SWR causes in the coax. It assumes the radio end is matched (by the radio or a tuner).',
  ],
  ['m1v', 'prev', EQ_SWR],
  [
    'tV',
    'prev',
    'The tuner is taken as two loss-free parts, one in line and one across (an L network), chosen so the radio sees exactly 50 Ω.\nWith R + jX at the radio end and R below 50: in-line reactance = ±√(R × (50 − R)) − X, then a part across the radio side of ±50 × √(R ÷ (50 − R)) Ω.\nAbove 50 Ω the across part goes on the antenna side instead.\nCoil: L = X ÷ (2πf). ' +
      'Capacitor: C = 1 ÷ (2πf × X).',
  ],
  [
    'antOut',
    'self',
    'Wavelengths = length ÷ (299.79 ÷ MHz), in metres.\nResonant length = the length where this antenna type\'s impedance formula gives no reactance (X = 0), found by stepping the length and homing in on where X changes sign.\nPlain dipoles and verticals use the induced-EMF formula for a thin straight wire of the thickness chosen under "Made from". ' +
      'Insulated wire is counted 3% longer than it measures.',
  ],
  [
    'lenOut',
    'self',
    'Wavelengths of coax = length ÷ (299.79 ÷ MHz × velocity factor), in metres.\nEvery half wavelength of coax brings the impedance back to where it started (apart from loss).',
  ],
  [
    'qOut',
    'self',
    'Coil loss resistance = coil reactance ÷ Q\nCoil reactance = 2πf × L\nPower radiated = R radiation ÷ (R radiation + R coil + R ground)',
  ],
  [
    'swSay',
    'self',
    'For each frequency across the window: the antenna model gives its impedance, the coax formula carries it to the radio end, and SWR = (1 + |Γ|) ÷ (1 − |Γ|) against 50 Ω.\nThe width is the distance between the two frequencies where that curve crosses 2 : 1.',
  ],
  [
    'tabPat',
    'parent',
    'The signal strength is worked out every 2° of compass direction and every 1° above the horizon, and the largest is reported.\nWhen two lobes are within about half a dB of each other, the lower one is given, since that is the one that matters for distance.',
  ],
];
for (const [id, where, text] of EQS) {
  const e = $(id),
    t = where === 'prev' ? e.previousElementSibling : where === 'parent' ? e.parentElement : e;
  if (t) t.dataset.eq = text;
}
for (const [i, text] of [
  [2, 'The antenna\'s impedance on that band from its model, at the length set under "2. Antenna".'],
  [3, EQ_SWR + '\nWorked out for each band with the same antenna and the same coax.'],
  [
    4,
    "none: SWR 1.5 or less. built-in: up to 3 : 1, which a radio's own tuner handles. external: up to 10 : 1. too far: beyond that, or outside 1.8 to 54 MHz. coax loss: the SWR looks fine only because the coax soaks up most of the power; under 35% reaches the antenna.",
  ],
  [
    5,
    'Watts at the antenna out of 100 W = 100 × a × (1 − |Γ|²) ÷ (a² − |Γ|²)\na = 10^(matched coax loss in dB ÷ 10), Γ = the reflection at the antenna.',
  ],
]) {
  const th = document.querySelector('thead tr').children[i];
  if (th) th.dataset.eq = text;
}
{
  const pop = document.createElement('div');
  pop.id = 'eqPop';
  pop.hidden = true;
  pop.setAttribute('role', 'note');
  document.body.append(pop);
  for (const e of document.querySelectorAll('[data-eq]')) if (!e.title) e.title = 'Click to see how this is worked out';
  for (const e of document.querySelectorAll('details.info > summary')) e.title = 'Click to read';
  document.addEventListener('click', e => {
    const sum = e.target.closest && e.target.closest('details.info > summary');
    const t = sum || (e.target.closest && e.target.closest('[data-eq]'));
    if (sum) e.preventDefault(); // these never unfold in place: their text opens in the same box as the formulas
    if (e.target.closest('#eqPop')) {
      if (e.target.closest('.x')) pop.hidden = true;
      return;
    } // inside the box only the × closes it, so the text can be selected
    if (!t) {
      pop.hidden = true;
      return;
    }
    const body = document.createElement('div');
    if (sum) body.append(...[...sum.parentElement.children].filter(c => c !== sum).map(c => c.cloneNode(true)));
    else {
      body.className = 'pre';
      body.textContent = t.dataset.eq;
    }
    showPop(t, sum ? sum.textContent : 'How this is worked out', body, !!sum);
  });
  showPop = (t, title, body, wide) => {
    const head = document.createElement('b');
    head.textContent = title;
    pop.classList.toggle('wide', !!wide);
    const x = document.createElement('button');
    x.className = 'x';
    x.textContent = '×';
    x.setAttribute('aria-label', 'Close');
    x.title = 'Close';
    pop.replaceChildren(x, head, body);
    pop.hidden = false;
    pop.scrollTop = 0;
    const r = t.getBoundingClientRect(),
      w = pop.offsetWidth,
      h = pop.offsetHeight;
    pop.style.left = clamp(r.left, 8, innerWidth - w - 8) + 'px';
    pop.style.top =
      clamp(r.bottom + h + 8 > innerHeight && r.top - h - 6 > 0 ? r.top - h - 6 : r.bottom + 6, 8, Math.max(8, innerHeight - h - 8)) + 'px';
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') pop.hidden = true;
  });
  addEventListener(
    'scroll',
    e => {
      if (!(e.target instanceof Node && pop.contains(e.target))) pop.hidden = true;
    },
    true,
  );
}
