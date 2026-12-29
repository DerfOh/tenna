// Step-by-step mode and the lessons. The words of each step are in lesson-text.js.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
// ---- step-by-step mode -------------------------------------------------
const ft1 = m => (m * FT_PER_M).toFixed(1) + ' ft';
const STEPS = [
  {
    t: 'Pick your band',
    grp: ['band'],
    live: (gL, gIn, lam) =>
      `On ${+S.f.toPrecision(5)} MHz one wavelength is ${ft1(C_M_MHZ / S.f)} in the air and ${ft1(lam)} inside this coax.`,
  },
  { t: 'Describe your antenna', spot: 'chartPanel', grp: ['ant'], live: gL => describeLoad(gL) },
  {
    t: 'Add your coax',
    spot: 'meters',
    grp: ['coax'],
    live: (gL, gIn) => `Right now the radio would show SWR ${fmtSwr(swr(gIn))}, which is ${verdict(mag(gIn))}.`,
  },
  {
    t: 'See what to change',
    spot: 'results',
    tab: 'fix',
    grp: ['ant', 'coax'],
    live: () => (fixTop ? `First on the list: ${fixTop}.` : ''),
  },
  { t: 'Or let a tuner do it', spot: 'meters', grp: ['coax'], live: () => $('tS').textContent },
];

// ---- lessons ---------------------------------------------------------------
// Each lesson is a list of steps like the step-by-step guide's: t title (its text is in lesson-text.js), live a line worked out from the
// present state, acts buttons that set something up, spot the part of the page to point at, pat show the pattern.
// A step with two or more buttons also gets a Play button that presses them in turn; noPlay leaves it out where
// the buttons are one-off actions (trim a bit more, tick some bands) and not a set of values to compare.
// Helpers the lessons share: things their buttons do, and lines they quote from the page.
const WHIP_I = presetIndex('whip'),
  EFHW_I = presetIndex('efhw'),
  OPEN_I = presetIndex('open'),
  YAGI_I = presetIndex('yagi');
