// The words of every lesson step, so they can be edited without touching the code.
// Each lesson is a list of  'Step title': 'text'  pairs. The title must match the step's title in lessons.js exactly:
// to reword a title, change it in both files. Text is plain: no HTML. Break a long text into pieces joined with +,
// one sentence to a line, and keep the space at the end of each piece. Write an apostrophe as \' .
// The buttons under a step and the live line that quotes the page's numbers are set in lessons.js.
const LESSON_TEXT = {
  // ---- Step-by-step mode
  guide: {
    'Pick your band':
      'Everything here depends on frequency, so start with the band you want to work. ' +
      'Click a band, or type an exact frequency.',
    'Describe your antenna':
      'Choose the type you own and set its length. ' +
      'The orange dot on the chart is your antenna. ' +
      'Dead centre is a perfect match for the coax, and anywhere on the horizontal line means resonant. ' +
      'Move the length slider and watch the dot.',
    'Add your coax':
      'Choose your cable and set how long it is. ' +
      'The blue dot is what your radio sees at the other end. ' +
      'Slide the length: the blue dot goes round the dashed circle but never gets closer to the centre, so the first SWR meter hardly moves. ' +
      'Only changing the antenna moves it.',
    'See what to change':
      'The "What to change" list puts your options in order: fix the antenna itself first, fall back on a tuner if you cannot, and why changing the coax length is not a fix. ' +
      'Click the antenna fix to apply it and watch the dots move. ' +
      'You can also change the lengths by hand.',
    'Or let a tuner do it':
      'If you cannot fix the antenna, a tuner at the radio makes the radio happy. ' +
      'The purple dotted line on the chart is the tuner pulling the blue dot to the centre with one coil and one capacitor, and those are the values an autotuner shows you. ' +
      'The tuner does not change the antenna or the SWR on the coax, so long or lossy coax still wastes power. ' +
      'Try a longer or thinner cable and watch the watts.',
  },
  // ---- Cut a half-wave dipole
  dipole: {
    'Pick the frequency you want':
      'A half-wave dipole is two equal wires fed in the middle with coax. ' +
      'Cut to the right length it needs no coil, no tuner and no matching parts. ' +
      'Start by choosing the frequency you want it to work best on.',
    'Cut it too long on purpose':
      'The formula is only an estimate: wire thickness, insulation and height above ground all shift it. ' +
      'You can always take wire off but you cannot easily put it back, so add about 5% and cut both legs the same. ' +
      'The orange dot is this too-long antenna. ' +
      'It sits above the centre line, which means inductive, and for a dipole inductive means too long.',
    'Find where it is really tuned':
      'Hang it where it will live and connect an antenna analyzer or NanoVNA. ' +
      'No analyzer? ' +
      'Step your radio across the band on low power and note the SWR. ' +
      'Look for the frequency where the SWR is lowest. ' +
      'If that dip is below the frequency you want, the antenna is too long; if it is above, too short. ' +
      'A single SWR reading cannot tell you which way to go, but the dip can.',
    'Trim a little at a time':
      'Shorten both ends by the same amount, then measure again. ' +
      'Fold the ends back and twist them instead of cutting until you are sure. ' +
      'Shortcut: new length = current length × dip frequency ÷ wanted frequency. ' +
      'Use the buttons and watch the orange dot drop onto the centre line.',
    'Connect the coax and you are done':
      'A resonant dipole is about 70 Ω, so on 50 Ω coax the SWR is about 1.4 : 1. ' +
      'That is a good match as it is, which is why no coil or tuner is needed. ' +
      'Because the antenna is resonant and close to the coax impedance, the coax length hardly matters: slide it and see. ' +
      'Use whatever length reaches. ' +
      'Mounting the dipole lower, or as an inverted V, pulls it closer to 50 Ω and shifts the tuning a little, so check it once more at its final height.',
  },
  // ---- Size a loading coil
  coil: {
    'Pick the band for your whip':
      'A whip much shorter than a quarter wave cannot tune itself: it looks like a small capacitor. ' +
      'A loading coil cancels that, and this lesson works out how big the coil must be. ' +
      'Start with the band you want the whip to work on.',
    'Set the whip length and choose the coil':
      'Enter how long your whip is, base to tip, not counting the coil. ' +
      'Then choose the coil that tunes that length: the orange dot drops onto the centre line of the chart, which means resonant. ' +
      'Try a shorter and a longer whip and watch the coil size change: the shorter the whip, the bigger the coil.',
    'See what the coil costs you':
      'No coil is perfect. ' +
      'Its quality is called Q: a thin coil on a small form might be 50, a big air-wound coil 300 or more. ' +
      'The coil\'s loss and the loss in the mount and ground share the power with the antenna. ' +
      'Slide "Coil Q" and "Ground and mount loss" under the antenna controls and watch how much of your power is actually radiated.',
    'Check how narrow it is':
      'A short whip with a big coil only covers a small slice of the band before the SWR climbs. ' +
      'The SWR graph shows that slice: the green markers are where the SWR passes 2 : 1. ' +
      'A longer whip (smaller coil) covers more. ' +
      'A higher Q covers less but puts out more signal. ' +
      'Outside the slice you retune: a tap on the coil, a longer or shorter tip, or a tuner.',
    'Wind the coil':
      'For a single-layer coil, Wheeler\'s formula gives the inductance: µH = (d × n)² ÷ (18 × d + 40 × l), with d the coil diameter and l its length in inches, and n the number of turns. ' +
      'Wind a few turns more than the answer, then remove turns or move a tap until the SWR dip lands on your frequency. ' +
      'More turns moves the dip lower in frequency.',
  },
  // ---- Place an end-fed half-wave
  efhw: {
    'Pick the lowest band you want':
      'An end-fed half-wave is one wire, half a wavelength long on its lowest band, fed at one end through a 49 : 1 transformer. ' +
      'The same wire also works on the bands at 2, 4 and more times that frequency, which is why it is popular. ' +
      'Start with the lowest band you want.',
    'Cut one length for all your bands':
      'Tick the higher bands you also want, then let the page find the one wire length that suits them best. ' +
      'The harmonics of a real wire never line up exactly, so this is a compromise, and the transformer box usually has a small part inside to help.',
    'Height decides where the signal goes':
      'The middle panel now shows the radiation pattern. ' +
      'A level wire lower than about a quarter wave sends most of its signal straight up, which is good for contacts within a few hundred miles. ' +
      'Around half a wave up, the signal leaves at a low angle, which is what long distance needs. ' +
      'Slide "Far end height" under the antenna controls, or use the buttons.',
    'Feed point high or low':
      'Few people can hang the whole wire level. ' +
      'The two usual ways are a low feed point at the house with the wire sloping up to a tree, or a high feed point on a mast or balcony with the wire sloping down. ' +
      'Set "Feed point height" and "Far end height" to match your place, and compare the patterns. ' +
      'A slope fills in the dips off the ends of the wire.',
    'Check the other bands':
      'The outlines on the plots are the other bands you ticked, on the same wire at the same height. ' +
      'On a higher band the wire is more wavelengths long and more wavelengths up, so the pattern breaks into more lobes at lower angles. ' +
      'Click a band to make it the filled shape. ' +
      'If one band matters most, set the heights for that band.',
    'Connect the coax':
      'The transformer brings the wire close to 50 Ω on each band, so the coax length does not need to be anything special: slide it and see. ' +
      'One real-world point the page does not model: the outside of the coax acts as the other half of this antenna, so use at least 25 ft of it or add a short counterpoise wire, and a choke near the radio keeps signal out of the shack.',
  },
  // ---- Work out coax loss
  coax: {
    'Start with a good antenna':
      'Coax turns part of your power into heat. ' +
      'How much depends on the cable, its length, the frequency, and how well the antenna is matched. ' +
      'This lesson starts with a resonant dipole, so at first only the cable matters. ' +
      'Pick the band you use.',
    'Your cable and its length':
      'Choose the cable you have and set how long it is. ' +
      '"Coax loss" and "Reaches antenna" under the chart are the answer. ' +
      'As a guide, 1 dB means about 20% of the power is gone, and 3 dB means half. ' +
      'Thicker cable loses less.',
    'A poor match makes it worse':
      'The loss so far assumed a matched antenna. ' +
      'When the antenna is off, part of the power bounces back and forth along the coax and is charged the cable\'s loss on every trip. ' +
      'Make the dipole too long and compare "Reaches antenna" with before. ' +
      'On short, good coax the extra loss is small; on long, thin coax it adds up.',
    'Loss hides a bad antenna':
      'Lossy coax weakens the reflected power on its way back, so the SWR at the radio looks better than the SWR at the antenna. ' +
      'A good reading in the shack on a long thin cable does not prove the antenna is good. ' +
      'The dipole here is still 20% too long. ' +
      'Lengthen the coax and watch the two SWR figures drift apart.',
    'Higher bands lose more':
      'The same cable loses more as the frequency goes up. ' +
      'A run that is fine on 40 m can waste most of your power on 70 cm, which is why VHF and UHF stations use thick, low-loss cable and keep it short. ' +
      'Try other bands with the same cable and length.',
    'Measure your own coax':
      'Catalogue figures are for new cable; old or wet cable is worse. ' +
      'To measure yours, disconnect the antenna so the far end is open, and read the return loss at the radio end with an analyzer. ' +
      'With nothing connected, everything comes back, having gone through the cable twice. ' +
      'So the cable loss is half the return loss. ' +
      'If that is well above the catalogue figure, replace the cable.',
  },
  // ---- Get the most gain
  gain: {
    'What gain is':
      'An antenna cannot make power. ' +
      'Gain means squeezing the power you have into fewer directions, so more of it goes where you want. ' +
      'It is given in dBi (against power spread evenly everywhere) or dBd (against a dipole): 3 dB is double the power, 6 dB is four times. ' +
      'This lesson starts with a plain dipole. ' +
      'Pick your band.',
    'Height is the cheapest gain':
      'The ground reflects your signal. ' +
      'At the right height the reflection adds to the direct signal and can give up to 6 dB, and it also sets the angle the signal leaves at. ' +
      'Try the heights and watch both the gain and the angle. ' +
      'For long distance, the angle matters as much as the gain figure.',
    'Gain only helps where it points':
      'The gain figure is for the strongest direction only. ' +
      'The top view shows the signal at one angle above the horizon, marked by the camera on the side view. ' +
      'Set it to 10° to see what you send toward far-away stations, and note which compass directions are weak. ' +
      'A wire\'s strongest directions are at right angles to it, so turn the wire to face where you want to talk.',
    'Add elements for real gain':
      'A Yagi puts extra elements in front of and behind the fed one, so the signal goes one way instead of two. ' +
      'Each time you double the number of elements you gain roughly 2 to 3 dB, and the beam gets narrower, so it has to be aimed. ' +
      'Try different numbers of elements.',
    'Do not give it back in the coax':
      'Every dB lost before the antenna comes straight off the gain. ' +
      'Loss in the coax, in a loading coil or in a poor ground all count the same. ' +
      'Compare cables and lengths: a few dB of coax loss can cancel the gain of a bigger antenna.',
  },
  // ---- Build a J-pole
  jpole: {
    'What a J-pole is':
      'A J-pole is a half-wave radiator standing on top of a quarter-wave matching stub; together they look like the letter J. ' +
      'The end of a half wave is a very high impedance, a thousand ohms or more. ' +
      'The stub, two parallel conductors shorted together at the bottom, steps that down, and the coax connects a little way up from the short. ' +
      'It needs no radials, which is why it is a favourite home-built antenna for 2 m. ' +
      'This lesson uses 2 m; pick another band if you like.',
    'Slide the tap to set the match':
      'At the shorted bottom of the stub the impedance is zero, and at its open top it is very high. ' +
      'Somewhere between is 50 Ω. ' +
      'Moving the coax connection up raises the resistance the coax sees; moving it down lowers it. ' +
      'On a copper pipe J-pole you slide two hose clamps until the SWR is lowest, then solder. ' +
      'Centre wire goes to one element and braid to the other.',
    'The long element sets the frequency':
      'The part of the long element above the stub is the half wave that radiates. ' +
      'Too long and the SWR dip sits low in frequency; too short and it sits high, the same as any antenna. ' +
      'Cut it a little long and trim the top until the dip lands on your frequency, the dotted line on the graph.',
    'The stub is part of the tuning':
      'The stub is close to a quarter wave long, and its length tunes the antenna just as the radiator does: get it wrong and the dip moves off your frequency. ' +
      'The stub is a transmission line, so its quarter wave is shortened by its velocity factor: a little for air-spaced pipe, more for ladder line. ' +
      'The buttons change the stub and leave the radiating part alone.',
    'Copper pipe or ladder line':
      'The same antenna can be soldered from 1/2 in copper pipe for the roof, or cut from 450 Ω ladder line and rolled up in a pocket. ' +
      'Ladder line is slower than pipe (velocity factor about 0.9), so its stub is shorter. ' +
      'Its thin wire has a higher impedance at the end, so the tap sits lower. ' +
      'Compare the two SWR dips.',
    'Get it up high, and choke the coax':
      'A J-pole sends the same signal in every direction, strongest toward the horizon, like any upright half wave. ' +
      'On VHF, height is what buys range: the gain figure hardly changes, but the antenna sees over more of what is in the way. ' +
      'Two things the pattern here does not show: the coax tends to carry current on the outside of its braid, which tilts the signal upward, so add a choke just below the feed point (a few turns of the coax or some ferrite beads). ' +
      'And clamp a metal mast only below the shorted bottom, never alongside the stub.',
  },
  // ---- A J-pole from your own material
  jmat: {
    'Three things describe the material':
      'The two ready-made J-poles are copper pipe and ladder line, but you can build one from whatever you have. ' +
      'The page needs three things, and none of them is the metal: copper, aluminium or silver of the same size behave the same. ' +
      'First, how thick the conductor is, set under "Made from". ' +
      'Second, the impedance of the stub: its two parallel conductors are a transmission line, and the impedance comes from their thickness, their spacing and the insulation between them. ' +
      'Third, the stub\'s velocity factor: how much the insulation slows the signal. ' +
      'The fold-out "Work these two out for your own material", now open under the antenna settings, works out the last two.',
    'Bare conductors: a ruler is enough':
      'For bare pipe, rod or wire with only air between, measure the diameter of one conductor and the distance between the two, centre to centre. ' +
      'That gives the impedance, and the velocity factor is about 0.97. ' +
      'Wider spacing or thinner conductors raise the impedance. ' +
      'Each button types a pair of sizes into the calculator, uses the answer, and works out the J-pole for it.',
    'Insulated line: cut a test piece':
      'Insulation changes both numbers, so for twin lead, ladder line or zip cord, measure a sample with a NanoVNA. ' +
      'Cut about 3 ft (1 m) of the line and measure its length exactly. ' +
      'Calibrate the NanoVNA (open, short, load) on CH0 from 1 to 300 MHz with the short clip leads you will use, so the leads are calibrated out. ' +
      'Clip one conductor to the centre pin and the other to the outer shell, and hang the piece straight and clear of metal. ' +
      'Keep the NanoVNA on its battery and away from your hand: parallel line is balanced and the NanoVNA is not, but for a short piece in the clear the error is small.',
    'Find the dip: that is the velocity factor':
      'Leave the far end of the test piece open and show the Smith chart, or the R and X traces. ' +
      'From the lowest frequency the trace runs round the bottom (negative X) half of the chart. ' +
      'Move the marker to the first place it crosses the centre line at the left edge, where R is close to zero and X goes from negative to positive. ' +
      'There the piece is exactly a quarter wave long, so the frequency and the length give the velocity factor: 4 × length in metres × MHz ÷ 299.8. ' +
      'The buttons type in readings you might get from three kinds of line.',
    'Open, then shorted: that is the impedance':
      'Move the marker to half the dip frequency, where the piece is an eighth of a wave long. ' +
      'Read the reactance (the X, or the number after j) with the far end open: it is negative. ' +
      'Twist the far end together and read it again at the same frequency: it is positive. ' +
      'Multiply the two, drop the sign, take the square root, and that is the impedance of the line. ' +
      'At half the dip frequency the two readings should be about the same size, each close to the answer, which tells you the measurement is sound. ' +
      'If both come out negative you are above the dip: go lower. ' +
      'Some NanoVNA firmware also has a cable measurement (MEASURE, then CABLE) that shows the impedance directly.',
    'Work out the sizes, cut long, trim':
      'With the conductor, the impedance and the velocity factor set, "Work out the sizes for it" gives the short element, the feed point and the long element for your band. ' +
      'This step has already done that for the material set now; the first two buttons do it for ladder line and twin lead. ' +
      'For a material the page was not fitted to, treat these as a starting point. ' +
      'Cut the long element a few percent long, measure the SWR dip with the NanoVNA, and trim the top until the dip sits on your frequency. ' +
      'Then slide the feed point up or down for the lowest SWR, as in the J-pole lesson.',
  },
  // ---- Cut a slot antenna
  slot: {
    'A slot is a dipole turned inside out':
      'Cut a narrow slot half a wavelength long in a sheet of metal and it radiates like a dipole of the same size, with two things swapped. ' +
      'The impedance is turned upside down: a dipole is about 72 Ω in the middle, and a slot is about 500 Ω there. ' +
      'And the signal is turned a quarter turn: a slot lying level sends an upright (vertical) signal. ' +
      'Slots suit VHF and UHF, where a sheet of metal half a wavelength across is easy to find. ' +
      'This lesson uses 2 m.',
    'Feed it near one end':
      'The coax goes straight across the slot: braid to one edge, centre wire to the edge opposite. ' +
      'In the middle that is about 500 Ω, far too high for coax. ' +
      'The ends of the slot are a dead short, so the impedance falls as the feed moves toward an end, and reaches 50 Ω about a tenth of the way along. ' +
      'The spot is not fussy. ' +
      'Add a choke on the coax (a few turns of the coax itself) to keep the outside of the braid out of it.',
    'Cut it long, then tape it shorter':
      'You cannot put metal back, so cut the slot a little long, which tunes it low, and shorten it by covering one end with aluminium tape. ' +
      'A patch about 1.5 in square couples well enough that the paint can stay on. ' +
      'On the Smith chart a slot reads backwards from a wire: too long is capacitive, too short inductive. ' +
      'The SWR dip still moves the usual way, lower in frequency as the slot gets longer.',
    'The width sets how much band it covers':
      'A wider slot covers more band, the way a fatter wire does for a dipole. ' +
      'On 2 m even a single saw cut covers the whole band with room to spare, so a slot can be almost invisible. ' +
      'The green markers on the graph show where the SWR passes 2 : 1.',
    'Which way it lies sets the polarisation':
      'FM repeaters and handhelds use upright (vertical) signals; SSB and weak-signal work on VHF uses level (horizontal) ones. ' +
      'A slot is polarised across its narrow dimension, so a slot lying level is vertical and suits repeaters. ' +
      'It sends its signal out of both faces of the sheet and nothing off the ends of the slot, so face the sheet toward the stations you want. ' +
      '"Strength along the sheet" is how much gets round the edges of the metal: less for a bigger sheet.',
    'A real one: the slot hidden in a satellite dish':
      'From QST, March 2016 (W6NBC): a 2 m antenna hidden in a 22 by 32 in satellite TV dish. ' +
      'The slot is one jigsaw cut 39 in long, level across the dish with the last 7.5 in drooping at each end to fit, which costs about 0.2 dB. ' +
      'The coax connects 4.5 in from one end (anywhere from 3 to 6 in worked) through six turns of coax as a choke. ' +
      'Measured: under 1.5 : 1 across all of 2 m. ' +
      'The dish is smaller than the textbook sheet and it still worked. ' +
      'This page treats the slot as straight and the sheet as large.',
  },
  // ---- Design a bent wire
  wire: {
    'Draw the wire you can actually hang':
      'Most antenna formulas assume a straight wire in clear space. ' +
      'Yours has to fit between a house and a tree. ' +
      'Here the wire is a list of points: how far along your lot (x), how far across (y), and how high. ' +
      'The page works out the current at every point along that wire, so the shape, the height and the ground all count. ' +
      'The lesson starts with a level half-wave dipole for your band. ' +
      'Try the other starting shapes, then change a number in the table and watch the drawing follow.',
    'Bend it to fit the lot':
      'A wire does not have to be straight. ' +
      'The middle carries the most current and does most of the work, so keep that part high and in the clear, and let the ends bend or hang. ' +
      'Bending changes the feed resistance and moves the SWR dip a little, which is why it gets trimmed afterwards. ' +
      'Each button uses the same length of wire in a different shape. ' +
      'The strip under the drawing shows the current along the wire.',
    'Trim each side':
      'Longer wire moves the SWR dip down in frequency; shorter wire moves it up. ' +
      'A 1% change in length moves the dip about 1%. ' +
      'Under the table, "Wire each side of the feed" lengthens or shortens the last straight section on that side, which is what you do with wire cutters. ' +
      'Use the buttons until the dip sits on your frequency, the dotted line on the graph.',
    'Height and ground are part of the antenna':
      'The ground under a wire reflects its signal and also soaks some of it up. ' +
      'A low wire over poor soil can lose half its power before it leaves the garden, and its feed resistance changes too. ' +
      'Try the grounds, and change the heights in the table. ' +
      'Watch three things: the gain, the share of power radiated, and the angle the signal leaves at.',
    'Move the feed and add a transformer':
      'Fed in the middle, a half-wave wire is near 70 Ω and needs no transformer. ' +
      'Fed near one end it is a few thousand ohms, so a transformer steps it down: "Transformer turns" of 2 : 14 is the usual 49 : 1 end-fed box. ' +
      'The short wire on the other side of the feed is the counterpoise. ' +
      'The feed is the dot on the drawing; the "feed" column in the table moves it.',
    'A published design: two wires for all of 80 m':
      'From QEX, Nov/Dec 2026 (W6MSD): an end-fed half-wave whose short counterpoise is replaced by a second half-wave wire, cut a little short. ' +
      'Across 3.5 to 4.0 MHz one wire\'s impedance falls as the other\'s rises, so their sum, which is what the 2 : 13 transformer sees, stays nearly level and the SWR stays low across the whole band. ' +
      'Step through the band and watch the current strip under the drawing: the work moves from the long wire to the short one.',
    'Match the model to what you measure':
      'A model only knows what you tell it. ' +
      'Trees, a roof and gutters make real wire act longer and lossier than clean wire in the open, and a real transformer has leakage inductance, winding capacitance and core loss, all under "Transformer and loss details". ' +
      'Measure your antenna, then adjust lengths and losses here until the curves agree. ' +
      'After that the model is a good guide to what a change will do. ' +
      'The article\'s short wire measured as if it were about 112 ft, not its 100 ft.',
  },
};
