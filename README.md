# keytrainer

**Live: https://keytrainer.iuri.io**

MIDI piano practice: jazz voicings and shredding.

The app has its own voice, so it makes sound on its own without a synth or a DAW open: a **lead** (warm, deliberately capped in brightness — it plays under an exercise for a long stretch) and a **piano** (struck partials with separate decays, damper on the sustain pedal). Both are synthesized, nothing is downloaded. Pick one — or **off**, to let your own module make the sound — next to `sound` in the header.

On a phone, **[keytrainer pocket](https://keytrainer.iuri.io/pocket/)** drills the same theory away from the piano, a few minutes a day — see [Pocket](#pocket) below.

To run locally:

```bash
npm install && npm run dev
```

Open it in **Chrome or Edge** (the Web MIDI API does not exist in Firefox/Safari) and grant MIDI access.

- **Visualizer** — play anything and it shows the keyboard, the staff, the chord name, the intervals, and recognizes which voicing it is.
- **Drills** — picked at the top of the sidebar: intervals and seventh chords against a two-second clock, the 2-5-1 through all 12 keys, the voicing drill (pick a voicing and a quality, and it asks for the chord in all 12 keys, validating note by note, in whatever octave you play it; a lone left-hand root may sit lower still), and three improvisation drills over a band.
- **Shred** — speed exercises against a metronome, from beginner to advanced, with the BPM climbing gradually.

The sustain pedal counts: a note released with the pedal down stays part of the chord, just like on a piano. To change chord, lift the pedal.

The 10 voicings live in [`src/voicings.ts`](src/voicings.ts), written as degrees (`"3'"` = the third one octave up). To fix or add a voicing, edit only that table.

## Drills

The first three follow the order of a jazz piano lesson: count intervals, build the seventh chords, then run the 2-5-1 through every key. They live in [`src/drills/`](src/drills/).

- **Intervals in 2s** — "minor 7th above F♯": play the note, any octave. The clock stops on the first note.
- **7th chord ladder** — a chord symbol, root position, any octave; the clock stops when the last note lands. The drill picks the chords itself, climbing a ladder (below).
- **2-5-1 in 12 keys** — major or minor, in close position, shells or rootless voicings. The keys follow the lesson's walk: the one turns minor and becomes the two of the next key, and after six keys the two starts a half step up for the other six. Every chord is checked note for note, so the voice leading is part of the answer; the octave is yours to pick.

Both speed drills build up **five questions at a time**, like a flashcard deck with spaced repetition ([`src/drills/focus.ts`](src/drills/focus.ts)):

- The first five are five different things over one root — the major and minor 3rd, 5th, and minor and major 7th above C, i.e. the chord tones of C — then the same from F, G, D… The extensions (9th, 11th, ♯11) come after every chord tone from every root, and the rest (♭9, 13th, ♭13) last.
- Every answer under two seconds moves a question up a step and pushes its next showing further away: 20 seconds, a minute, then 5 minutes, half an hour, a day, 3 days, a week, three weeks.
- After three fast answers — the last one at least a minute after the second — the question is **known**: it leaves the focus, a new one comes in, and it only returns for review.
- A miss starts the question over and brings it back within seconds; a right but slow answer sends it back into learning.
- The sidebar shows what is in focus with its steps, and the panel next to the chord card is the map of every question: empty, faded while it is being learned, solid once known.

Only the first answer to a question is recorded, and an answer that takes more than ten seconds is treated as you having stepped away, not as slow. In the interval drill, `practice → everything, random` switches the build-up off and runs through everything switched on in random order, with a miss or a slow answer coming back a few questions later.

The **7th chord ladder** has no switches: it climbs on its own ([`src/drills/ladder.ts`](src/drills/ladder.ts)).

- One chord type at a time — major 7, minor 7, dominant 7, ø, °7, m(maj7), 6, m6, 7♯5 — and the next only opens once all twelve of the last are learned. A level-up says so.
- Inside a type, the twelve roots go from the easiest to play to the hardest: every black key in the chord counts, and a black root counts half again. Major 7 opens on Cmaj7 and Fmaj7 (all white) and ends on Bmaj7 and F♯maj7; minor 7 opens on Dm7, Am7, Em7.
- It never moves on before the right chord is played, however long that takes; only an answer inside two seconds is a step toward learned, and after two seconds the strip says so (*no rush · play it right*) instead of looking like time ran out.
- Every six chords or so a learned one is thrown back in, unannounced on the keys but tagged *throwback* on screen: fast, and nothing changes; slow or wrong, and it goes back to be learned again.
- The strip shows the level, the type's twelve chords as pips, the fast answers in a row, and a moment when a chord is learned. The progress is the same store the drill always used, so what was known before is still known.

In the 2-5-1, a **clean lap** is all 12 keys with the notes hidden and no wrong chord; three in a row is the bar for moving on. The shapes are a table in [`src/drills/twoFiveOne.ts`](src/drills/twoFiveOne.ts), written as semitones from the two chord's root so the voice leading is visible in the numbers. To fix or add a shape, edit only that table.

### Solo over the band

Three improvisation drills, each for one thing a solo needs: thinking fast enough, knowing where the harmony is, and tying one phrase to the next. They run over the accompaniment's band, playing changes you pick in the key and at the tempo you set. Start the band and play; it judges the line, not the left hand (**solo is** sets the lowest note that counts, so you can comp underneath).

- **never stop** — solo without stopping, in swung eighths, then in triplets. What you play does not matter; a silence longer than two and a half notes of the subdivision is a stop (a quarter note among eighths passes). It counts the bars you kept going, and the strip shows the silence running out.
- **land on a guide tone** — play a phrase, pause, play another: each has to end on the third or the seventh of the chord it lands on (or, for the adventurous, the natural ninth). A note just ahead of a change may land on the chord that is coming. The chart writes both guide tones under every chord, laid out as the two lines they make, and the keys show them for the chord sounding; switch that off to do it from memory.
- **repeat and change** — play a phrase, then play it again with one thing changed. The answer names what changed: a note, a transposition, the rhythm, the speed, the beat it starts on, backwards, upside down, notes added or left out. The same phrase unchanged does not count, and neither does a new phrase before the last one came back. `change it` sets how many times a phrase returns before a new one.

A phrase is three notes or more, closed by a beat of silence (two beats without a new note if you hold the last one or the pedal).

The changes are a table in [`src/drills/improv.ts`](src/drills/improv.ts), written in numerals four bars a line: the major and the minor 2-5-1, the major into its relative minor (eight bars falling in fifths), the 2-5-1 through all 12 keys on the 2-5-1 drill's walk, a 1-6-2-5 turnaround with two chords a bar, and a jazz blues. To add a progression, add it to that table. The band plays a written chart in sevenths or with extensions, never with substitutions: what is on the chart is what you are aiming at.

### Without looking

Two switches under the drill picker, for practising with your eyes on the keys:

- **say the question** — the browser's own English voice says it: "F-sharp minor seven", "minor seventh above D-flat", each chord of the 2-5-1. In the timed drills the two seconds start when the voice has finished. It only ever says the question, and only with an English voice: a machine without one stays silent.
- **sound for right and wrong** — a light two-note chime for an answer on the clock, a single note for right but slow, a soft low step down for wrong.

The wording lives in [`src/drills/say.ts`](src/drills/say.ts) and the sounds in [`src/drills/cues.ts`](src/drills/cues.ts). After a reload the voice needs one click or computer key before it may speak; a MIDI key alone does not count as a gesture for the browser.

## Shred

17 exercises across 5 levels — pure technique, prog (ELP/Dream Theater), guitar licks and bebop — in [`src/shred/exercises.ts`](src/shred/exercises.ts). Same idea as the voicings: each exercise is the SHAPE of the figure, and it comes out in all 12 keys and in any subdivision. To add an exercise, edit only that table.

A rep passes when the notes come out right in order **and** the spacing between onsets is even (coefficient of variation below the level limit), at the requested tempo ±3%. Evenness matters more than sticking to the click: sloppy shred is almost always right on average and wrong in the detail. Two clean reps raise the BPM; two failures bring it down.

Since the expected figure is known note by note, the app accumulates the deviation **per note** and points out which one you fumble — usually the one right after the thumb crossing.

On being permissive at note entry, which is where it is easy to misjudge the player:

- The error budget has a **floor of 1**. On a 17-note rep, 3% rounded would give zero, and demanding a perfect performance is not practice.
- After two consecutive unmatched onsets, the alignment **widens its search** and finds the line again. Without it, slipping and skipping more than 3 notes froze the cursor and turned all the rest of the rep into "extra".
- The grace at the edges of a rep is a **fraction of a beat, not fixed milliseconds** — at 80 BPM a beat is 750ms, and a fixed 120ms grace discarded notes that landed in the right place.
- A rep you did not play (adjusting the keyboard, reading the screen) does not count as a failure and **does not lower the BPM**.
- The boundary between reps sits **halfway between the last onset of one and the first of the next**, at most a quarter beat out. The exercise loops, so the next rep's first note lands exactly on the end of this one; a trailing grace swallowed it — counted extra here and, since the window is also what gets discarded, missing over there. Two guaranteed errors a rep, which is more than the entire budget of a short exercise: the broken triad has 12 notes and a budget of 1, so playing it perfectly failed every rep after the first.
- An exercise that climbs comes back down. Before, the ones that only climbed teleported two octaves at the end of the rep — impossible to play in a loop. The descent is the **mirror around the top**, not the figure played backwards: for a symmetric shape it comes to the same thing, but for an asymmetric figure (Hanon) the mirror is the real descending form.
- If the notes that were missing and the ones that were extra are the same figure shifted, it tells you: *"you played the whole thing 1 octave down"*. It is the most common mistake and the most confusing one when it shows up as raw error.

If the notes land systematically far from the click, adjust **latency** under *Keyboard and input* until the `grid` number in the verdict drops. A constant offset affects neither evenness nor passing — it only changes where the note appears against the grid and in the piano roll.

The falling notes carry the **finger number**, coloured by hand (right in blue, left in grey), with a toggle under *Keyboard and input*. Where the fingering is genuinely standard it is written down; where it depends on which hand arrives at the note or on the key — hand-to-hand octaves, toccata, ostinato, bebop enclosure — there is no number, and the exercise note says why. A wrong number gets in the way more than no number at all.

The left hand has a list of its own when its shape differs: in C major the right hand does `1 2 3 1 2 3 4` and the left `1 4 3 2 1 3 2`. Neither follows from the other by formula, so where the left hand list does not exist it stays without a number instead of inheriting the right hand's.

**Listen** plays the exercise on a synthesized piano, at the tempo you picked, with the piano roll moving along — it is there to memorize the figure before trying it. It is an oscillator with an exponential decay, not a sampled piano: what matters is audible pitch and rhythm.

The **guide** checkbox makes that same piano play *during* the exercise, rep after rep, while you are being graded — useful for a pattern you have not memorized yet. It has its own volume, separate from the click, because only you know the balance against the sound of your keyboard. It ships off: a piano playing along is a choice, not a surprise. The notes are scheduled one beat at a time, so Hanon does not create 320 oscillators forty seconds before it needs them.

The tempo is yours: **− / +** (in steps of 10) or the BPM field in the header, plus a slider. Changing it by hand resets the clean streaks, otherwise the next success would promote you from a point you did not earn. In *accelerating* mode the curve is in charge, so the control disappears.

Next to the slider, **floor** is the lowest BPM the slider, the − button and the ladder can reach. It defaults to 40, which is fine for running a scale and useless for taking an arpeggio apart — a wide leap is worth practising at 20 or below, one note every few seconds, until the arm learns to carry the hand instead of the finger stretching for it. Set it as low as 10. Raising the floor above the current tempo brings the tempo up with it, so the BPM never sits outside what the controls can express.

When the current rep can promote you, the piano roll warns you beforehand: **"a clean rep here climbs to 90 BPM"**. And when the tempo actually changes, **↑ 90 BPM** appears in large type and the transport gives a count-in bar at the new tempo — the tempo does not change under your hand without warning.

Just below sits the count toward the next step — `●○ 1 more clean rep and it climbs to 70 BPM` — and it turns red counting the failures when the tempo is about to drop. It climbs and drops on the same grid of 10, so failing undoes exactly the last climb.

Everything you select — exercise, key, hands, order, mode, strictness, tempo, tempo floor, volume, keyboard range — is saved and comes back identical on the next load.

**Raise after** sets how many *consecutive* clean reps promote you: 1, 2 or 3. At 2 (the default) one bad rep resets the count, and on a short exercise — the seventh arpeggio lasts 3 seconds — it is easy to never string two together and for the tempo to seem stuck. If that is the case, use **1 clean**: nail it, climb.

Set it to **never** to drill one tempo for as long as you like. The reps are still graded and the records still count — only the ladder stops. Both directions freeze, not just the climb: a tempo that drops on two bad reps is not one tempo.

The **click** slider controls only the metronome volume; the *Listen* piano does not go through it, so you can silence the click and keep hearing the exercise.

**Strictness** sets how permissive the verdict is, on top of the default for the exercise level — and the screen shows the numbers it applies, it is not a mystery button:

| | errors in 64 notes | unevenness | tempo |
|---|---|---|---|
| learning | 6 | measured only | measured only |
| loose | 4 | 22% | ±10% |
| level default | 2 | 14% | ±5% |
| strict | 1 | 11% | ±3% |

*Learning* is what you want while you are still memorizing the shape: timing is still measured and shown on screen, but it does not fail you.

The **Hands** selector overrides the arrangement in the table: *right hand only*, *left hand only*, *both in octaves*, or *as written* (the exercise's own arrangement). Hands separately and then together is the normal way to study any passage — the figure, the subdivision and the fingering stay the same, only who plays changes. On 49 keys not everything fits doubled in octaves: when it does not, the app trims an octave and says why.

Modes: ladder (default), burst (play one rep, rest one), accelerating (the click climbs from the start tempo to the target) and free.

Set the keyboard range under *Keyboard and input* — the **Detect** button records the lowest and the highest note you play. The default is C2–C6, a 49-key controller. You can play from the computer keyboard when the controller is not on the desk.

`npm test` covers transposition, validation, the MIDI message parser, expanding the shred patterns into all 12 keys, the played×expected alignment and the tempo climb.

## Pocket

**https://keytrainer.iuri.io/pocket/** — the theory half of keytrainer, for a phone and no keyboard. Short lessons, a streak, a daily goal: a few minutes on the bus keep the facts fast for when you sit at the piano. It is a second page of the same site and the same deploy ([`pocket/index.html`](pocket/index.html), code in [`src/pocket/`](src/pocket/)); add it to the home screen and it opens like an app, and works offline after the first visit.

The path has eight units, in the order the drills above teach: **intervals**, **seventh chords**, **ear**, **guide tones**, **2-5-1** (major, minor and the 12-key walk), **voicings** (shells, rootless, So What, 4ths, Kenny Barron), **scales** and **changes** (numerals, the 1-6-2-5, the jazz blues). Every question is generated from the same tables the keyboard app drills from — `voicings.ts`, `drills/intervals.ts`, `drills/sevenths.ts`, `drills/twoFiveOne.ts`, `drills/improv.ts` — so a fix there reaches both.

Each fact is asked several ways, harder once it is known better:

- **pick** the note, the chord, the key, the voicing's name
- **tap it on the keys** — a touch keyboard; a chord or a scale counts in any octave and order, a voicing as the exact shape in any octave
- **spell it with tiles**, in order: a chord from the root, the ii–V–I of a key, a guide tone line, a voicing's right hand
- **what scale is this?** — a hand-written card with a row of notes, spelled the way jazz spells them: G A♭ A♯ B D♭ D♯ F is G altered, its tensions written as tensions (♭9 ♯9 3 ♭5 ♯5 ♭7). Once it is known, the card sometimes shows the same notes the plain way. **Spot the wrong note** hands you a card with one note off.
- **hear it** on the sampled grand: intervals, chord qualities, major or minor 2-5-1, which note is on top of a shell (A or B), which scale
- **fill in the chart** — a lead sheet with one chord missing
- **match the pairs**, **true or false**

Notes are spelled as counted: the 7th of F♯maj7 is E♯ and the 3rd of A♭m7 is C♭ (only double accidentals become the plain key). The keyboard drills simplify those, since there the answer is a key; here the spelling is half the question.

Every answer goes into the same spaced repetition as the speed drills ([`drills/focus.ts`](src/drills/focus.ts)): a fast answer pushes a question further away, a miss brings it back within seconds and once more at the end of the lesson. **Review** asks whatever is due; **blitz** is sixty seconds of quick questions from what you have seen, with a combo multiplier. A locked lesson can be **tested out** of: three misses and it is over. Lessons open one after another inside a unit; every unit's first lesson is open from the start.

Progress lives in the browser (`localStorage`), like the drills' statistics. There is no account and no server: to carry it to another device, **settings → send my progress** makes a link with the progress packed inside it (after the `#`, so it never reaches a server), to share, copy or scan as a QR code. Open it on the other device, or paste it under settings there — on an iPhone the home-screen app keeps its own storage apart from Safari, so paste it inside the app. Receiving **merges**: of every day, lesson and question the further-along record wins, so a link can go both ways any number of times and nothing is lost ([`src/pocket/sync.ts`](src/pocket/sync.ts)). The content is a table in [`src/pocket/course.ts`](src/pocket/course.ts) (units and lessons) and [`src/pocket/scales.ts`](src/pocket/scales.ts) (scales, with the chord each goes over and the mode it is of); the question types are in [`src/pocket/items.ts`](src/pocket/items.ts). To add a lesson, add it to the course table.
