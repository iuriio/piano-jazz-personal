import { Interval } from 'tonal'
import { ROOT_NAMES } from '../drills/spell'
import { chromaOf, distinctBy, pcOf, pick, show, shuffle, spell } from './music'

// Scales, spelled the way jazz writes them. A scale here is a list of
// intervals from its root, and the intervals ARE the spelling: the altered
// scale is written with its tensions (♭9 ♯9 3 ♭5 ♯5 ♭7), so G altered reads
// G A♭ A♯ B D♭ D♯ F — not G A♭ B♭ C♭ D♭ E♭ F, the super locrian a theory book
// would print. Reading A♯ as "the ♯9 of G7" is half of what the question is
// testing.
//
// To add a scale, add a row to SCALES; the questions come from it.

export type ScaleDef = {
  id: string
  name: string
  intervals: string[]
  /** The chord it is played over, as a suffix after the root. */
  over: string
  /** The scale it is a mode of, and which degree of it this one starts on. */
  parent?: { scale: 'major' | 'melodic minor'; degree: number }
  /** What makes it itself, in a line. */
  why: string
}

export const SCALES: ScaleDef[] = [
  { id: 'ionian', name: 'major (ionian)', intervals: ['1P', '2M', '3M', '4P', '5P', '6M', '7M'], over: 'maj7', parent: { scale: 'major', degree: 1 }, why: 'The major scale itself. Over maj7 the 4th is the note to pass through, not land on.' },
  { id: 'dorian', name: 'dorian', intervals: ['1P', '2M', '3m', '4P', '5P', '6M', '7m'], over: 'm7', parent: { scale: 'major', degree: 2 }, why: 'Minor with a natural 6th: the ii chord’s scale.' },
  { id: 'phrygian', name: 'phrygian', intervals: ['1P', '2m', '3m', '4P', '5P', '6m', '7m'], over: 'm7', parent: { scale: 'major', degree: 3 }, why: 'Minor with a ♭2 right above the root.' },
  { id: 'lydian', name: 'lydian', intervals: ['1P', '2M', '3M', '4A', '5P', '6M', '7M'], over: 'maj7♯11', parent: { scale: 'major', degree: 4 }, why: 'Major with a ♯4: the 4th that clashes is raised out of the way.' },
  { id: 'mixolydian', name: 'mixolydian', intervals: ['1P', '2M', '3M', '4P', '5P', '6M', '7m'], over: '7', parent: { scale: 'major', degree: 5 }, why: 'Major with a ♭7: the plain dominant’s scale.' },
  { id: 'aeolian', name: 'aeolian (natural minor)', intervals: ['1P', '2M', '3m', '4P', '5P', '6m', '7m'], over: 'm7', parent: { scale: 'major', degree: 6 }, why: 'Minor with a ♭6.' },
  { id: 'locrian', name: 'locrian', intervals: ['1P', '2m', '3m', '4P', '5d', '6m', '7m'], over: 'ø', parent: { scale: 'major', degree: 7 }, why: '♭2 and ♭5: the half-diminished chord from the major scale.' },
  { id: 'melodic-minor', name: 'melodic minor', intervals: ['1P', '2M', '3m', '4P', '5P', '6M', '7M'], over: 'm(maj7)', parent: { scale: 'melodic minor', degree: 1 }, why: 'A major scale with a minor 3rd.' },
  { id: 'lydian-dominant', name: 'lydian dominant', intervals: ['1P', '2M', '3M', '4A', '5P', '6M', '7m'], over: '7♯11', parent: { scale: 'melodic minor', degree: 4 }, why: 'Mixolydian with a ♯11: the sound of a tritone sub.' },
  { id: 'locrian-2', name: 'locrian ♮2', intervals: ['1P', '2M', '3m', '4P', '5d', '6m', '7m'], over: 'ø', parent: { scale: 'melodic minor', degree: 6 }, why: 'Locrian with a natural 9: the jazz choice over ø.' },
  { id: 'altered', name: 'altered', intervals: ['1P', '2m', '2A', '3M', '5d', '5A', '7m'], over: '7alt', parent: { scale: 'melodic minor', degree: 7 }, why: 'Root, 3rd and ♭7, and every tension altered: ♭9 ♯9 ♭5 ♯5.' },
  { id: 'half-whole', name: 'half-whole diminished', intervals: ['1P', '2m', '2A', '3M', '4A', '5P', '6M', '7m'], over: '7♭9', why: 'Half step, whole step, round and round: ♭9 ♯9 ♯11 and the 13th, over a dominant with its 5th.' },
  { id: 'whole-half', name: 'whole-half diminished', intervals: ['1P', '2M', '3m', '4P', '5d', '6m', '6M', '7M'], over: '°7', why: 'Whole step, half step: the diminished chord’s own scale.' },
  { id: 'whole-tone', name: 'whole tone', intervals: ['1P', '2M', '3M', '4A', '5A', '7m'], over: '7♯5', why: 'Six notes, all whole steps: ♯11 and ♯5, no 5th.' },
  { id: 'bebop-dominant', name: 'bebop dominant', intervals: ['1P', '2M', '3M', '4P', '5P', '6M', '7m', '7M'], over: '7', why: 'Mixolydian with a passing major 7th, so the chord tones land on the beat.' },
  { id: 'blues', name: 'blues', intervals: ['1P', '3m', '4P', '5d', '5P', '7m'], over: '7', why: 'Minor pentatonic plus the ♭5, the blue note.' },
  { id: 'phrygian-dominant', name: 'phrygian dominant', intervals: ['1P', '2m', '3M', '4P', '5P', '6m', '7m'], over: '7♭9♭13', why: 'The V of a minor key: ♭9 and ♭13 from the harmonic minor.' },
]

