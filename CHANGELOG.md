# Changelog

## 2026-12-29

- "Along the coax" picture: the line is now the real voltage, so it drops toward the antenna by the coax loss. A dashed line shows the level a matched antenna would give, the highest and lowest spots are marked, a line under it says how many of 100 W reach the antenna, and a short note says how to read it.
- The header has a link to the code on GitHub and a "Report an issue" link. The issue opens with a short form and the share link for the setup on screen already filled in.
- End-fed half-wave with its 49 : 1 transformer: the transformer now stops matching above HF. It is unchanged up to 10 m, fades on 6 m and does not work on VHF or UHF, where it used to look matched.
- Band table: a new "coax loss" verdict. A low SWR at the radio no longer counts as matched when under 35% of the power reaches the antenna, as on a long run of thin coax at VHF or UHF.
- The page is split into files: markup in `index.html`, styles in `css/tenna.css`, and the code in `js/` (maths, antenna table, lessons, pattern and so on). No build step; it still opens straight from disk. What the page shows is unchanged.
- The words of every lesson step are in `js/lesson-text.js`, apart from the code.
- Code is formatted with Prettier, and every push also runs a file check and a formatting check. `CONTRIBUTING.md` explains how to add an antenna type or a lesson.
- New antenna types: J-pole in copper pipe and J-pole from 450 Ω ladder line, with the short element (stub) and the feed point as settings. The material is adjustable too: the conductor, the stub's impedance and its velocity factor, with a button that works out the sizes for it, and a small calculator for those two figures: from a ruler, or from NanoVNA readings on a test piece, with the steps written out. A rule-of-thumb model fitted to the usual published 2 m sizes.
- Slot antennas: the feed point can go anywhere along the slot, the slot width sets the bandwidth, and the slot can lie level (vertical signal, for FM) or upright. Checked against the satellite dish slot in QST, March 2016.
- Lessons: build a J-pole, a J-pole from your own material (measuring the line with a ruler or a NanoVNA), and cut a slot antenna.
- The SWR graph shows under the meters on the right again whenever the middle panel is on the Smith chart or the radiation pattern, so both can be watched together. The "SWR graph" tab still shows it large in the middle.

## 2026-12-24

- The SWR-across-frequency graph moved from the "SWR at radio" tab to the middle panel, as its own "SWR graph" tab between the Smith chart and the radiation pattern. Lesson steps about the dip open it.
- Custom bent wire: the solver now uses overlapping triangles of current instead of pulses. Bent wires were reading several percent high in frequency (about 5% for a right-angle bend); straight wires are unchanged to within a fraction of a percent.
- Lesson: design a bent wire (draw it, bend it, trim it, ground, feed and transformer, the QEX two-wire design, matching the model to a measurement).
- Custom bent wire: draw a wire point by point and the page solves for its currents (method of moments), giving impedance, SWR, pattern and gain over real ground, with a transformer set by turns, leakage, winding capacitance and core loss. Shows the current along the wire. Includes the two-wire 80 m end-fed from QEX Nov/Dec 2026 as a ready-made shape.
- Lessons: a Play button presses a step's preset buttons in turn, so you can watch what each value changes.
- Cleanup with no change to results: each antenna type's special cases now sit on its own table entry, the three longest drawing functions are split into named pieces, and dead code is gone.
- Dragging the height slider with a sloping end-fed wire or an inverted V is two to four times faster.
- Tests for the whole page (`test/browser/run.mjs`), run on every push together with the maths tests.
- Favicon and page description.
- Share link: a "Share" button gives a link that carries the whole design, with a Copy button.
- Magnetic loop antenna type, with tuning capacitor, capacitor voltage and efficiency.
- End-fed wires: separate feed point height, so a sloping wire can be drawn.
- Lessons menu under "?" with five lessons: dipole, loading coil, end-fed placement, coax loss, gain.
- "Step by step" and "Expert" switch in the header.
- Formula popups: click a marked result or an ⓘ line to see how it is worked out.
- Camera mark on the side view for the angle the top view shows.
- Fixed: the SWR graph could fail when an antenna's model range ended inside the graph window.

## 2026-12-23

- First public version: Smith chart, coax, SWR graph, tuner values, radiation patterns and gain.
- Patterns for every other ticked band are drawn as outlines over the working band.
- Dual-band 2 m and 70 cm mobile whip with a phasing coil.
- The multi-band length solve is offered for the ground plane vertical.