const pickPreset = i => {
  $('presets').value = i;
  $('presets').dispatchEvent(new Event('change'));
};
const setCable = k => {
  $('cables').value = k;
  $('cables').dispatchEvent(new Event('change'));
};
const toBand = f => {
  S.f = f;
  if (antMode()) S.antLen = typicalLen(cur());
};
const setWhip = m => {
  S.antLen = m;
  recoil(cur());
};
const setH = (far, feed) => {
  S.h = clamp(far, H_MIN, H_MAX);
  S.hFeed = feed == null ? null : clamp(feed, H_MIN, H_MAX);
  S.patEl = null;
};
const coilNow = () => coilFor(cur()) * 1e6; // microhenries that would tune the present whip on this frequency
// Wheeler's formula for a single-layer coil, solved for the number of turns: d = diameter in inches, tpi = turns per inch
const turnsFor = (L, d, tpi) => {
  const k = 40 / tpi;
  return (k * L + Math.sqrt(k * k * L * L + 72 * d * d * d * L)) / (2 * d * d);
};
const per100 = () => {
  const c = CABLES[S.cable];
  return c ? c.k1 * Math.sqrt(S.f) + c.k2 * S.f : S.loss;
};
const patLine = () => `Strongest: ${$('tabPat').textContent}. ${$('patGain').textContent.split('. ')[0]}.`;
const lossLine = () => `Coax loss: ${$('oLoss').textContent}. ${$('oReach').textContent} of the radio's power reaches the antenna.`;
// ---- lesson: cutting a half-wave dipole --------------------------------
const DIPOLE = LOAD_LIST[0];
const ft2 = m => (m * FT_PER_M).toFixed(2) + ' ft';
const mhz = f => +f.toPrecision(5) + ' MHz';
// a trim amount a person can measure: quarter inches, then whole inches, then half feet (returned in metres)
const trimStep = frac => {
  const i = S.antLen * frac * FT_PER_M * 12,
    q = i < 2 ? Math.max(0.25, Math.round(i * 4) / 4) : i < 24 ? Math.round(i) : Math.round(i / 6) * 6;
  return q / 12 / FT_PER_M;
};
const trimName = m => {
  const i = Math.round(m * FT_PER_M * 12 * 4) / 4;
  return i >= 24 ? +(i / 12).toFixed(1) + ' ft' : i + ' in';
};
// where the SWR dip of this wire is, which is what an analyzer sweep would show
function dipFreq(len) {
  let best = S.f,
    bm = 2,
    lo = S.f * 0.75,
    hi = S.f * 1.3;
  for (let pass = 0; pass < 3; pass++) {
    const st = (hi - lo) / 200;
    for (let f = lo; f <= hi; f += st) {
      const z = antZ(DIPOLE, f, len),
        m = mag(gammaFromZ(z.R, z.X, S.z0));
      if (m < bm) {
        bm = m;
        best = f;
      }
    }
    lo = best - st;
    hi = best + st;
  }
  return { f: best, swr: (1 + bm) / (1 - bm) };
}
const LESSON = [
  {
    t: 'Pick the frequency you want',
    grp: ['band'],
    enter: () => {
      S.preset = '0';
      S.antLen = typicalLen(DIPOLE);
    },
    live: () =>
      `The classic starting formula is 468 ÷ MHz = total feet. For ${mhz(S.f)} that is ${(468 / S.f).toFixed(2)} ft tip to tip, or ${(234 / S.f).toFixed(2)} ft for each leg.`,
  },
  {
    t: 'Cut it too long on purpose',
    spot: 'chartPanel',
    grp: [],
    enter: () => {
      S.preset = '0';
      S.antLen = ((468 / S.f) * 1.05) / FT_PER_M;
    },
    live: gL =>
      `Cut ${ft2(S.antLen)} of wire in total, ${ft2(S.antLen / 2)} for each leg. On ${mhz(S.f)} it reads X = ${fx(S.X, 1)} Ω and SWR ${fmtSwr(swr(gL))}.`,
  },
  {
    t: 'Find where it is really tuned',
    spot: 'chartPanel',
    sw: true,
    grp: [],
    live: () => {
      const d = dipFreq(S.antLen),
        off = (d.f / S.f - 1) * 100;
      return (
        `This wire's lowest SWR is at ${mhz(d.f)}. ` +
        (Math.abs(off) < 0.25
          ? 'That is right on your target.'
          : `That is ${Math.abs(off).toFixed(1)}% ${off < 0 ? 'below' : 'above'} your ${mhz(S.f)} target, so it is too ${off < 0 ? 'long' : 'short'}.`)
      );
    },
  },
  {
    t: 'Trim a little at a time',
    spot: 'chartPanel',
    grp: [],
    noPlay: true,
    acts: () => {
      const big = trimStep(0.005),
        small = trimStep(0.001);
      return [
        [
          `Trim ${trimName(big)} off each end`,
          () => {
            S.antLen -= 2 * big;
          },
        ],
        [
          `Trim ${trimName(small)} off each end`,
          () => {
            S.antLen -= 2 * small;
          },
        ],
        [
          `Add ${trimName(small)} back on each end`,
          () => {
            S.antLen += 2 * small;
          },
        ],
        [
          'Use the shortcut formula',
          () => {
            S.antLen *= dipFreq(S.antLen).f / S.f;
          },
        ],
      ];
    },
    live: gL => {
      const d = dipFreq(S.antLen),
        off = d.f / S.f - 1,
        err = trimName(Math.abs(S.antLen * off));
      const now = `Now ${ft2(S.antLen)} total, ${ft2(S.antLen / 2)} each leg. `;
      return Math.abs(off) < 0.0025
        ? `Stop cutting. ${now}Lowest SWR is at ${mhz(d.f)}, right on target, and the SWR there is ${fmtSwr(d.swr)}.`
        : off < 0
          ? `${now}Lowest SWR is at ${mhz(d.f)}, still below ${mhz(S.f)}: about ${err} too long in total, so half of that off each end.`
          : `${now}Lowest SWR is at ${mhz(d.f)}, now above ${mhz(S.f)}: about ${err} too short. With real wire you would have to splice some back on, which is why you fold before you cut.`;
    },
  },
  {
    t: 'Connect the coax and you are done',
    spot: 'meters',
    grp: ['coax'],
    live: (gL, gIn) => `With this coax the radio would show SWR ${fmtSwr(swr(gIn))}, which is ${verdict(mag(gIn))}.`,
  },
];

// ---- lesson: sizing a loading coil for a short whip ----------------------
const COIL = [
  {
    t: 'Pick the band for your whip',
    grp: ['band'],
    enter: () => {
      if (S.f > 30) S.f = 7.15;
      pickPreset(WHIP_I);
    },
    live: () =>
      `On ${mhz(S.f)} a full-size quarter-wave whip would be ${ft1(C_M_MHZ / S.f / 4)} tall. A mobile whip is a fraction of that, which is why it needs a coil.`,
  },
  {
    t: 'Set the whip length and choose the coil',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: () => {
      pickPreset(WHIP_I);
    },
    acts: () => [
      ['Choose the coil for this length', () => recoil(cur())],
      ['Try a 4 ft whip', () => setWhip(4 / FT_PER_M)],
      ['Try an 8 ft whip', () => setWhip(8 / FT_PER_M)],
    ],
    live: () =>
      `A ${ft2(S.antLen)} whip on ${mhz(S.f)} needs a coil of about ${uH(coilNow() / 1e6)}. ` +
      (Math.abs(S.X) < 5
        ? 'With that coil in place it is tuned: the reactance is close to zero.'
        : `With the coil it has now it reads X = ${fx(S.X, 0)} Ω, so it is off tune. Choose the coil again.`),
  },
  { t: 'See what the coil costs you', spot: 'chartPanel', grp: ['ant'], live: () => $('qOut').textContent },
  { t: 'Check how narrow it is', spot: 'chartPanel', sw: true, grp: ['ant'], live: () => $('swSay').textContent },
  {
    t: 'Wind the coil',
    grp: ['ant'],
    live: () => {
      const L = coilNow(),
        a = turnsFor(L, 2, 10),
        b = turnsFor(L, 1.5, 10);
      return L > 0
        ? `For ${uH(L / 1e6)}: about ${Math.ceil(a)} turns on a 2 in form at 10 turns per inch (${(a / 10).toFixed(1)} in long), or ${Math.ceil(b)} turns on a 1.5 in form (${(b / 10).toFixed(1)} in long).`
        : 'At this length the whip needs no coil.';
    },
  },
];

