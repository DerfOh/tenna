# Working on tenna

The page is plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser to try a change.

## Where things are

`index.html` lists the scripts in `js/` in the order they load. They are ordinary scripts that share one scope: a
`const` or function at the top of one file can be used in every file loaded after it, and inside any function. A new
file needs a `<script src="js/...">` line in `index.html`, before `js/start.js`.

## Change the words of a lesson

Edit `js/lesson-text.js`. Each step is a title and its text. To reword a title, change it in `js/lessons.js` as well:
the two are matched by title, and the tests fail if they drift apart.

## Add a lesson

1. In `js/lessons.js`, add a list of steps like the others. Each step has `t` (title) and usually:
   - `grp`: which control tabs to show (`'band'`, `'ant'`, `'coax'`)
   - `enter`: set-up to run when the step opens. Put the page in a known state here, since the reader may have
     pressed any button on the step before.
   - `acts`: buttons, as `[label, function]` pairs. Two or more get a Play button unless the step has `noPlay`.
   - `live`: a function returning a sentence built from the page's present numbers
   - `spot`, `pat`, `sw`: point at a panel, show the radiation pattern, or show the SWR graph
2. Add it to `GUIDES` and `LESSON_NAMES` at the end of the lessons.
3. Add its words to `js/lesson-text.js`, and a menu button with `data-l="..."` in `index.html`.

## Add an antenna type

1. Add a row to `LOADS` in `js/antennas.js`. The fields are described above the table: name, model `m`, typical
   length `d` in wavelengths, the pattern kind `pat`, the note, and so on.
2. If it needs new maths, add a branch to `antennaZ` in `js/math.js` and a test in `test/math.test.mjs`.
3. If it has settings of its own, add a row in `index.html`, show it in `patControls` (`js/pattern.js`), and pass the
   setting into the model in `antM` (`js/antennas.js`).

## Before pushing

```
npm install        # once: adds the formatter
npm run format     # tidy the code
npm test           # maths, then the whole page in headless Chrome
npm run check      # files and formatting
```

The browser test compares what the page shows with `test/browser/snapshot.txt`. If a change is meant to alter results,
run `npm run test:update` and read the diff of the snapshot before committing it. GitHub runs the same checks on every
push.
