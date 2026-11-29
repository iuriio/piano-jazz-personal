import { CHORDS } from '../drills/sevenths'
import { LEARN_ORDER } from '../drills/spell'
import { KEY_CHAIN } from '../drills/twoFiveOne'
import { VOICINGS, type Quality } from '../voicings'
import { FACTS, NUMERALS, WALK_STEPS } from './items'

// The path: units of lessons, in the order the keyboard app teaches them —
// count intervals, build the seventh chords, hear them, find the guide tones,
// run the 2-5-1 through every key, voice it, then read whole changes.
//
// A lesson is a pool of items; a run of it asks ten questions from the pool,
// new ones and weak ones first. To add a lesson, add it here: the exercises
// come from items.ts.

export type Lesson = {
  id: string
  title: string
  /** Two or three characters on the path node. */
  glyph: string
  items: string[]
}

export type Unit = {
  id: string
  title: string
  blurb: string
  /** Index into the unit hues in pocket.css. */
  hue: number
  lessons: Lesson[]
}

const ROOT_GROUPS = [
  [0, 5, 7],
  [2, 9, 4],
  [11, 10, 3],
  [8, 1, 6],
]

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const groupName = (g: number[]) => g.map((pc) => NAMES[pc]).join(' ')

const each = <T, U>(xs: readonly T[], f: (x: T) => U[]): U[] => xs.flatMap(f)

const CHORD_TONES = ['M3', 'm3', 'P5', 'm7', 'M7']
const iv = (rows: string[], roots: readonly number[]) => each(roots, (pc) => rows.map((r) => `iv:${r}:${pc}`))
const ch = (rows: string[], roots: readonly number[]) => each(roots, (pc) => rows.map((r) => `ch:${r}:${pc}`))
const gt = (rows: string[], roots: readonly number[]) => each(roots, (pc) => rows.map((r) => `gt:${r}:${pc}`))
const CORE = CHORDS.filter((c) => c.core).map((c) => c.id)

const vo = (ids: string[], roots: readonly number[]) =>
  each(ids, (id) => {
    const v = VOICINGS.find((x) => x.id === id)!
    return each(v.qualities as Quality[], (q) => roots.map((pc) => `vo:${id}:${q}:${pc}`))
  })

const fact = (...ns: number[]) => ns.filter((n) => n < FACTS.length).map((n) => `fact:${n}`)

const BLUES_KEYS = [5, 10, 0, 3, 7]

const sc = (ids: string[], roots: readonly number[]) => each(roots, (pc) => ids.map((id) => `sc:${id}:${pc}`))
const MAJOR_MODES = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian']
const JAZZ_SCALES = ['melodic-minor', 'lydian-dominant', 'locrian-2', 'altered']
const SYMMETRIC = ['half-whole', 'whole-half', 'whole-tone']
/** The first scale to reach for over each chord. */
const CHORD_SCALE = ['ionian', 'dorian', 'mixolydian', 'locrian-2', 'lydian', 'altered', 'lydian-dominant', 'half-whole', 'whole-half', 'whole-tone', 'melodic-minor', 'phrygian-dominant']