// ---- lesson: placing an end-fed half-wave with a 49 : 1 transformer -------
const EFHW = [
  {
    t: 'Pick the lowest band you want',
    grp: ['band'],
    enter: () => {
      if (S.f > 15) S.f = 7.15;
      bandSel.clear();
      bandSel.add(S.f);
      pickPreset(EFHW_I);
      S.hFeed = null;
    },
    live: () => `On ${mhz(S.f)} the wire is about ${ft1(typicalLen(LOAD_LIST[EFHW_I]))} long.`,
  },
  {
    t: 'Cut one length for all your bands',
    spot: 'chartPanel',
    grp: ['ant'],
    noPlay: true,
    acts: () => [
      [
        'Tick the bands this wire also covers',
        () => {
          for (let k = 2; k <= 8; k++) {
            const b = ALL_BANDS.find(b => Math.abs(b[1] / (k * S.f) - 1) < 0.065 && b[1] <= 30);
            if (b) bandSel.add(b[1]);
          }
        },
      ],
      [
        'Use the best length',
        () => {
          const b = bestLength(cur());
          if (b) S.antLen = b.len;
        },
      ],
    ],
    live: () => {
      const b = bestLength(cur());
      return b
        ? `${b.n} bands ticked. Best single length: ${ft2(b.len)}, with the SWR at the antenna between ${fmtSwr(Math.min(...b.swrs))} and ${fmtSwr(Math.max(...b.swrs))}. ` +
            `The wire is now ${ft2(S.antLen)}.`
        : `Only one band is ticked. The wire is ${ft2(S.antLen)}.`;
    },
  },
  {
    t: 'Height decides where the signal goes',
    pat: true,
    grp: ['ant'],
    enter: () => {
      S.hFeed = null;
      S.patEl = null;
    },
    acts: () => {
      const l = C_M_MHZ / S.f;
      return [
        [`Low: ${ft1(l / 8)} up`, () => setH(l / 8)],
        [`Quarter wave up: ${ft1(l / 4)}`, () => setH(l / 4)],
        [`Half wave up: ${ft1(l / 2)}`, () => setH(l / 2)],
      ];
    },
    live: patLine,
  },
  {
    t: 'Feed point high or low',
    pat: true,
    grp: ['ant'],
    acts: () => {
      const hi = Math.min(35, Math.round(6 + 0.35 * S.antLen * FT_PER_M)); // a gentle slope for this wire, about 20°
      return [
        [`Low feed 6 ft, far end ${hi} ft`, () => setH(hi / FT_PER_M, 6 / FT_PER_M)],
        [`High feed ${hi} ft, far end 8 ft`, () => setH(8 / FT_PER_M, hi / FT_PER_M)],
        [`Level at ${hi} ft`, () => setH(hi / FT_PER_M)],
      ];
    },
    live: patLine,
  },
  {
    t: 'Check the other bands',
    pat: true,
    grp: ['ant', 'band'],
    live: () => [...$('patBands').children].map(c => c.textContent.trim()).join('. '),
  },
  {
    t: 'Connect the coax',
    spot: 'meters',
    grp: ['coax'],
    live: (gL, gIn) => `With this coax the radio would show SWR ${fmtSwr(swr(gIn))} on ${mhz(S.f)}, which is ${verdict(mag(gIn))}.`,
  },
];

