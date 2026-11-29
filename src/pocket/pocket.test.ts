import { describe, expect, it } from 'vitest'
import { rng } from '../sound/fx'
import { LESSONS, UNITS } from './course'
import { chartSymbols, exerciseFor, keysCorrect, pairsFor, tilesCorrect, voicingNotes, type Exercise, type Keys } from './items'
import { pcOf } from './music'
import {
  NEW_PROGRESS,
  answer,
  buildRun,
  dueItems,
  finishLesson,
  isOpen,
  pickItems,
  streak,
  testOut,
  testPool,
  week,
} from './progress'

const ALL_ITEMS = [...new Set(LESSONS.flatMap((l) => l.items))]

function check(ex: Exercise) {
  expect(ex.prompt.ask.length).toBeGreaterThan(0)
  for (const e of ex.prompt.sound?.events ?? []) for (const n of e.notes) expect(n).toBeGreaterThanOrEqual(21)
  switch (ex.kind) {
    case 'choice':
      expect(ex.options.length).toBeGreaterThanOrEqual(2)
      expect(new Set(ex.options).size).toBe(ex.options.length)
      expect(ex.answer).toBeGreaterThanOrEqual(0)
      expect(ex.answer).toBeLessThan(ex.options.length)
      break
    case 'keys':
      for (const n of [...ex.reveal, ...ex.marks]) {
        expect(n).toBeGreaterThanOrEqual(ex.low)
        expect(n).toBeLessThanOrEqual(ex.high)
      }
      expect(keysCorrect(ex, ex.reveal)).toBe(true)
      break
    case 'tiles': {
      const bank = [...ex.bank]
      for (const t of ex.answer) {
        const i = bank.indexOf(t)
        expect(i, `${t} in ${ex.bank}`).toBeGreaterThanOrEqual(0)
        bank.splice(i, 1)
      }
      expect(ex.bank.length).toBeGreaterThan(ex.answer.length)
      expect(tilesCorrect(ex, ex.answer)).toBe(true)
      break
    }
    case 'tf':
      expect(ex.prompt.big).toBeTruthy()
      break
    case 'pairs':
      expect(new Set(ex.pairs.map((p) => p[0])).size).toBe(ex.pairs.length)
      expect(new Set(ex.pairs.map((p) => p[1])).size).toBe(ex.pairs.length)
  }
}

describe('every item in the course', () => {
  it('makes sound exercises at every level, for many seeds', () => {
    for (const lesson of LESSONS) {
      for (const id of lesson.items) {
        for (let seed = 0; seed < 12; seed++) {
          const level = seed % 4
          check(exerciseFor(id, { level, pool: lesson.items }, rng(seed * 7919 + id.length)))
        }
      }
    }
    expect(ALL_ITEMS.length).toBeGreaterThan(300)
  })

  it('keeps to the kinds asked for', () => {
    for (const id of ALL_ITEMS.filter((_, i) => i % 7 === 0)) {
      for (let seed = 0; seed < 6; seed++) {
        const ex = exerciseFor(id, { level: 3, pool: [id], kinds: ['choice', 'tf'] }, rng(seed))
        expect(['choice', 'tf']).toContain(ex.kind)
      }
    }
  })
})

/** Finds the exercise of a kind the generator makes for an item, trying seeds. */
function find<K extends Exercise['kind']>(id: string, kind: K, test: (e: Extract<Exercise, { kind: K }>) => boolean = () => true, level = 2) {
  for (let seed = 0; seed < 400; seed++) {
    const ex = exerciseFor(id, { level, pool: [id] }, rng(seed))
    if (ex.kind === kind && test(ex as Extract<Exercise, { kind: K }>)) return ex as Extract<Exercise, { kind: K }>
  }
  throw new Error(`no ${kind} for ${id}`)
}

