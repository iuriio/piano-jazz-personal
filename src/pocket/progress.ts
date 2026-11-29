import { recordAnswer, type SpeedStats } from '../drills/speed'
import { isIntroduced, isKnown, reschedule, type Outcome } from '../drills/focus'
import { LESSONS, UNITS, type Lesson } from './course'
import { exerciseFor, pairsFor, type Exercise, type Kind } from './items'
import { shuffle } from './music'

// What pocket remembers: XP by day (the streak and the daily goal come from
// it), how often each lesson was finished, and each item on the same spaced
// repetition as the keyboard drills (drills/focus.ts) — a fast answer pushes
// it further away, a miss brings it back within seconds.
//
// Pure functions over a plain object; App.tsx keeps it in localStorage.

export type LessonRecord = { done: number; perfect: boolean }

export type Progress = {
  version: 1
  /** Local date "2026-11-29" -> XP earned that day. */
  days: Record<string, number>
  lessons: Record<string, LessonRecord>
  items: SpeedStats
  goal: number
  blitzBest: number
  sound: boolean
}

export const GOALS = [
  { xp: 20, label: 'casual' },
  { xp: 40, label: 'regular' },
  { xp: 80, label: 'serious' },
]

export const NEW_PROGRESS: Progress = { version: 1, days: {}, lessons: {}, items: {}, goal: 40, blitzBest: 0, sound: true }

/** Completions that fill a lesson's crown. */
export const CROWN = 3

export const XP = { right: 2, fast: 1, lesson: 5, perfect: 5 }

export const LESSON_SIZE = 10

// ---- days -------------------------------------------------------------------------

export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function shiftDay(key: string, by: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + by))
}

/**
 * Days in a row with XP, counting back from today. A streak is not broken
 * until a whole day passes without practice: before today's first lesson, it
 * still counts up to yesterday.
 */
export function streak(days: Record<string, number>, today: string): number {
  let day = (days[today] ?? 0) > 0 ? today : shiftDay(today, -1)
  let n = 0
  while ((days[day] ?? 0) > 0) {
    n++
    day = shiftDay(day, -1)
  }
  return n
}

/** The seven days ending today, oldest first, with whether each had practice. */
export function week(days: Record<string, number>, today: string): { key: string; xp: number; today: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = shiftDay(today, i - 6)
    return { key, xp: days[key] ?? 0, today: key === today }
  })
}

export function addXp(p: Progress, today: string, xp: number): Progress {
  return { ...p, days: { ...p.days, [today]: (p.days[today] ?? 0) + xp } }
}

export const totalXp = (p: Progress) => Object.values(p.days).reduce((s, x) => s + x, 0)

// ---- lessons -----------------------------------------------------------------------

/** Within a unit the lessons open one after another; every unit's first lesson is open. */
export function isOpen(p: Progress, lessonId: string): boolean {
  for (const u of UNITS) {
    const i = u.lessons.findIndex((l) => l.id === lessonId)
    if (i < 0) continue
    return i === 0 || (p.lessons[u.lessons[i - 1].id]?.done ?? 0) > 0
  }
  return false
}

/** The lesson to point at: the first open one not yet done, else the least-crowned. */
export function nextLesson(p: Progress): Lesson {
  const fresh = LESSONS.find((l) => isOpen(p, l.id) && !(p.lessons[l.id]?.done))
  if (fresh) return fresh
  return [...LESSONS].sort((a, b) => (p.lessons[a.id]?.done ?? 0) - (p.lessons[b.id]?.done ?? 0))[0]
}

export function finishLesson(p: Progress, lessonId: string, perfect: boolean): Progress {
  const prev = p.lessons[lessonId] ?? { done: 0, perfect: false }
  return { ...p, lessons: { ...p.lessons, [lessonId]: { done: prev.done + 1, perfect: prev.perfect || perfect } } }
}

/** Testing out of a unit up to a lesson: every lesson before it counts as done once. */
export function testOut(p: Progress, lessonId: string): Progress {
  const unit = UNITS.find((u) => u.lessons.some((l) => l.id === lessonId))
  if (!unit) return p
  const lessons = { ...p.lessons }
  for (const l of unit.lessons) {
    if (l.id === lessonId) break
    lessons[l.id] = lessons[l.id]?.done ? lessons[l.id] : { done: 1, perfect: false }
  }
  return { ...p, lessons }
}

/** The pool for testing out at a lesson: every lesson of its unit up to and including it. */
export function testPool(lessonId: string): string[] {
  const unit = UNITS.find((u) => u.lessons.some((l) => l.id === lessonId))
  if (!unit) return []
  const upTo = unit.lessons.findIndex((l) => l.id === lessonId)
  return unit.lessons.slice(0, upTo + 1).flatMap((l) => l.items)
}