// ---- lesson: how much power the coax loses ---------------------------------
const COAX = [
  {
    t: 'Start with a good antenna',
    grp: ['band'],
    enter: () => {
      pickPreset(0);
      if (!S.cable || S.cable === 'ideal') setCable('rg58');
    },
    live: () =>
      `On ${mhz(S.f)}, ${CABLES[S.cable] ? CABLES[S.cable].name : 'this cable'} loses about ${per100().toFixed(2)} dB in every 100 ft when the antenna is matched.`,
  },
  {
    t: 'Your cable and its length',
    spot: 'chartPanel',
    grp: ['coax'],
    acts: () => [
      ['RG-58', () => setCable('rg58')],
      ['RG-8X', () => setCable('rg8x')],
      ['RG-213', () => setCable('rg213')],
      ['LMR-400', () => setCable('lmr400')],
      [
        'Make it 100 ft',
        () => {
          S.len = 100 / FT_PER_M;
        },
      ],
    ],
    live: lossLine,
  },
  {
    t: 'A poor match makes it worse',
    spot: 'chartPanel',
    grp: ['ant'],
    acts: () => [
      [
        'Make the antenna 20% too long',
        () => {
          S.antLen = typicalLen(cur()) * 1.2;
        },
      ],
      [
        'Make it 50% too long',
        () => {
          S.antLen = typicalLen(cur()) * 1.5;
        },
      ],
      [
        'Back to resonant',
        () => {
          S.antLen = typicalLen(cur());
        },
      ],
    ],
    live: () => `SWR at the antenna: ${$('oSwrL').textContent}. ${lossLine()}`,
  },
  {
    t: 'Loss hides a bad antenna',
    spot: 'meters',
    grp: ['coax'],
    enter: () => {
      S.antLen = typicalLen(cur()) * 1.2;
    },
    acts: () => [
      [
        'Make the coax 300 ft',
        () => {
          S.len = 300 / FT_PER_M;
        },
      ],
      [
        'Make it 50 ft',
        () => {
          S.len = 50 / FT_PER_M;
        },
      ],
    ],
    live: () =>
      `SWR at the antenna: ${$('oSwrL').textContent}. SWR the radio shows: ${$('oSwr').textContent}. ${$('oReach').textContent} of the power reaches the antenna.`,
  },
  {
    t: 'Higher bands lose more',
    spot: 'chartPanel',
    grp: ['band', 'coax'],
    enter: () => {
      S.antLen = typicalLen(cur());
    },
    acts: () => [
      ['Try 40 m', () => toBand(7.15)],
      ['Try 10 m', () => toBand(28.4)],
      ['Try 2 m', () => toBand(146)],
      ['Try 70 cm', () => toBand(446)],
    ],
    live: () => `On ${mhz(S.f)}: ${per100().toFixed(2)} dB per 100 ft. ${lossLine()}`,
  },
  {
    t: 'Measure your own coax',
    spot: 'chartPanel',
    grp: ['coax'],
    acts: () => [
      ['Disconnect the antenna (open end)', () => pickPreset(OPEN_I)],
      ['Reconnect the dipole', () => pickPreset(0)],
    ],
    live: () => {
      const rl = parseFloat($('oRl').textContent);
      return S.preset == OPEN_I
        ? isFinite(rl)
          ? `With the far end open, the return loss at the radio end is ${rl.toFixed(1)} dB. Half of that, ${(rl / 2).toFixed(2)} dB, is the loss of this coax.`
          : 'With the far end open, everything comes back: this cable is set as loss-free.'
        : 'Press "Disconnect the antenna" to see what an analyzer would read with the far end open.';
    },
  },
];

