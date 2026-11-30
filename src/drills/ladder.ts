import { isIntroduced, isKnown, pickNext } from './focus'
import { CHORDS, chordSemitones, type ChordDef } from './sevenths'
import { itemId, type SpeedStats } from './speed'

// The seventh chords as a ladder: one chord type at a time, and inside each
// type the twelve roots from the easiest to play to the hardest. The drill
// climbs it on its own — five chords in hand, a new one only when one is
// learned (focus.ts), the next type once the last is done — and keeps
// throwing learned chords back in to check they are still there.
//
// To change the order of the rungs, edit STAGE_ORDER. The order of the roots
// inside a rung comes from `ease`.

/** The rungs, bottom to top: the three types most tunes are made of, then the rest of the lead sheet. */
export const STAGE_ORDER = ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7', '6', 'm6', '7#5']

const BLACK = new Set([1, 3, 6, 8, 10])

/** Steps round the circle of fifths from C, either way: G and F are one, F♯ six. */
const fifthsFromC = (pc: number) => {
  const up = (pc * 7) % 12
  return Math.min(up, 12 - up)
}

/**
 * How hard a chord is to find and play, the way a hand feels it: every black
 * key in it counts, and a black root counts half again (the shape starts on a
 * black key). Cmaj7 and Fmaj7 are all white: 0. F♯maj7 is 3.5.
 */
export function ease(chord: ChordDef, pc: number): number {
  const notes = chordSemitones(chord).map((s) => (pc + s) % 12)
  return notes.filter((n) => BLACK.has(n)).length + (BLACK.has(pc) ? 0.5 : 0)
}

export type Stage = { chord: ChordDef; items: string[] }

const BY_ID = new Map(CHORDS.map((c) => [c.id, c]))

/** The roots of a type, easiest first; a tie goes to the key nearer C on the circle of fifths. */
export function rootsByEase(chord: ChordDef): number[] {
  return Array.from({ length: 12 }, (_, pc) => pc).sort(
    (a, b) => ease(chord, a) - ease(chord, b) || fifthsFromC(a) - fifthsFromC(b) || a - b,
  )
}

export const STAGES: Stage[] = STAGE_ORDER.map((id) => {
  const chord = BY_ID.get(id)!
  return { chord, items: rootsByEase(chord).map((pc) => itemId(id, pc)) }
})

/** Every chord on the ladder, in the order it is introduced. */
export const LADDER: string[] = STAGES.flatMap((s) => s.items)

/** Every so many questions, a learned chord comes back unannounced. */
export const THROWBACK_EVERY = 6

/**
 * The next chord. focus.ts decides, with one addition: every THROWBACK_EVERY
 * questions, unless a chord being learned is due, a learned one comes back
 * early — the longest unseen of them, near enough. Answering it fast changes
 * nothing; slow or wrong sends it back to be learned again.
 */
export function pickLadder(
  stats: SpeedStats,
  order: readonly string[],
  now: number,
  last: string | null,
  asked: number,
  rand: () => number = Math.random,
): string {
  if (asked > 0 && asked % THROWBACK_EVERY === 0) {
    const learningDue = order.some((id) => id !== last && isIntroduced(stats[id]) && !isKnown(stats[id]) && (stats[id]?.dueAt ?? 0) <= now)
    const known = order.filter((id) => id !== last && isKnown(stats[id]))
    if (!learningDue && known.length) {
      // The three due soonest are the ones least recently confirmed; pick among them.
      const oldest = [...known].sort((a, b) => (stats[a]?.dueAt ?? 0) - (stats[b]?.dueAt ?? 0)).slice(0, 3)
      return oldest[Math.floor(rand() * oldest.length)]
    }
  }
  return pickNext(stats, order, now, last, rand)
}

export type StageState = { stage: Stage; known: number; introduced: number; total: number; done: boolean }

/** Where the climber stands: each rung's count, and the rung being climbed (the first not done). */
export function ladderState(stats: SpeedStats) {
  const stages: StageState[] = STAGES.map((stage) => {
    const known = stage.items.filter((id) => isKnown(stats[id])).length
    const introduced = stage.items.filter((id) => isIntroduced(stats[id])).length
    return { stage, known, introduced, total: stage.items.length, done: known === stage.items.length }
  })
  const current = stages.findIndex((s) => !s.done)
  return { stages, current: current < 0 ? stages.length - 1 : current, allDone: current < 0 }
}

/** What the chord on screen is to the climber: never asked, being learned, or a learned one coming back. */
export function roleOf(stats: SpeedStats, id: string): 'new' | 'learning' | 'review' {
  if (!isIntroduced(stats[id])) return 'new'
  return isKnown(stats[id]) ? 'review' : 'learning'
}
