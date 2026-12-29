# tenna

An interactive page for trying out antennas. Pick a band, an antenna type and its length, and a cable, and see what your radio would see: on a Smith chart, as an SWR graph, and as a radiation pattern.

Live page: http://codingwiththeflow.com/tenna/

The page is built around one idea: fix the antenna first, fall back on a tuner if you cannot, and do not expect the coax length to fix anything.

## What it does

- **Smith chart.** The antenna is the orange dot and what the radio sees through the coax is the blue dot. The green and amber zones are where a 50 Ω radio sees an SWR up to 1.5 and 3.
- **SWR.** The SWR at the radio, an SWR-against-frequency graph with its 2 : 1 edges, every band at once, what a tuner at the radio would have to do, and what to change to make the antenna resonant.
- **One antenna, every band.** The antenna keeps the length you set when you change band. Tick several bands to find the one length that suits them best.
- **Radiation pattern and gain.** A side view and a top view at a chosen height, with an estimated gain in dBi and dBd. Every other ticked band is drawn over it as an outline.
- **How it is worked out.** Click a marked figure or an ⓘ line for the formula behind it.
- **Share.** The "Share" button gives a link that opens the page with your band, antenna, heights and coax already set.
- **Step by step or Expert.** A switch in the header chooses between a guided walk through the controls and everything at once.
- **Lessons** under the "?" button: cutting a half-wave dipole, sizing a loading coil, placing an end-fed half-wave, working out coax loss, getting the most gain, building a J-pole, measuring your own material for one with a ruler or a NanoVNA, cutting a slot antenna (including one hidden in a satellite dish), and designing a bent wire that fits your lot. Where a step offers preset values to compare, a Play button cycles through them.

## Antenna types

- **Dipoles and wires:** half-wave dipole, inverted V, low dipole, dipole on its 3rd harmonic, folded dipole, off-centre-fed dipole (at the wire, and with its 4 : 1 balun), end-fed half-wave (with its 49 : 1 transformer, and bare), end-fed random wire, double bazooka, shortened dipole with loading coils.
- **Verticals:** quarter-wave with flat radials, ground plane with sloped radials (on a mast), 5/8-wave, dual-band 2 m and 70 cm whip with a phasing coil, loaded mobile whip, short whip with no coil.
- **Beams and loops:** Yagi (2 to 8 elements, adjustable spacing), full-wave loop (upright, or flat as a skywire).
- **Small loops:** magnetic loop, with its tuning capacitor, the voltage across it and its efficiency.
- **J-poles:** copper pipe or 450 Ω ladder line as starting points, or any material: set the conductor, the stub's impedance and velocity factor, and have the sizes worked out. The stub length and the feed point are adjustable.
- **Slots:** fed anywhere along the slot, with the slot width and which way it lies (upright or level) adjustable.
- **Design your own:** a custom bent wire. You set the wire's path point by point (x, y and height in feet), pick the fed point, and set a transformer by its turns. The page solves for the currents on the wire by the method of moments (the family of methods NEC and MININEC belong to), so bends, slopes, unequal sides, a counterpoise wire and height above real ground all count. Ready-made shapes include a dipole, inverted V, sloper, end-fed half-wave with a counterpoise, and the two-wire 80 m end-fed from QEX Nov/Dec 2026.
- **Fixed test loads:** perfect match, 50 Ω dummy load, short, open. Or type in R and X from an analyzer.

"Made from" sets the wire or tubing thickness and whether the wire is insulated. Loaded whips keep the coil they were chosen with; coil Q and ground loss are adjustable. End-fed wires take separate feed point and far end heights, so a sloping wire can be drawn.

## What the models leave out

- Impedance is worked out in free space. Height above ground, sag and nearby objects shift a real antenna by a few percent, and height does not change the impedance or SWR here.
- End-fed and off-centre-fed wires, the double bazooka, loops, slots, J-poles (fitted to the usual published 2 m sizes), Yagi elements and the dual-band whip (whose base match is assumed ideal at the standard size) are rule-of-thumb models: good for which bands work and roughly how well, not for exact cut lengths.
- Near a full wavelength the figures are the right size (thousands of ohms) but not exact.
- Transformers, baluns and tuners are treated as loss-free. The magnetic loop counts copper loss only.
- Patterns assume flat, perfectly reflecting ground. Bent wires such as an inverted L are not modelled.
- Cable loss figures are typical catalogue values.

The custom bent wire is the exception to most of the above: its impedance, pattern and gain come from solved currents, over the ground type you choose, with copper loss and a transformer that can have leakage inductance, winding capacitance and core loss. Its own limits:

- One wire path with one feed in series. No branches, no closed loops, no wire connected to the ground, no radials.
- Ground loss uses reflection coefficients (as NEC-2's quick ground does), not the full Sommerfeld solution. It is fair for wire a tenth of a wavelength up or more and optimistic for wire lying close to the soil.
- Thin-wire assumptions: sections should be much longer than the wire is thick, and two sections should not fold back on each other at less than about 30°.
- Trees, roofs, gutters and the coax's outer surface are not in the model. "Extra loss along the wire" is there to match a curve you have measured.
- Up to 12 points and 16 wavelengths of wire.

## Running it

No build step and nothing to install: open `index.html` in a browser, or serve the folder with GitHub Pages.

| File | What is in it |
|---|---|
| `index.html` | The page's markup, and the list of scripts in loading order |
| `css/tenna.css` | Styles |
| `js/math.js` | The maths: pure functions, tested on their own |
| `js/antennas.js` | The table of antenna types and the page's state |
| `js/lengths.js` | Resonant and typical lengths, the coax table, the band list |
| `js/lesson-text.js` | The words of every lesson step |
| `js/lessons.js` | Lesson steps: their buttons and live lines |
| `js/render.js`, `js/inputs.js`, `js/sweep.js`, `js/pattern.js` | Drawing the page, the controls, the SWR graph, the radiation pattern |
| `js/wire-store.js`, `js/wire-editor.js` | The custom bent wire |
| `js/share.js`, `js/popups.js`, `js/start.js` | Share link, explanation popups, start-up |

The scripts are plain files that share one scope, so the page also works opened straight from disk. See `CONTRIBUTING.md` for how to add an antenna type or a lesson.

## Tests

```
node test/math.test.mjs       # the antenna and transmission-line maths against textbook cases
node test/browser/run.mjs     # the whole page in headless Chrome
node test/check.mjs           # the files: every script parses and is loaded, no name declared twice
```

With Node installed, `npm install` once adds the formatter. Then `npm test` runs the first two, `npm run check` runs the file check and the formatting check, and `npm run format` tidies the code.

The browser run needs Chrome (set `CHROME` to its path if it is not found). It loads every antenna type on eight bands, walks every step of every lesson, and round-trips a share link. It compares what the page shows with `test/browser/snapshot.txt`, so a change that is meant to leave results alone can prove it did. After a change that is meant to alter results, run it with `--update` and review the diff of the snapshot.