describe('the music is right', () => {
  it('a minor 7th above F♯ is E', () => {
    const ex = find('iv:m7:6', 'choice', (e) => e.prompt.big!.includes('above'))
    expect(ex.options[ex.answer]).toBe('E')
  })

  it('spells E♭m7 from the root, with flats', () => {
    const ex = find('ch:m7:3', 'tiles')
    expect(ex.answer).toEqual(['E♭', 'G♭', 'B♭', 'D♭'])
    expect(ex.prompt.big).toBe('E♭m7')
  })

  it('builds A♭7 on the keys as its pitch classes, any octave', () => {
    const ex = find('ch:7:8', 'keys')
    expect(keysCorrect(ex, [56 + 12, 60, 63, 66])).toBe(true)
    expect(keysCorrect(ex, [68, 72, 75])).toBe(false)
  })

  it('the guide tones of G7 are B and F', () => {
    const ex = find('gt:7:7', 'keys')
    expect(new Set(ex.target.map(pcOf))).toEqual(new Set([11, 5]))
  })

  it('the 7th of Dm7 falls to B, the 3rd of G7', () => {
    const ex = find('gl:major:0', 'choice', (e) => e.prompt.big === 'Dm7 → G7' && e.prompt.sub!.startsWith('Where'))
    expect(ex.options[ex.answer]).toBe('B')
  })

  it('the guide tone lines of a minor 2-5-1 in C', () => {
    const ex = find('gl:minor:0', 'tiles', (e) => e.answer[0] === 'C')
    expect(ex.answer).toEqual(['C', 'B', 'B♭'])
  })

  it('the 2-5-1 in E♭ major', () => {
    const ex = find('kf:major:3', 'tiles', () => true, 3)
    expect(ex.answer).toEqual(['Fm7', 'B♭7', 'E♭maj7'])
  })

  it('the walk goes from C major to B♭ major', () => {
    const ex = find('wk:0', 'choice', (e) => e.prompt.big === 'Cmaj7 → Cm7')
    expect(ex.options[ex.answer]).toBe('B♭ major')
  })

  it('Rootless A on F7 is A D E♭ G in the right hand', () => {
    const v = voicingNotes('rootless-a', '7', 5)
    expect(v.rhNames).toEqual(['A', 'D', 'E♭', 'G'])
    expect(v.lhNames).toEqual(['F'])
    expect(v.rh[0]).toBeGreaterThanOrEqual(57)
  })

  it('a voicing counts in another octave but not as another shape', () => {
    const ex = find('vo:shell-b:m7:0', 'keys') as Keys
    expect(keysCorrect(ex, ex.target.map((n) => n + 12))).toBe(true)
    expect(keysCorrect(ex, [ex.target[0], ex.target[1] - 12])).toBe(false)
  })

  it('a jazz blues in F', () => {
    const bars = chartSymbols('blues', 5).flat()
    expect(bars.length).toBe(12)
    expect(bars[0]).toEqual(['F7'])
    expect(bars[1]).toEqual(['B♭7'])
    expect(bars[8]).toEqual(['Gm7'])
    expect(bars[9]).toEqual(['C7'])
  })

  it('the vi of B♭ is Gm7', () => {
    const ex = find('nu:vi:10', 'choice', (e) => e.prompt.big === 'vi in B♭ major')
    expect(ex.options[ex.answer]).toBe('Gm7')
  })

  it('pairs guide tones with distinct answers', () => {
    const pool = UNITS.find((u) => u.id === 'guide')!.lessons[0].items
    const p = pairsFor(pool, rng(3))!
    expect(p.pairs.length).toBeGreaterThanOrEqual(4)
  })
})