// ---- lesson: getting the most gain -----------------------------------------
let lastGain = null; // dBi of the pattern last drawn (over ground when there is one)
const sgn = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
const GAIN = [
  {
    t: 'What gain is',
    pat: true,
    grp: ['band'],
    enter: () => {
      if (S.f > 60) S.f = 14.2;
      pickPreset(0);
      S.patEl = null;
      S.hFeed = null;
    },
    live: patLine,
  },
  {
    t: 'Height is the cheapest gain',
    pat: true,
    grp: ['ant'],
    acts: () => {
      const l = C_M_MHZ / S.f;
      return [
        [`Low: ${ft1(l / 8)} up`, () => setH(l / 8)],
        [`Half wave up: ${ft1(l / 2)}`, () => setH(l / 2)],
        [`One wave up: ${ft1(l)}`, () => setH(l)],
      ];
    },
    live: patLine,
  },
  {
    t: 'Gain only helps where it points',
    pat: true,
    grp: ['ant'],
    acts: () => [
      [
        'Look at 10° up',
        () => {
          S.patEl = 10;
        },
      ],
      [
        'Look at 30° up',
        () => {
          S.patEl = 30;
        },
      ],
      [
        'Follow the strongest angle',
        () => {
          S.patEl = null;
        },
      ],
    ],
    live: () => `Top view ${$('patAzCap').textContent}.`,
  },
  {
    t: 'Add elements for real gain',
    pat: true,
    grp: ['ant'],
    enter: () => {
      pickPreset(YAGI_I);
      S.patEl = null;
    },
    acts: () =>
      [2, 3, 5, 8].map(n => [
        `${n} elements`,
        () => {
          S.yagiN = n;
        },
      ]),
    live: patLine,
  },
  {
    t: 'Do not give it back in the coax',
    pat: true,
    grp: ['coax'],
    enter: () => {
      if (!S.cable || S.cable === 'ideal') setCable('rg58');
    },
    acts: () => [
      ['RG-58', () => setCable('rg58')],
      ['LMR-400', () => setCable('lmr400')],
      [
        'Make the coax 100 ft',
        () => {
          S.len = 100 / FT_PER_M;
        },
      ],
      [
        'Make it 25 ft',
        () => {
          S.len = 25 / FT_PER_M;
        },
      ],
    ],
    live: () => {
      const r = parseFloat($('oReach').textContent),
        lost = r > 0 ? -10 * Math.log10(r / 100) : Infinity;
      return lastGain == null || !isFinite(lost)
        ? lossLine()
        : `Antenna gain ${sgn(lastGain)} dBi, less ${lost.toFixed(1)} dB lost on the way there (coax loss plus any mismatch), leaves a net ${sgn(lastGain - lost)} dBi. ${$('oReach').textContent} of the power reaches the antenna.`;
    },
  },
];
// ---- lesson: designing a bent wire ---------------------------------------------------------------------------
const WIRES_I = presetIndex('wires');
const cwDo = fn => {
  fn(S.cw);
  S.cw = cwClean(S.cw) || S.cw;
  cwRows = -1;
}; // a lesson button changing the drawn wire
// A half-wave of wire for this band in three shapes: straight, one end turned sideways, both ends hanging down.
function cwLessonShape(kind) {
  cwTemplate('dipole');
  const p = S.cw.pts,
    q = (p[2][0] - p[0][0]) / 4,
    h = p[1][2];
  if (kind === 'turn')
    cwDo(c => {
      c.pts = [p[0], p[1], [q, 0, h], [q, q, h]];
    });
  if (kind === 'hang') {
    const d = Math.min(q, h - 1.5),
      r = q - d;
    cwDo(c => {
      c.pts = [[-q - r, 0, h - d], [-q - r, 0, h], p[1], [q + r, 0, h], [q + r, 0, h - d]];
      c.feed = 2;
    });
  }
}
const useWires = () => {
  if (!(cur() && cur().fixed)) pickPreset(WIRES_I);
}; // every step works on the drawn wire, however it was reached
const cwScaleSides = k => {
  const [a, b] = cwSides();
  cwTrim(0, a * k);
  cwTrim(1, b * k);
};
const wireLine = () => {
  const z = wireZ(S.f);
  return `Feed point at the wire: ${fmtZ({ R: z.Rw, X: z.Xw })}. SWR at the radio: ${$('oSwr').textContent}.`;
};
const dipLine = () => {
  const m = $('swSay').textContent.match(/Lowest SWR at the radio is [\d.]+ : 1 at [\d.]+ MHz/);
  return m ? m[0] + '.' : 'Working out the SWR curve…';
};
const WIRE = [
  {
    t: 'Draw the wire you can actually hang',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: () => {
      if (S.f > 30) S.f = 7.15;
      S.wire = 'ins';
      pickPreset(WIRES_I);
      S.span = 0.15;
      S.patEl = null;
    },
    acts: () => [
      ['Level dipole', () => cwTemplate('dipole')],
      ['Inverted V', () => cwTemplate('invv')],
      ['Sloping', () => cwTemplate('sloper')],
    ],
    live: wireLine,
  },
  {
    t: 'Bend it to fit the lot',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: () => {
      useWires();
      cwLessonShape('straight');
    },
    acts: () => [
      ['Straight', () => cwLessonShape('straight')],
      ['One end turned sideways', () => cwLessonShape('turn')],
      ['Both ends hanging down', () => cwLessonShape('hang')],
    ],
    live: () => `${dipLine()} ${wireLine()}`,
  },
  {
    t: 'Trim each side',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: useWires,
    noPlay: true,
    acts: () => [
      ['Both sides 2% shorter', () => cwScaleSides(0.98)],
      ['Both sides 0.5% shorter', () => cwScaleSides(0.995)],
      ['Both sides 0.5% longer', () => cwScaleSides(1.005)],
      ['Both sides 2% longer', () => cwScaleSides(1.02)],
    ],
    live: () => {
      const [a, b] = cwSides();
      return `${dipLine()} Sides: ${ft2(a)} and ${ft2(b)}.`;
    },
  },
  {
    t: 'Height and ground are part of the antenna',
    pat: true,
    grp: ['ant'],
    enter: useWires,
    acts: () => [
      [
        'Perfect ground',
        () =>
          cwDo(c => {
            c.gnd = 'perfect';
          }),
      ],
      [
        'Average soil',
        () =>
          cwDo(c => {
            c.gnd = 'avg';
          }),
      ],
      [
        'Poor soil',
        () =>
          cwDo(c => {
            c.gnd = 'poor';
          }),
      ],
    ],
    live: () => `Strongest: ${$('tabPat').textContent}. ${$('patGain').textContent}`,
  },
  {
    t: 'Move the feed and add a transformer',
    spot: 'meters',
    grp: ['ant'],
    enter: () => {
      useWires();
      cwDo(c => {
        c.gnd = 'avg';
      });
    },
    acts: () => [
      ['Fed in the middle, no transformer', () => cwTemplate('dipole')],
      ['Fed near one end, 2 : 14 transformer', () => cwTemplate('efhw')],
    ],
    live: () => {
      const z = wireZ(S.f);
      return `At the wire: ${fmtZ({ R: z.Rw, X: z.Xw })}. At the coax: ${fmtZ(z)}. SWR at the radio: ${$('oSwr').textContent}.`;
    },
  },
  {
    t: 'A published design: two wires for all of 80 m',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: () => {
      useWires();
      cwTemplate('twowire');
      S.span = 0.15;
    },
    acts: () => [
      [
        '3.5 MHz',
        () => {
          S.f = 3.5;
        },
      ],
      [
        '3.75 MHz',
        () => {
          S.f = 3.75;
        },
      ],
      [
        '4.0 MHz',
        () => {
          S.f = 4;
        },
      ],
    ],
    live: () => `${wireLine()} ${dipLine()}`,
  },
  {
    t: 'Match the model to what you measure',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: () => {
      useWires();
      if (S.cw.pts.length !== 6) cwTemplate('twowire');
      S.f = 3.75;
      $('cwMore').open = true;
    },
    acts: () => [
      [
        'As published: 100 ft, no extra loss',
        () => {
          cwDo(c => {
            c.rl = 0;
          });
          cwTrim(0, 100.2 / FT_PER_M);
        },
      ],
      [
        'Short side acting as 112 ft',
        () => {
          cwDo(c => {
            c.rl = 0;
          });
          cwTrim(0, 112 / FT_PER_M);
        },
      ],
      [
        '112 ft and 3 Ω per 100 ft of extra loss',
        () => {
          cwDo(c => {
            c.rl = 3;
          });
          cwTrim(0, 112 / FT_PER_M);
        },
      ],
    ],
    live: () => `${dipLine()} ${$('patGain').textContent.split('. ')[1] || ''}`,
  },
];
// ---- lesson: building a J-pole ------------------------------------------------
const JP_I = presetIndex('jpole'),
  JPL_I = presetIndex('jpolelad'),
  SLOT_I = presetIndex('slotend'),
  SLOTC_I = presetIndex('slot');