export const SCALE_BY_ID = new Map(SCALES.map((s) => [s.id, s]))

/** The scales most easily taken for each other: the distractors that teach something. */
const LOOKALIKE: Record<string, string[]> = {
  ionian: ['lydian', 'mixolydian', 'bebop-dominant'],
  dorian: ['aeolian', 'melodic-minor', 'mixolydian'],
  phrygian: ['aeolian', 'locrian', 'phrygian-dominant'],
  lydian: ['ionian', 'lydian-dominant', 'whole-tone'],
  mixolydian: ['ionian', 'dorian', 'lydian-dominant'],
  aeolian: ['dorian', 'phrygian', 'melodic-minor'],
  locrian: ['locrian-2', 'phrygian', 'altered'],
  'melodic-minor': ['dorian', 'ionian', 'aeolian'],
  'lydian-dominant': ['mixolydian', 'lydian', 'whole-tone'],
  'locrian-2': ['locrian', 'aeolian', 'altered'],
  altered: ['half-whole', 'whole-tone', 'phrygian-dominant', 'locrian'],
  'half-whole': ['altered', 'whole-half', 'lydian-dominant'],
  'whole-half': ['half-whole', 'locrian-2', 'melodic-minor'],
  'whole-tone': ['altered', 'lydian-dominant', 'half-whole'],
  'bebop-dominant': ['mixolydian', 'ionian', 'dorian'],
  blues: ['dorian', 'mixolydian', 'aeolian'],
  'phrygian-dominant': ['altered', 'phrygian', 'half-whole'],
}

export function lookalikes(id: string): ScaleDef[] {
  const named = (LOOKALIKE[id] ?? []).map((x) => SCALE_BY_ID.get(x)!).filter(Boolean)
  return distinctBy([...named, ...SCALES.filter((s) => s.id !== id)], (s) => s.id).filter((s) => s.id !== id)
}

/** The notes of a scale on a root, spelled from its intervals. */
export function scaleNotes(scale: ScaleDef, rootPc: number, root: string = ROOT_NAMES[rootPc]): string[] {
  return scale.intervals.map((i) => spell(root, i))
}

/**
 * The same notes the plain way: every one as the key it is, in the root's
 * flats or sharps. The "tension" spelling is the scale's own.
 */
export function plainNotes(scale: ScaleDef, rootPc: number): string[] {
  const sharps = [7, 2, 9, 4, 11, 6].includes(rootPc)
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  return scale.intervals.map((i) => (sharps ? sharp : flat)[pcOf(rootPc + (Interval.semitones(i) ?? 0))])
}

export const scaleSemitones = (scale: ScaleDef) => scale.intervals.map((i) => Interval.semitones(i) ?? 0)

export const scaleName = (scale: ScaleDef, rootPc: number) => `${show(ROOT_NAMES[rootPc])} ${scale.name}`

/** The parent scale's root for a mode: D dorian -> C (major). */
export function parentRoot(scale: ScaleDef, rootPc: number): number | null {
  if (!scale.parent) return null
  const base = scale.parent.scale === 'major' ? ['1P', '2M', '3M', '4P', '5P', '6M', '7M'] : ['1P', '2M', '3m', '4P', '5P', '6M', '7M']
  return pcOf(rootPc - (Interval.semitones(base[scale.parent.degree - 1]) ?? 0))
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th']
export const ordinal = (n: number) => ORDINAL[n - 1]

/** A wrong note for spot-the-wrong-note: a half step off one of the scale's notes, not in the scale. */
export function wrongNote(scale: ScaleDef, rootPc: number, rand: () => number): { at: number; note: string } {
  const notes = scaleNotes(scale, rootPc)
  const pcs = new Set(notes.map(chromaOf))
  const candidates = shuffle(
    notes.slice(1).flatMap((n, i) =>
      [spell(n, '2m'), spell(n, '-2m')].filter((w) => !pcs.has(chromaOf(w))).map((w) => ({ at: i + 1, note: w })),
    ),
    rand,
  )
  return candidates[0] ?? { at: 1, note: pick(notes, rand) }
}