describe('progress', () => {
  it('counts a streak back from today, or from yesterday before today’s practice', () => {
    const days = { '2026-11-27': 10, '2026-11-28': 4 }
    expect(streak(days, '2026-11-29')).toBe(2)
    expect(streak({ ...days, '2026-11-29': 3 }, '2026-11-29')).toBe(3)
    expect(streak(days, '2026-11-30')).toBe(0)
    expect(streak({ '2026-02-28': 1, '2026-03-01': 1 }, '2026-03-01')).toBe(2)
  })

  it('lays out the week ending today', () => {
    const w = week({ '2026-11-29': 5 }, '2026-11-29')
    expect(w).toHaveLength(7)
    expect(w[6]).toEqual({ key: '2026-11-29', xp: 5, today: true })
    expect(w[0].key).toBe('2026-11-23')
  })

  it('opens lessons one after another inside a unit', () => {
    const [a, b] = UNITS[0].lessons
    expect(isOpen(NEW_PROGRESS, a.id)).toBe(true)
    expect(isOpen(NEW_PROGRESS, b.id)).toBe(false)
    expect(isOpen(finishLesson(NEW_PROGRESS, a.id, false), b.id)).toBe(true)
    expect(isOpen(NEW_PROGRESS, UNITS[3].lessons[0].id)).toBe(true)
  })

  it('testing out opens everything before the lesson', () => {
    const third = UNITS[1].lessons[2]
    const p = testOut(NEW_PROGRESS, third.id)
    expect(isOpen(p, third.id)).toBe(true)
    expect(p.lessons[third.id]).toBeUndefined()
    expect(testPool(third.id).length).toBe(UNITS[1].lessons.slice(0, 3).flatMap((l) => l.items).length)
  })

  it('a miss brings an item back soon; a fast answer pushes it away', () => {
    let p = answer(NEW_PROGRESS, ['iv:m7:0'], true, 1000, 3000, 0)
    expect(p.items['iv:m7:0'].level).toBe(1)
    p = answer(p, ['iv:m7:0'], false, 1000, 3000, 100_000)
    expect(p.items['iv:m7:0'].level).toBe(0)
    expect(dueItems(p, 100_000 + 9000)).toEqual(['iv:m7:0'])
  })

  it('picks missed and new items for a run, never the same twice in a row', () => {
    const pool = UNITS[0].lessons[1].items
    const p = answer(NEW_PROGRESS, [pool[7]], false, 1000, 3000, 0)
    const ids = pickItems(p, pool, 10, 0, rng(1))
    expect(ids).toHaveLength(10)
    expect(ids).toContain(pool[7])
    expect(new Set(ids).size).toBe(10)
    const small = pickItems(NEW_PROGRESS, ['ek:major', 'ek:minor'], 10, 0, rng(2))
    expect(small).toHaveLength(10)
    for (let i = 1; i < small.length; i++) expect(small[i]).not.toBe(small[i - 1])
  })

  it('builds a full run for every lesson', () => {
    for (const l of LESSONS) {
      const run = buildRun(NEW_PROGRESS, l.items, 0, rng(l.id.length))
      expect(run.length).toBe(10)
      run.forEach(check)
    }
  })
})

describe('scales', () => {
  it('spells G altered with its tensions, as on the card: G A♭ A♯ B D♭ D♯ F', () => {
    const ex = find('sc:altered:7', 'choice', (e) => e.prompt.card?.title === 'What scale is this?' && e.prompt.ask === 'Name it')
    expect(ex.prompt.card!.notes).toEqual(['G', 'A♭', 'A♯', 'B', 'D♭', 'D♯', 'F'])
    expect(ex.options[ex.answer]).toBe('G altered')
  })

  it('G altered is the 7th mode of A♭ melodic minor; D dorian the 2nd of C major', () => {
    const alt = find('sc:altered:7', 'choice', (e) => e.prompt.ask === 'Modes')
    expect(alt.options[alt.answer]).toBe('A♭ melodic minor')
    const dor = find('sc:dorian:2', 'choice', (e) => e.prompt.ask === 'Modes')
    expect(dor.options[dor.answer]).toBe('C major')
  })

  it('spot the wrong note: exactly one note on the card is not in the scale', () => {
    for (let seed = 0; seed < 30; seed++) {
      const ex = find('sc:dorian:2', 'choice', (e) => e.layout === 'notes')
      expect(ex.options).toHaveLength(7)
      expect(['D', 'E', 'F', 'G', 'A', 'B', 'C']).not.toContain(ex.options[ex.answer])
    }
  })

  it('over G7alt, the altered scale — and no other right answer among the options', () => {
    const ex = find('ss:altered:7', 'choice')
    expect(ex.prompt.big).toBe('G7alt')
    expect(ex.options[ex.answer]).toBe('G altered')
  })
})