const isT = t => !!(cur() && cur().m && cur().m.t === t);
const vhf = () => {
  if (S.f < 100 || S.f > 500) S.f = 146;
};
const useJ = () => {
  if (!isT('jpole')) {
    vhf();
    pickPreset(JP_I);
  }
};
const jReset = () => {
  useJ();
  const p = cur();
  S.jStub = jpStub0();
  const fit = jpFit(p, S.jStub);
  S.jTap = fit.tap;
  S.antLen = fit.len;
  S.span = 0.05;
}; // back to the matched sizes
const feedLine = () => `At the feed point: ${fmtZ({ R: S.R, X: S.X })}. SWR at the radio: ${$('oSwr').textContent}.`;
const jLine = () =>
  `Long element ${lenFt(S.antLen)}, short element ${lenFt(S.jStub)}, coax ${lenFt(S.jTap)} up from the bottom. SWR at the radio: ${$('oSwr').textContent}.`;
const JPOLE = [
  {
    t: 'What a J-pole is',
    spot: 'chartPanel',
    grp: ['band'],
    enter: () => {
      vhf();
      pickPreset(JP_I);
    },
    live: jLine,
  },
  {
    t: 'Slide the tap to set the match',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: jReset,
    acts: () => {
      const t = jpFit(cur(), S.jStub).tap;
      return [
        [
          'Half as high',
          () => {
            S.jTap = t / 2;
          },
        ],
        [
          'About right',
          () => {
            S.jTap = t;
          },
        ],
        [
          'Twice as high',
          () => {
            S.jTap = 2 * t;
          },
        ],
      ];
    },
    live: () => `Coax ${lenFt(S.jTap)} up from the bottom. ${feedLine()}`,
  },
  {
    t: 'The long element sets the frequency',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: jReset,
    acts: () => {
      const st = S.jStub,
        rad = jpFit(cur(), st).len - st;
      return [
        [
          '3% too long',
          () => {
            S.antLen = st + rad * 1.03;
          },
        ],
        [
          'Trimmed',
          () => {
            S.antLen = st + rad;
          },
        ],
        [
          '3% too short',
          () => {
            S.antLen = st + rad * 0.97;
          },
        ],
      ];
    },
    live: () => `${dipLine()} Radiating part: ${lenFt(S.antLen - S.jStub)}.`,
  },
  {
    t: 'The stub is part of the tuning',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: jReset,
    acts: () => {
      const rad = S.antLen - S.jStub,
        s0 = jpStub0(),
        set = k => () => {
          S.jStub = s0 * k;
          S.antLen = rad + S.jStub;
          S.jTap = Math.min(S.jTap, S.jStub);
        };
      return [
        ['Stub 5% too short', set(0.95)],
        ['The usual length', set(1)],
        ['Stub 5% too long', set(1.05)],
      ];
    },
    live: () => `${dipLine()} Stub: ${lenFt(S.jStub)}.`,
  },
  {
    t: 'Copper pipe or ladder line',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: jReset,
    acts: () => [
      ['Copper pipe', () => pickPreset(JP_I)],
      ['Ladder line', () => pickPreset(JPL_I)],
    ],
    live: jLine,
  },
  {
    t: 'Get it up high, and choke the coax',
    pat: true,
    grp: ['ant'],
    enter: () => {
      jReset();
      S.patEl = null;
    },
    acts: () => [
      ['Bottom 10 ft up', () => setH(10 / FT_PER_M)],
      ['20 ft up', () => setH(20 / FT_PER_M)],
      ['40 ft up', () => setH(40 / FT_PER_M)],
    ],
    live: patLine,
  },
];