// ---- items -------------------------------------------------------------------------

export const levelOf = (p: Progress, id: string): number => p.items[id]?.level ?? 0

export function outcomeOf(ok: boolean, ms: number, fastMs: number): Outcome {
  if (!ok) return 'miss'
  return ms <= fastMs ? 'fast' : 'slow'
}

/** Records a first answer against each of its items. */
export function answer(p: Progress, items: readonly string[], ok: boolean, ms: number, fastMs: number, now: number): Progress {
  let stats = p.items
  const outcome = outcomeOf(ok, ms, fastMs)
  for (const id of items) {
    stats = recordAnswer(stats, id, ok, ms)
    stats = { ...stats, [id]: reschedule(stats[id], outcome, now) }
  }
  return { ...p, items: stats }
}

/** Items seen before that are due again, most overdue first. */
export function dueItems(p: Progress, now: number): string[] {
  return Object.entries(p.items)
    .filter(([, e]) => isIntroduced(e) && (e.dueAt ?? 0) <= now)
    .sort(([, a], [, b]) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
    .map(([id]) => id)
}

/** Every item that has been asked, for blitz and review. */
export function seenItems(p: Progress): string[] {
  return Object.keys(p.items).filter((id) => isIntroduced(p.items[id]))
}

/**
 * The items a run of a lesson asks, in order. Weak and new ones first: an
 * item missed last time, then new ones in the pool's own order (it is the
 * curriculum), then due reviews, then the rest at random. Never the same
 * item twice in a row.
 */
export function pickItems(p: Progress, pool: readonly string[], n: number, now: number, rand: () => number): string[] {
  const e = (id: string) => p.items[id]
  const missed = pool.filter((id) => e(id) && !e(id)!.lastOk)
  const fresh = pool.filter((id) => !isIntroduced(e(id)))
  const learning = pool.filter((id) => isIntroduced(e(id)) && !isKnown(e(id)) && e(id)!.lastOk)
  const due = pool.filter((id) => isKnown(e(id)) && (e(id)!.dueAt ?? 0) <= now)
  const rest = pool.filter((id) => isKnown(e(id)) && (e(id)!.dueAt ?? 0) > now)

  // At most half the lesson is new: new things stick between things you know.
  const newCap = Math.max(3, Math.ceil(n / 2))
  const ordered = [
    ...shuffle(missed, rand),
    ...fresh.slice(0, newCap),
    ...shuffle(learning, rand),
    ...shuffle(due, rand),
    ...shuffle(rest, rand),
    ...fresh.slice(newCap),
  ]
  const unique = [...new Set(ordered)]
  const chosen = unique.slice(0, n)
  // A small pool (the ear lessons have two items) goes round again.
  while (chosen.length < n && unique.length) chosen.push(unique[chosen.length % unique.length])
  return spread(shuffle(chosen, rand), rand)
}

/** Reorders so no item comes twice in a row where that can be helped. */
function spread(ids: string[], rand: () => number): string[] {
  const out: string[] = []
  const left = [...ids]
  while (left.length) {
    const i = left.findIndex((id) => id !== out[out.length - 1])
    out.push(...left.splice(i < 0 ? Math.floor(rand() * left.length) : i, 1))
  }
  return out
}

/** A full run: exercises for the chosen items, with a match-the-pairs round in the middle when the pool has one. */
export function buildRun(
  p: Progress,
  pool: readonly string[],
  now: number,
  rand: () => number,
  opts: { size?: number; kinds?: readonly Kind[] } = {},
): Exercise[] {
  const size = opts.size ?? LESSON_SIZE
  const ids = pickItems(p, pool, size, now, rand)
  const run = ids.map((id) => exerciseFor(id, { level: levelOf(p, id), pool, kinds: opts.kinds }, rand))
  if (!opts.kinds && run.length >= 6 && rand() < 0.6) {
    const pairs = pairsFor(pool, rand)
    if (pairs) run.splice(Math.floor(run.length / 2), 1, pairs)
  }
  return run
}

// ---- storage -----------------------------------------------------------------------

const KEY = 'keytrainer.pocket.v1'

export function load(): Progress {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw && typeof raw === 'object' && (raw as Progress).version === 1) return { ...NEW_PROGRESS, ...(raw as Progress) }
  } catch {
    // Blocked or corrupt storage: start fresh rather than not start.
  }
  return NEW_PROGRESS
}

export function save(p: Progress): Progress {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Private window: the lesson still runs, it just forgets.
  }
  return p
}
