import { describe, expect, it } from 'vitest'
import { LESSONS } from './course'
import { NEW_PROGRESS, answer, finishLesson, type Progress } from './progress'
import { decode, encode, linkFor, merge, pack, unpack } from './sync'

function practised(): Progress {
  let p: Progress = { ...NEW_PROGRESS, days: { '2026-11-28': 30, '2026-11-29': 12 }, blitzBest: 9 }
  p = finishLesson(p, 'iv-c', true)
  p = answer(p, ['iv:m7:0'], true, 1200, 3000, 1_764_000_000_000)
  p = answer(p, ['iv:M3:0'], false, 4000, 3000, 1_764_000_000_000)
  return p
}

describe('moving progress between devices', () => {
  it('packs and unpacks without losing anything that matters', () => {
    const p = practised()
    const back = unpack(JSON.parse(JSON.stringify(pack(p))))!
    expect(back.days).toEqual(p.days)
    expect(back.lessons).toEqual(p.lessons)
    expect(back.blitzBest).toBe(9)
    expect(back.items['iv:m7:0'].level).toBe(1)
    expect(back.items['iv:M3:0'].lastOk).toBe(false)
    // due times survive to the minute
    expect(Math.abs(back.items['iv:m7:0'].dueAt! - p.items['iv:m7:0'].dueAt!)).toBeLessThan(60_000)
  })

  it('round-trips through a link', async () => {
    const p = practised()
    const code = await encode(p)
    expect(code.startsWith('p1.')).toBe(true)
    const link = linkFor(code, 'https://keytrainer.iuri.io')
    expect(link).toMatch(/^https:\/\/keytrainer\.iuri\.io\/pocket\/#sync=p1\./)
    for (const input of [code, link, `  ${link}\n`]) {
      const back = await decode(input)
      expect(back?.lessons).toEqual(p.lessons)
    }
  })

  it('refuses what is not a code', async () => {
    expect(await decode('hello')).toBeNull()
    expect(await decode('https://keytrainer.iuri.io/pocket/')).toBeNull()
    expect(await decode('p1.!!!!')).toBeNull()
    expect(await decode('p1.AAAA')).toBeNull()
    expect(unpack({ d: { nope: 3, '2026-01-01': -2 }, i: [[1, 2]] })).toMatchObject({ days: {}, items: {} })
  })

  it('stays short enough to share even with the whole course practised', async () => {
    let p: Progress = NEW_PROGRESS
    const ids = [...new Set(LESSONS.flatMap((l) => l.items))]
    for (const id of ids) p = answer(p, [id], true, 1500, 3000, 1_764_000_000_000)
    for (const l of LESSONS) p = finishLesson(p, l.id, false)
    const code = await encode(p)
    expect(ids.length).toBeGreaterThan(500)
    expect(code.length).toBeLessThan(12_000)
  })

  it('merges: the further-along record wins, days are not counted twice', () => {
    const a = practised()
    let b: Progress = { ...NEW_PROGRESS, days: { '2026-11-29': 40, '2026-11-20': 5 }, goal: 80, blitzBest: 4 }
    b = finishLesson(finishLesson(b, 'iv-c', false), 'iv-c', false)
    b = answer(b, ['iv:M3:0'], true, 1000, 3000, 1_764_000_100_000)
    b = answer(b, ['iv:M3:0'], true, 1000, 3000, 1_764_000_200_000)

    const m = merge(a, b)
    expect(m.days).toEqual({ '2026-11-28': 30, '2026-11-29': 40, '2026-11-20': 5 })
    expect(m.lessons['iv-c']).toEqual({ done: 2, perfect: true })
    expect(m.items['iv:M3:0'].attempts).toBe(2) // b practised it more
    expect(m.items['iv:m7:0']).toEqual(a.items['iv:m7:0']) // only a had it
    expect(m.blitzBest).toBe(9)
    expect(m.goal).toBe(a.goal) // this device's settings stay
    expect(merge(m, b)).toEqual(m) // receiving the same link again changes nothing
    expect(merge(b, a).days).toEqual(m.days)
  })
})