export const UNITS: Unit[] = [
  {
    id: 'intervals',
    title: 'Intervals',
    blurb: 'Count up from any note: the chord tones first, then the extensions.',
    hue: 0,
    lessons: [
      { id: 'iv-c', title: 'Chord tones from C', glyph: 'C', items: iv(CHORD_TONES, [0]) },
      ...ROOT_GROUPS.map((g, i) => ({
        id: `iv-g${i}`,
        title: `Chord tones from ${groupName(g)}`,
        glyph: NAMES[g[0]],
        items: iv(CHORD_TONES, g),
      })),
      { id: 'iv-ext', title: '9, 11 and ♯11', glyph: '9', items: iv(['M2', 'P4', 'TT'], LEARN_ORDER) },
      { id: 'iv-rest', title: '♭9, 13 and ♭13', glyph: '13', items: iv(['m2', 'M6', 'm6'], LEARN_ORDER) },
      { id: 'iv-all', title: 'Every interval, every root', glyph: '★', items: iv(['M3', 'm3', 'P5', 'm7', 'M7', 'M2', 'P4', 'TT', 'm2', 'M6', 'm6'], LEARN_ORDER) },
    ],
  },
  {
    id: 'sevenths',
    title: 'Seventh chords',
    blurb: 'maj7, m7 and 7 from all 12 roots — then the rest of the lead sheet.',
    hue: 1,
    lessons: [
      ...ROOT_GROUPS.map((g, i) => ({
        id: `ch-g${i}`,
        title: `maj7 · m7 · 7 on ${groupName(g)}`,
        glyph: i === 0 ? 'Δ7' : NAMES[g[0]],
        items: ch(CORE, g),
      })),
      { id: 'ch-half', title: 'Half-diminished and diminished', glyph: 'ø', items: ch(['m7b5', 'dim7'], LEARN_ORDER) },
      { id: 'ch-more', title: 'm(maj7), 6, m6, 7♯5', glyph: '6', items: ch(['mMaj7', '6', 'm6', '7#5'], LEARN_ORDER) },
    ],
  },
  {
    id: 'ear',
    title: 'Ear',
    blurb: 'Headphones on: the same intervals and chords, by sound alone.',
    hue: 2,
    lessons: [
      { id: 'ear-iv', title: 'Chord-tone intervals', glyph: '♪', items: CHORD_TONES.map((r) => `ei:${r}`) },
      { id: 'ear-iv-all', title: 'Every interval', glyph: '♫', items: ['m2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7'].map((r) => `ei:${r}`) },
      { id: 'ear-ch', title: 'maj7, m7 or 7?', glyph: 'Δ', items: CORE.map((r) => `eq:${r}`) },
      { id: 'ear-ch-all', title: 'Every seventh chord', glyph: '°', items: ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7'].map((r) => `eq:${r}`) },
    ],
  },
  {
    id: 'guide',
    title: 'Guide tones',
    blurb: 'The 3rd and the 7th: the two notes that say what the chord is.',
    hue: 3,
    lessons: [
      { id: 'gt-g0', title: '3rds and 7ths on C F G', glyph: '3·7', items: [...gt(CORE, ROOT_GROUPS[0]), ...fact(7, 10)] },
      { id: 'gt-g1', title: '…on D A E B', glyph: 'D', items: gt(CORE, [2, 9, 4, 11]) },
      { id: 'gt-g2', title: '…on the flat keys', glyph: '♭', items: gt(CORE, [10, 3, 8, 1, 6]) },
      { id: 'gt-half', title: 'Half-diminished guide tones', glyph: 'ø', items: [...gt(['m7b5'], LEARN_ORDER), ...fact(11)] },
      { id: 'gl-major', title: 'Lines through the 2-5-1', glyph: '↘', items: [...[0, 5, 10, 3, 7, 2].map((t) => `gl:major:${t}`), ...fact(3)] },
      { id: 'gl-minor', title: 'Lines in minor', glyph: '↘m', items: [0, 5, 10, 7, 2, 9].map((t) => `gl:minor:${t}`) },
    ],
  },
  {
    id: 'two-five-one',
    title: '2-5-1',
    blurb: 'Every key, major and minor, and the walk that strings them together.',
    hue: 4,
    lessons: [
      { id: 'kf-flat', title: 'Major: C F B♭ E♭', glyph: 'ii', items: [0, 5, 10, 3].map((t) => `kf:major:${t}`) },
      { id: 'kf-all', title: 'Major: every key', glyph: 'V', items: KEY_CHAIN.map((t) => `kf:major:${t}`) },
      { id: 'kf-minor', title: 'Minor: iiø – V – i', glyph: 'i', items: [...KEY_CHAIN.map((t) => `kf:minor:${t}`), ...fact(6)] },
      { id: 'walk', title: 'The 12-key walk', glyph: '12', items: [...WALK_STEPS.map((s) => `wk:${s}`), ...fact(5)] },
      { id: 'ear-251', title: 'Hear it: major or minor?', glyph: '♪', items: ['ek:major', 'ek:minor'] },
    ],
  },
  {
    id: 'voicings',
    title: 'Voicings',
    blurb: 'Shells, rootless, So What: the shapes in the right hand.',
    hue: 5,
    lessons: [
      { id: 'vo-shell', title: 'Shells A and B', glyph: 'A·B', items: [...vo(['shell-a', 'shell-b'], [0, 5, 7, 2, 10, 3]), ...fact(2)] },
      { id: 'vo-shell-ear', title: 'Hear the shell', glyph: '♪', items: ['es:a', 'es:b'] },
      { id: 'vo-rla', title: 'Rootless A', glyph: 'RA', items: [...vo(['rootless-a'], [0, 5, 7, 2, 10, 3]), ...fact(0)] },
      { id: 'vo-rlb', title: 'Rootless B', glyph: 'RB', items: [...vo(['rootless-b'], [0, 5, 7, 2, 10, 3]), ...fact(8)] },
      { id: 'vo-open', title: 'Open and crunch', glyph: '◇', items: vo(['open', 'crunch-1', 'crunch-2'], [0, 5, 7, 10]) },
      { id: 'vo-quartal', title: 'So What, 4ths, Kenny Barron', glyph: '4th', items: [...vo(['so-what', 'fourths', 'kenny-barron'], [0, 2, 5, 7, 9]), ...fact(1, 4)] },
    ],
  },
  {
    id: 'scales',
    title: 'Scales',
    blurb: 'Modes, melodic minor, the altered scale: spelled the way jazz spells them.',
    hue: 7,
    lessons: [
      { id: 'sc-modes', title: 'Dorian, mixolydian, lydian', glyph: 'D', items: sc(['ionian', 'dorian', 'mixolydian', 'lydian'], [0, 2, 7, 5, 10, 9]) },
      { id: 'sc-all-modes', title: 'All seven modes', glyph: '7', items: sc(MAJOR_MODES, [0, 2, 4, 5, 7, 9, 11, 10, 3]) },
      { id: 'sc-jazz', title: 'Melodic minor and the altered scale', glyph: 'alt', items: sc(JAZZ_SCALES, [0, 7, 5, 10, 2, 3, 9, 8]) },
      { id: 'sc-sym', title: 'Diminished and whole tone', glyph: '½1', items: sc(SYMMETRIC, [0, 7, 2, 5, 10, 9]) },
      { id: 'ss', title: 'Which scale over which chord?', glyph: '→', items: each([7, 0, 5, 2, 10], (pc) => CHORD_SCALE.map((id) => `ss:${id}:${pc}`)) },
      { id: 'sc-what', title: 'What scale is this?', glyph: '?', items: sc([...MAJOR_MODES, ...JAZZ_SCALES, ...SYMMETRIC, 'bebop-dominant', 'blues', 'phrygian-dominant'], [0, 7, 2, 5, 10, 3, 9, 4, 8, 1, 11, 6]) },
      { id: 'sc-ear', title: 'Hear the scale', glyph: '♪', items: ['ionian', 'dorian', 'mixolydian', 'lydian', 'aeolian', 'altered', 'half-whole', 'whole-tone'].map((id) => `esc:${id}`) },
    ],
  },
  {
    id: 'changes',
    title: 'Changes',
    blurb: 'Read whole tunes: numerals, the turnaround, the blues.',
    hue: 6,
    lessons: [
      { id: 'nu', title: 'Numerals in a key', glyph: 'vi', items: each([0, 5, 10, 7, 3], (t) => NUMERALS.map((n) => `nu:${n}:${t}`)) },
      { id: 'fm-turn', title: '1-6-2-5 turnaround', glyph: '↻', items: [0, 5, 10, 3, 7, 2].map((t) => `fm:turnaround:${t}`) },
      { id: 'fm-fifths', title: 'Into the relative minor', glyph: 'vi', items: [0, 5, 10, 7].map((t) => `fm:fifths:${t}`) },
      { id: 'fm-blues', title: 'Jazz blues', glyph: 'B', items: [...BLUES_KEYS.map((t) => `fm:blues:${t}`), ...fact(9)] },
    ],
  },
]

export const LESSONS: Lesson[] = UNITS.flatMap((u) => u.lessons)
export const LESSON_BY_ID = new Map(LESSONS.map((l) => [l.id, l]))
export const UNIT_OF = new Map(UNITS.flatMap((u) => u.lessons.map((l) => [l.id, u] as const)))
