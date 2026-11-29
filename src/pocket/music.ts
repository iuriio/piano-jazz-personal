import { Note } from 'tonal'
import { glyph } from '../drills/spell'

// Small helpers the pocket exercises share: pitch classes, names on screen,
// chord symbols as a lead sheet writes them.

export const pcOf = (n: number) => ((n % 12) + 12) % 12

/** Pitch class of a note name, ASCII or with glyphs: "Bb", "B♭". */
export function chromaOf(name: string): number {
  return Note.chroma(ascii(name)) ?? 0
}

/** Glyphs back to ASCII, for tonal: "B♭" -> "Bb". */
export function ascii(name: string): string {
  return name.replace(/♭/g, 'b').replace(/♯/g, '#')
}

/**
 * The note an interval above a root, spelled as counted: the 3rd of F♯maj7 is
 * A♯ and its 7th E♯, the 3rd of A♭m7 is C♭. Only double accidentals become the
 * plain key (the 7th of C°7 reads A, not B𝄫). The keyboard app's drills
 * simplify E♯ and C♭ too; here the spelling is the point of half the questions.
 */
export function spell(root: string, interval: string): string {
  const n = Note.pitchClass(Note.transpose(ascii(root), interval))
  return /bb|##/.test(n) ? Note.simplify(n) : n
}

/** A note name for the screen: "Bb" -> "B♭". */
export const show = glyph

/**
 * A chord symbol for the screen, the way the rest of the app writes it:
 * "Bbm7b5" -> "B♭ø", "Ebdim7" -> "E♭°7", "G7b9" -> "G7♭9".
 */
export function showChord(symbol: string): string {
  const m = /^([A-G][b#]?)(.*)$/.exec(symbol)
  if (!m) return symbol
  const suffix = m[2]
    .replace(/^m7b5$/, 'ø')
    .replace(/^dim7$/, '°7')
    .replace(/b(\d)/g, '♭$1')
    .replace(/#(\d)/g, '♯$1')
  return show(m[1]) + suffix
}

/** The lowest white key at or below a MIDI note. */
export function whiteFloor(midi: number): number {
  return isBlack(midi) ? midi - 1 : midi
}

/** The highest white key at or above a MIDI note. */
export function whiteCeil(midi: number): number {
  return isBlack(midi) ? midi + 1 : midi
}

export function isBlack(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(pcOf(midi))
}

/** Fisher–Yates on a copy. */
export function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function pick<T>(xs: readonly T[], rand: () => number): T {
  return xs[Math.floor(rand() * xs.length)]
}

/** Distinct values, keeping the first of each by key. */
export function distinctBy<T>(xs: readonly T[], key: (x: T) => string | number): T[] {
  const seen = new Set<string | number>()
  return xs.filter((x) => {
    const k = key(x)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
