import { describe, expect, it } from 'vitest'
import { KNOWN_LEVEL } from './focus'
import { LADDER, STAGES, THROWBACK_EVERY, ease, ladderState, pickLadder, roleOf } from './ladder'
import { CHORDS, chordQuestion } from './sevenths'
import type { SpeedEntry, SpeedStats } from './speed'

const sym = (id: string) => chordQuestion(id).symbol
const chord = (id: string) => CHORDS.find((c) => c.id === id)!
const entry = (level: number, dueAt: number): SpeedEntry => ({ attempts: 3, correct: 3, lastOk: true, lastMs: 1000, bestMs: 900, level, dueAt })

describe('the ladder', () => {
  it('climbs one chord type at a time: major 7, minor 7, dominant 7, then ø', () => {
    expect(STAGES.map((s) => s.chord.id).slice(0, 4)).toEqual(['maj7', 'm7', '7', 'm7b5'])
    expect(LADDER).toHaveLength(108)
    expect(new Set(LADDER).size).toBe(108)
    expect(LADDER.slice(0, 12).every((id) => id.startsWith('maj7:'))).toBe(true)
  })

  it('starts each type on the white keys and adds black ones as it goes', () => {
    expect(STAGES[0].items.map(sym)).toEqual(['Cmaj7', 'Fmaj7', 'Gmaj7', 'B♭maj7', 'Dmaj7', 'Amaj7', 'Emaj7', 'E♭maj7', 'A♭maj7', 'D♭maj7', 'Bmaj7', 'F♯maj7'])
    expect(STAGES[1].items.slice(0, 3).map(sym)).toEqual(['Dm7', 'Am7', 'Em7'])
    for (const s of STAGES) {
      const e = s.items.map((id) => ease(s.chord, Number(id.split(':')[1])))
      expect(e).toEqual([...e].sort((a, b) => a - b))
    }
  })

  it('counts black keys, and a black root half again', () => {
    expect(ease(chord('maj7'), 0)).toBe(0) // C E G B
    expect(ease(chord('maj7'), 10)).toBe(1.5) // B♭ D F A
    expect(ease(chord('m7'), 2)).toBe(0) // D F A C
    expect(ease(chord('maj7'), 6)).toBe(3.5) // F♯ A♯ C♯ E♯
  })
})

describe('climbing', () => {
  const now = 10_000_000

  it('opens on the bottom rung with nothing asked', () => {
    expect(pickLadder({}, LADDER, now, null, 0)).toBe(LADDER[0])
    const s = ladderState({})
    expect(s.current).toBe(0)
    expect(s.stages[0]).toMatchObject({ known: 0, total: 12, done: false })
  })

  it('moves to the next rung when every chord of this one is learned', () => {
    const stats: SpeedStats = Object.fromEntries(STAGES[0].items.map((id) => [id, entry(KNOWN_LEVEL, now + 60_000)]))
    const s = ladderState(stats)
    expect(s.current).toBe(1)
    expect(s.stages[0].done).toBe(true)
    // with nothing due, the next new chord is the first of the next rung
    expect(pickLadder(stats, LADDER, now, null, 1)).toBe(STAGES[1].items[0])
  })

  it(`throws a learned chord back in every ${THROWBACK_EVERY} questions`, () => {
    const stats: SpeedStats = {
      [LADDER[0]]: entry(KNOWN_LEVEL + 2, now + 3_600_000),
      [LADDER[1]]: entry(1, now + 20_000),
    }
    expect(pickLadder(stats, LADDER, now, LADDER[1], THROWBACK_EVERY, () => 0)).toBe(LADDER[0])
    expect(pickLadder(stats, LADDER, now, LADDER[1], THROWBACK_EVERY + 1, () => 0)).not.toBe(LADDER[0])
    expect(roleOf(stats, LADDER[0])).toBe('review')
    expect(roleOf(stats, LADDER[1])).toBe('learning')
    expect(roleOf(stats, LADDER[2])).toBe('new')
  })

  it('a chord being learned that is due comes before a throwback', () => {
    const stats: SpeedStats = {
      [LADDER[0]]: entry(KNOWN_LEVEL + 2, now + 3_600_000),
      [LADDER[1]]: entry(0, now - 1),
    }
    expect(pickLadder(stats, LADDER, now, null, THROWBACK_EVERY)).toBe(LADDER[1])
  })
})
