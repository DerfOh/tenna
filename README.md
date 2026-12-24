# tenna

An interactive page for trying out antennas: pick a band, an antenna type and its length, and a cable, and see on a Smith chart what the radio would see.

- The chart shows the antenna (orange) and what the radio sees through the coax (blue). The green and amber zones are where a 50 Ω radio sees SWR up to 1.5 and 3.
- The right-hand side shows the SWR, an SWR-against-frequency graph with its 2 : 1 edges, every band at once, what a tuner at the radio would do, and what to change to make the antenna resonant.
- The antenna keeps the length you set when you change band, so one real antenna can be checked on every band.
- "Made from" sets the wire or tubing thickness, and whether the wire is insulated.
- Loaded whips keep the coil they were chosen with. Coil Q and ground loss are adjustable.
- The pattern view shows a side and top view of the radiation pattern for wire antennas and verticals at a chosen height.
- "Step by step" mode walks through the controls one at a time, and "Lesson: cut a dipole" walks through trimming a half-wave dipole.

Everything is in `index.html`: no build step and no dependencies. Open the file in a browser, or serve the folder with GitHub Pages.

## What the models leave out

- Antennas are worked out in free space. Height above ground, sag and nearby objects shift a real antenna by a few percent, and height does not change the impedance here.
- End-fed and off-centre-fed wires, the double bazooka, loops, slots and Yagi elements are rule-of-thumb models: good for which bands work and roughly how well, not for exact cut lengths.
- Near a full wavelength the figures are the right size (thousands of ohms) but not exact.
- Transformers, baluns and tuners are treated as loss-free. The pattern assumes perfect ground.
- Cable loss figures are typical catalogue values.

## Tests

```
node test/math.test.mjs
```

Checks the math block in `index.html` against textbook cases (quarter-wave inversion, half-wave repeat, stubs, loss, antenna models).