// ---- lesson: a J-pole from your own material ------------------------------------
// The buttons type example readings into the calculator under the J-pole's material boxes and press "Use it".
const jmOpen = () => {
  useJ();
  $('jCalc').open = true;
};
const jcType = o => {
  for (const id in o) $(id).value = o[id];
  jCalc();
};
const matLine = () => `Made from ${WIRES[S.wire].n.toLowerCase()}. Stub: ${S.jZ0} Ω, velocity factor ${S.jVf}.`;
const quarterDip = () => (S.jVf * C_M_MHZ) / (4 * 36 * 0.0254); // MHz where a 36 in test piece is a quarter wave
const JMAT = [
  {
    t: 'Three things describe the material',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: () => {
      vhf();
      pickPreset(JP_I);
      $('jCalc').open = true;
    },
    live: matLine,
  },
  {
    t: 'Bare conductors: a ruler is enough',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: jmOpen,
    acts: () =>
      [
        ['1/2 in pipe, 1.75 in apart', 0.625, 1.75, 't50'],
        ['1/4 in tube, 1 in apart', 0.25, 1, 't25'],
        ['Bare 14 AWG wire, 1 in apart', 0.064, 1, 'w14'],
      ].map(([n, d, s, w]) => [
        n,
        () => {
          jcType({ jcD: d, jcS: s });
          jcApply.z();
          S.wire = w;
          jRematch();
        },
      ]),
    live: () => `${$('jcZ').textContent}. ${jLine()}`,
  },
  {
    t: 'Insulated line: cut a test piece',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: jmOpen,
    live: () =>
      `With a velocity factor of ${S.jVf}, a 36 in test piece would dip near ${quarterDip().toFixed(1)} MHz, and you would read its reactance near ${(quarterDip() / 2).toFixed(1)} MHz.`,
  },
  {
    t: 'Find the dip: that is the velocity factor',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: jmOpen,
    acts: () =>
      [
        ['Ladder line: 36 in dips at 73.8 MHz', 73.8, 'w14'],
        ['TV twin lead: 36 in dips at 67.2 MHz', 67.2, 'thin'],
        ['Bare wires in air: 36 in dips at 79.5 MHz', 79.5, 'w14'],
      ].map(([n, f, w]) => [
        n,
        () => {
          jcType({ jcL: 36, jcF: f });
          jcApply.vf();
          S.wire = w;
        },
      ]),
    live: () => `${$('jcV').textContent}. ${matLine()}`,
  },
  {
    t: 'Open, then shorted: that is the impedance',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: jmOpen,
    acts: () =>
      [
        ['Ladder line: −390 Ω open, +410 Ω shorted', -390, 410, 'w14'],
        ['TV twin lead: −310 Ω open, +290 Ω shorted', -310, 290, 'thin'],
        ['Too high a frequency: both negative', -150, -900, null],
      ].map(([n, xo, xs, w]) => [
        n,
        () => {
          jcType({ jcXo: xo, jcXs: xs });
          jcApply.zv();
          if (w) S.wire = w;
        },
      ]),
    live: () => `${$('jcZv').textContent}. ${matLine()}`,
  },
  {
    t: 'Work out the sizes, cut long, trim',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: () => {
      jmOpen();
      S.span = 0.05;
      jRematch(); // sizes for whatever material is set now
    },
    acts: () => {
      const mat = (z, vf, w) => () => {
        S.jZ0 = z;
        S.jVf = vf;
        S.wire = w;
        jRematch();
      };
      return [
        ['Ladder line: 400 Ω, 0.90', mat(400, 0.9, 'w14')],
        ['TV twin lead: 300 Ω, 0.82', mat(300, 0.82, 'thin')],
        [
          'First cut: 3% long',
          () => {
            jRematch();
            S.antLen = S.jStub + (S.antLen - S.jStub) * 1.03;
          },
        ],
        ['Trimmed', jRematch],
      ];
    },
    live: () => `${jLine()} ${dipLine()}`,
  },
];

