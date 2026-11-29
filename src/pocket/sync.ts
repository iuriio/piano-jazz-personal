import type { SpeedEntry, SpeedStats } from '../drills/speed'
import { NEW_PROGRESS, type LessonRecord, type Progress } from './progress'

// Moving progress between devices with no server: the progress rides inside a
// link, https://keytrainer.iuri.io/pocket/#sync=<code>. It sits after the #, so
// it never reaches a server. The code is the progress packed small and
// deflated, then base64url:
//
//   p1.<deflate-raw, base64url>   where CompressionStream exists (every current browser)
//   p0.<json, base64url>          where it does not
//
// Receiving MERGES, never replaces: of each day, lesson and question the
// further-along record wins. A link can go both ways, any number of times,
// and nothing is lost.

export const SYNC_PARAM = 'sync'

/** Per item: [id, level, dueAt in minutes, attempts, correct, lastOk, lastMs, bestMs]. */
type PackedItem = [string, number, number, number, number, 0 | 1, number, number]

type Packed = {
  d: Record<string, number>
  l: Record<string, [number, 0 | 1]>
  i: PackedItem[]
  b: number
}

export function pack(p: Progress): Packed {
  const l: Packed['l'] = {}
  for (const [id, r] of Object.entries(p.lessons)) l[id] = [r.done, r.perfect ? 1 : 0]
  const i: PackedItem[] = Object.entries(p.items).map(([id, e]) => [
    id,
    e.level ?? -1,
    e.dueAt === undefined ? -1 : Math.round(e.dueAt / 60000),
    e.attempts,
    e.correct,
    e.lastOk ? 1 : 0,
    Math.round(e.lastMs),
    e.bestMs === null ? -1 : Math.round(e.bestMs),
  ])
  return { d: p.days, l, i, b: p.blitzBest }
}

/** The packed form back into progress; anything malformed is dropped, not trusted. */
export function unpack(raw: unknown): Progress | null {
  if (!raw || typeof raw !== 'object') return null
  const x = raw as Partial<Packed>
  const days: Record<string, number> = {}
  for (const [k, v] of Object.entries(x.d ?? {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v > 0) days[k] = Math.round(v)
  const lessons: Record<string, LessonRecord> = {}
  for (const [k, v] of Object.entries(x.l ?? {})) if (Array.isArray(v) && Number.isFinite(v[0])) lessons[k] = { done: Math.max(0, Math.round(v[0])), perfect: v[1] === 1 }
  const items: SpeedStats = {}
  for (const it of Array.isArray(x.i) ? x.i : []) {
    if (!Array.isArray(it) || typeof it[0] !== 'string' || it.slice(1).some((n) => !Number.isFinite(n))) continue
    const [id, level, due, attempts, correct, lastOk, lastMs, bestMs] = it
    const e: SpeedEntry = { attempts, correct, lastOk: lastOk === 1, lastMs, bestMs: bestMs < 0 ? null : bestMs }
    if (level >= 0) e.level = level
    if (due >= 0) e.dueAt = due * 60000
    items[id] = e
  }
  return { ...NEW_PROGRESS, days, lessons, items, blitzBest: Number.isFinite(x.b) ? (x.b as number) : 0 }
}

// ---- merging ------------------------------------------------------------------------

/** The record of an item that has seen more practice; on a tie, the one due later. */
function furtherItem(a: SpeedEntry | undefined, b: SpeedEntry | undefined): SpeedEntry | undefined {
  if (!a) return b
  if (!b) return a
  if (a.attempts !== b.attempts) return a.attempts > b.attempts ? a : b
  return (a.dueAt ?? 0) >= (b.dueAt ?? 0) ? a : b
}

/**
 * Two devices' progress as one. Days take the larger XP, not the sum: the
 * same link received twice must not count a day twice. Settings (goal,
 * sound) stay as this device has them.
 */
export function merge(here: Progress, there: Progress): Progress {
  const days = { ...here.days }
  for (const [k, v] of Object.entries(there.days)) days[k] = Math.max(days[k] ?? 0, v)
  const lessons = { ...here.lessons }
  for (const [k, v] of Object.entries(there.lessons)) {
    const h = lessons[k]
    lessons[k] = h ? { done: Math.max(h.done, v.done), perfect: h.perfect || v.perfect } : v
  }
  const items: SpeedStats = { ...here.items }
  for (const [k, v] of Object.entries(there.items)) items[k] = furtherItem(items[k], v)!
  return { ...here, days, lessons, items, blitzBest: Math.max(here.blitzBest, there.blitzBest) }
}

// ---- the code ----------------------------------------------------------------------

function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

export async function encode(p: Progress): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(pack(p)))
  if (typeof CompressionStream === 'undefined') return `p0.${toBase64Url(json)}`
  return `p1.${toBase64Url(await through(json, new CompressionStream('deflate-raw')))}`
}

/** A code, or a whole link with one in it, back into progress. Null when it is not one. */
export async function decode(input: string): Promise<Progress | null> {
  const m = /(?:^|=)(p[01])\.([A-Za-z0-9_-]+)/.exec(input.trim())
  if (!m) return null
  try {
    let bytes = fromBase64Url(m[2])
    if (m[1] === 'p1') {
      if (typeof DecompressionStream === 'undefined') return null
      bytes = await through(bytes, new DecompressionStream('deflate-raw'))
    }
    return unpack(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}

export function linkFor(code: string, origin = location.origin): string {
  return `${origin}/pocket/#${SYNC_PARAM}=${code}`
}

/** A one-line summary of some progress, for the import screen. */
export function summary(p: Progress): { xp: number; lessons: number; known: number; days: number } {
  return {
    xp: Object.values(p.days).reduce((s, x) => s + x, 0),
    lessons: Object.values(p.lessons).filter((l) => l.done > 0).length,
    known: Object.values(p.items).filter((e) => (e.level ?? 0) >= 3).length,
    days: Object.keys(p.days).length,
  }
}