// ---- lesson: cutting a slot antenna ---------------------------------------------
const useSlot = () => {
  if (!isT('slot')) {
    vhf();
    pickPreset(SLOT_I);
  }
};
const slotReset = () => {
  useSlot();
  S.slotFeed = 10;
  S.antLen = resLen(cur()) || S.antLen;
  S.span = 0.15;
}; // fed a tenth of the way along, at its resonant length
const DISH = { len: 39 * 0.0254, feed: (4.5 / 39) * 100 }; // QST, March 2016: W6NBC's slot in a satellite dish
const SLOT = [
  {
    t: 'A slot is a dipole turned inside out',
    spot: 'chartPanel',
    grp: ['band'],
    enter: () => {
      vhf();
      S.slotW = 0.125;
      S.slotLevel = false;
      pickPreset(SLOTC_I);
    },
    live: () => `Slot ${lenFt(S.antLen)} long, fed across the middle. ${feedLine()}`,
  },
  {
    t: 'Feed it near one end',
    spot: 'chartPanel',
    grp: ['ant'],
    enter: useSlot,
    acts: () =>
      [
        ['The middle', 50],
        ['A quarter of the way along', 25],
        ['15%', 15],
        ['10%', 10],
        ['6%', 6],
      ].map(([n, v]) => [
        n,
        () => {
          S.slotFeed = v;
        },
      ]),
    live: () => `Fed ${lenFt(S.antLen * slotFeed(cur()))} from the end. ${feedLine()}`,
  },
  {
    t: 'Cut it long, then tape it shorter',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: slotReset,
    acts: () => {
      const r = resLen(cur()) || S.antLen;
      return [
        ['3% too long', 1.03],
        ['1% too long', 1.01],
        ['Taped to length', 1],
        ['2% too short', 0.98],
      ].map(([n, k]) => [
        n,
        () => {
          S.antLen = r * k;
        },
      ]);
    },
    live: () => `${dipLine()} Slot: ${lenFt(S.antLen)}.`,
  },
  {
    t: 'The width sets how much band it covers',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: slotReset,
    acts: () =>
      [
        ['One saw cut (1/16 in)', 0.0625],
        ['1/2 in', 0.5],
        ['2 in', 2],
      ].map(([n, w]) => [
        n,
        () => {
          S.slotW = w;
        },
      ]),
    live: () => $('swSay').textContent,
  },
  {
    t: 'Which way it lies sets the polarisation',
    pat: true,
    grp: ['ant'],
    enter: () => {
      slotReset();
      S.patEl = null;
    },
    acts: () => [
      [
        'Level slot: vertical signal',
        () => {
          S.slotLevel = true;
        },
      ],
      [
        'Upright slot: horizontal signal',
        () => {
          S.slotLevel = false;
        },
      ],
    ],
    live: () => `${S.slotLevel ? 'Level slot, vertical signal' : 'Upright slot, horizontal signal'}. ${patLine()}`,
  },
  {
    t: 'A real one: the slot hidden in a satellite dish',
    spot: 'chartPanel',
    sw: true,
    grp: ['ant'],
    enter: () => {
      S.f = 146;
      S.span = 0.05;
      pickPreset(SLOT_I);
      S.slotW = 0.0625;
      S.slotLevel = true;
      S.slotFeed = DISH.feed;
      S.antLen = DISH.len;
    },
    acts: () => [
      [
        'As built: 39 in, fed 4.5 in from the end',
        () => {
          S.antLen = DISH.len;
          S.slotFeed = DISH.feed;
        },
      ],
      [
        'Fed 3 in from the end',
        () => {
          S.antLen = DISH.len;
          S.slotFeed = (3 / 39) * 100;
        },
      ],
      [
        'Fed 6 in from the end',
        () => {
          S.antLen = DISH.len;
          S.slotFeed = (6 / 39) * 100;
        },
      ],
      [
        'Cut at 40 in',
        () => {
          S.antLen = 40 * 0.0254;
          S.slotFeed = (4.5 / 40) * 100;
        },
      ],
    ],
    live: () => `${feedLine()} ${dipLine()}`,
  },
];
const GUIDES = {
  guide: STEPS,
  dipole: LESSON,
  coil: COIL,
  efhw: EFHW,
  coax: COAX,
  gain: GAIN,
  jpole: JPOLE,
  jmat: JMAT,
  slot: SLOT,
  wire: WIRE,
};
const LESSON_NAMES = {
  dipole: 'Dipole lesson',
  coil: 'Coil lesson',
  efhw: 'End-fed lesson',
  coax: 'Coax loss lesson',
  gain: 'Gain lesson',
  jpole: 'J-pole lesson',
  jmat: 'Own material lesson',
  slot: 'Slot lesson',
  wire: 'Bent wire lesson',
};
// The words of each step are kept in lesson-text.js, matched to the step by lesson and title.
for (const k in GUIDES) for (const st of GUIDES[k]) st.x = (LESSON_TEXT[k] || {})[st.t] || '';
