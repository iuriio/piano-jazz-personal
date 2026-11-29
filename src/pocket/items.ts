import { CHART_BY_ID } from '../drills/improv'
import { INTERVALS, type IntervalDef } from '../drills/intervals'
import { CHORDS, chordSemitones, type ChordDef } from '../drills/sevenths'
import { ROOT_NAMES } from '../drills/spell'
import { FORM_BY_ID, KEY_CHAIN, chordSymbols, keyName, targetNotes, type Tonality } from '../drills/twoFiveOne'
import { chartKey, symbolFor, type PlanKey } from '../accompany/progression'
import { chordLabel } from '../theory'
import { VOICINGS, VOICING_BY_ID, degreeInterval, degreeToSemitones, voicingHands, type Quality } from '../voicings'
import {
  SCALE_BY_ID,
  lookalikes,
  ordinal,
  parentRoot,
  plainNotes,
  scaleName,
  scaleNotes,
  scaleSemitones,
  wrongNote,
  type ScaleDef,
} from './scales'
import { chromaOf, distinctBy, pcOf, pick, show, showChord, shuffle, spell, whiteCeil, whiteFloor } from './music'

const noteAbove = spell

// Every question pocket asks, generated from the same tables the keyboard app
// drills from. An ITEM is one fact to know ("the minor 7th above F♯",
// "Rootless A on F7"); an EXERCISE is one way of asking it (pick the note, tap
// it on the keys, spell it with tiles, true or false). The same item comes back
// in different exercises, harder ones once it is known better.
//
// Item ids are "family:...", e.g. "iv:m7:6", "vo:rootless-a:7:5". Everything
// here is pure: pass a seeded `rand` and the same exercise comes out.

// ---- exercises ------------------------------------------------------------------

/** Notes to play, each event at `at` seconds from the start. */
export type Sound = { events: { notes: number[]; at: number; dur: number }[] }

/** A static picture of keys: right hand in the accent, left hand in the second hue. */
export type Picture = { low: number; high: number; rh: number[]; lh?: number[] }

/** A lead sheet with one slot left blank. */
export type ChartView = { title: string; bars: string[][]; blank: [number, number] }

export type Prompt = {
  /** The instruction, small: "Pick the note". */
  ask: string
  /** The question itself, large: "minor 7th above F♯". */
  big?: string
  /** A line under it. */
  sub?: string
  sound?: Sound
  picture?: Picture
  chart?: ChartView
  /** A hand-written card held up to you: "What scale is this?" and a row of notes. */
  card?: { title: string; notes: string[] }
}

type Base = {
  /** The items the answer is recorded against. */
  items: string[]
  prompt: Prompt
  /** Said after the answer, right or wrong. */
  explain: string
  /** At or under this, a right answer is fast. */
  fastMs: number
}

/** `notes`: the options are the notes on the card, in its order, as a row of small buttons. */
export type Choice = Base & { kind: 'choice'; options: string[]; answer: number; layout?: 'notes' }
/** pc: the pitch classes, any octave, any order. shape: exactly these notes, moved by octaves. */
export type Keys = Base & {
  kind: 'keys'
  mode: 'pc' | 'shape'
  target: number[]
  low: number
  high: number
  /** Keys marked as a reference (the root an interval is counted from). */
  marks: number[]
  /** Where to show the answer after a miss. */
  reveal: number[]
}
export type Tiles = Base & { kind: 'tiles'; bank: string[]; answer: string[] }
export type TrueFalse = Base & { kind: 'tf'; truth: boolean }
export type Pairs = Base & { kind: 'pairs'; pairs: [string, string][] }

export type Exercise = Choice | Keys | Tiles | TrueFalse | Pairs
export type Kind = Exercise['kind']

export type Ctx = {
  /** How well the item is known: 0 new … 3+ known. Harder exercises come with it. */
  level: number
  /** The other items in the lesson, for distractors that belong together. */
  pool: readonly string[]
  /** Only these kinds (blitz keeps to the quick ones). */
  kinds?: readonly Kind[]
}

type Builder = { w: number; kind: Kind; make: () => Exercise }

const FAST = { quick: 3000, ear: 6000, build: 8000, chart: 6000, pairs: 15000 }

/** The keyboard the pitch-class questions are answered on: C4 to E5. */
export const PC_LOW = 60
export const PC_HIGH = 76

function choose(builders: Builder[], ctx: Ctx, rand: () => number): Exercise {
  const allowed = builders.filter((b) => b.w > 0 && (!ctx.kinds || ctx.kinds.includes(b.kind)))
  const list = allowed.length ? allowed : builders
  const total = list.reduce((s, b) => s + b.w, 0)
  let r = rand() * total
  for (const b of list) {
    r -= b.w
    if (r <= 0) return b.make()
  }
  return list[list.length - 1].make()
}

/** A choice with the answer shuffled in among the distractors. */
function choice(base: Omit<Base, 'fastMs'> & { fastMs?: number }, answer: string, wrong: string[], rand: () => number): Choice {
  const options = shuffle(distinctBy([answer, ...wrong.filter((w) => w !== answer)], (x) => x).slice(0, 4), rand)
  return { kind: 'choice', fastMs: FAST.quick, ...base, options, answer: options.indexOf(answer) }
}

function trueFalse(base: Omit<Base, 'fastMs'>, statement: (s: string) => string, right: string, wrong: string, rand: () => number): TrueFalse {
  const truth = rand() < 0.5
  return {
    kind: 'tf',
    fastMs: FAST.quick,
    ...base,
    prompt: { ...base.prompt, big: statement(truth ? right : wrong) },
    truth,
  }
}

/** Keeps the near-the-goal number of a pitch class inside the pc keyboard. */
function inPcRange(midi: number): number {
  let m = midi
  while (m > PC_HIGH) m -= 12
  while (m < PC_LOW) m += 12
  return m
}

// ---- intervals: "iv:<interval>:<root pc>" ---------------------------------------

const IV = new Map(INTERVALS.map((i) => [i.id, i]))
const ivAt = (semis: number) => INTERVALS.find((i) => i.semitones === semis)

/** Intervals one and two half steps either side: the believable wrong answers. */
function neighbours(iv: IntervalDef): IntervalDef[] {
  return [-1, 1, -2, 2, -3, 3]
    .map((d) => ivAt(iv.semitones + d))
    .filter((i): i is IntervalDef => i !== undefined)
}

function intervalItem(row: string, pc: number, ctx: Ctx, rand: () => number): Exercise {
  const iv = IV.get(row) ?? INTERVALS[0]
  const root = ROOT_NAMES[pc]
  const answer = noteAbove(root, iv.tonal)
  const items = [`iv:${row}:${pc}`]
  const explain = `${show(answer)} is a ${iv.name} above ${show(root)} — ${iv.semitones} half steps.`
  const wrongNotes = distinctBy(
    neighbours(iv).map((n) => noteAbove(root, n.tonal)),
    chromaOf,
  ).filter((n) => chromaOf(n) !== chromaOf(answer))
  const lvl = ctx.level

  const rootMidi = PC_LOW + pc
  let answerMidi = rootMidi + iv.semitones
  if (answerMidi > PC_HIGH) answerMidi -= 12

  return choose(
    [
      {
        w: lvl < 2 ? 3 : 1,
        kind: 'choice',
        make: () =>
          choice(
            { items, prompt: { ask: 'Pick the note', big: `${iv.name} above ${show(root)}` }, explain },
            show(answer),
            shuffle(wrongNotes, rand).slice(0, 3).map(show),
            rand,
          ),
      },
      {
        w: lvl < 1 ? 1 : 3,
        kind: 'keys',
        make: () => ({
          kind: 'keys',
          items,
          prompt: { ask: 'Tap it on the keys', big: `${iv.name} above ${show(root)}`, sub: 'Any octave.' },
          explain,
          fastMs: FAST.quick,
          mode: 'pc',
          target: [pcOf(pc + iv.semitones)],
          low: PC_LOW,
          high: PC_HIGH,
          marks: [rootMidi],
          reveal: [answerMidi],
        }),
      },
      {
        w: lvl < 1 ? 0 : 2,
        kind: 'choice',
        make: () =>
          choice(
            { items, prompt: { ask: 'Name the interval', big: `${show(root)} up to ${show(answer)}` }, explain },
            iv.name,
            shuffle(neighbours(iv), rand).slice(0, 3).map((n) => n.name),
            rand,
          ),
      },
      {
        w: 1,
        kind: 'tf',
        make: () =>
          trueFalse(
            { items, prompt: { ask: 'True or false?' }, explain },
            (n) => `${show(n)} is a ${iv.name} above ${show(root)}`,
            answer,
            pick(wrongNotes, rand),
            rand,
          ),
      },
    ],
    ctx,
    rand,
  )
}

// ---- seventh chords: "ch:<chord>:<root pc>" -------------------------------------

const CH = new Map(CHORDS.map((c) => [c.id, c]))

function spellChord(chord: ChordDef, pc: number): string[] {
  const root = ROOT_NAMES[pc]
  return chord.intervals.map((i) => noteAbove(root, i))
}

const symbolOf = (chord: ChordDef, pc: number) => show(ROOT_NAMES[pc]) + chord.suffix

/** The notes of a chord on the pc keyboard, root position from the root up as far as it fits. */
function chordOnKeys(chord: ChordDef, pc: number): number[] {
  return chordSemitones(chord).map((s) => inPcRange(PC_LOW + pc + s))
}

/** Wrong chord tones a real mistake makes: the other third, fifth or seventh. */
function wrongTones(chord: ChordDef, pc: number): string[] {
  const root = ROOT_NAMES[pc]
  const want = new Set(chordSemitones(chord).map((s) => pcOf(pc + s)))
  return distinctBy(
    ['3m', '3M', '5d', '5P', '5A', '7m', '7M', '6M', '4P'].map((i) => noteAbove(root, i)),
    chromaOf,
  ).filter((n) => !want.has(chromaOf(n)))
}

function siblings(pool: readonly string[], family: string, fallback: string[]): string[] {
  const rows = distinctBy(
    pool.filter((id) => id.startsWith(`${family}:`)).map((id) => id.split(':')[1]),
    (x) => x,
  )
  return rows.length >= 3 ? rows : fallback
}

function chordItem(row: string, pc: number, ctx: Ctx, rand: () => number): Exercise {
  const chord = CH.get(row) ?? CHORDS[0]
  const symbol = symbolOf(chord, pc)
  const notes = spellChord(chord, pc)
  const items = [`ch:${row}:${pc}`]
  const explain = `${symbol} = ${notes.map(show).join(' ')}`
  const lvl = ctx.level
  const others = siblings(ctx.pool, 'ch', ['maj7', 'm7', '7', 'm7b5'])
    .filter((r) => r !== row)
    .map((r) => CH.get(r)!)
    .filter(Boolean)

  return choose(
    [
      {
        w: lvl < 1 ? 1 : 3,
        kind: 'keys',
        make: () => ({
          kind: 'keys',
          items,
          prompt: { ask: 'Build the chord', big: symbol, sub: 'Any octave, any order.' },
          explain,
          fastMs: FAST.build,
          mode: 'pc',
          target: chordSemitones(chord).map((s) => pcOf(pc + s)),
          low: PC_LOW,
          high: PC_HIGH,
          marks: [],
          reveal: chordOnKeys(chord, pc),
        }),
      },
      {
        w: 2,
        kind: 'tiles',
        make: () => {
          const extra = shuffle(wrongTones(chord, pc), rand).slice(0, 3)
          return {
            kind: 'tiles',
            items,
            prompt: { ask: 'Spell it from the root up', big: symbol },
            explain,
            fastMs: FAST.build,
            bank: shuffle([...notes, ...extra].map(show), rand),
            answer: notes.map(show),
          }
        },
      },
      {
        w: lvl < 2 ? 2 : 1,
        kind: 'choice',
        make: () =>
          choice(
            {
              items,
              prompt: {
                ask: 'Which chord is this?',
                big: notes.map(show).join('  '),
                picture: { low: PC_LOW, high: PC_HIGH, rh: chordOnKeys(chord, pc) },
              },
              explain,
            },
            symbol,
            shuffle(others, rand).slice(0, 3).map((c) => symbolOf(c, pc)),
            rand,
          ),
      },
      {
        w: 1,
        kind: 'tf',
        make: () =>
          trueFalse(
            { items, prompt: { ask: 'True or false?' }, explain },
            (n) => `${show(n)} is in ${symbol}`,
            pick(notes.slice(1), rand),
            pick(wrongTones(chord, pc), rand),
            rand,
          ),
      },
    ],
    ctx,
    rand,
  )
}

// ---- guide tones: "gt:<chord>:<root pc>" ----------------------------------------

function guideOf(chord: ChordDef, pc: number, rootName: string = ROOT_NAMES[pc]) {
  const root = rootName.replace(/♭/g, 'b').replace(/♯/g, '#')
  return { root, third: noteAbove(root, chord.intervals[1]), fifth: noteAbove(root, chord.intervals[2]), seventh: noteAbove(root, chord.intervals[3]) }
}

function guideItem(row: string, pc: number, ctx: Ctx, rand: () => number): Exercise {
  const chord = CH.get(row) ?? CHORDS[0]
  const symbol = symbolOf(chord, pc)
  const g = guideOf(chord, pc)
  const items = [`gt:${row}:${pc}`]
  const explain = `${symbol}: the 3rd is ${show(g.third)}, the 7th is ${show(g.seventh)}.`
  const altThird = noteAbove(g.root, chord.intervals[1] === '3m' ? '3M' : '3m')
  const altSeventh = noteAbove(g.root, chord.intervals[3] === '7M' ? '7m' : '7M')
  const lvl = ctx.level
  const ask = (which: 'third' | 'seventh') =>
    which === 'third'
      ? choice(
          { items, prompt: { ask: 'Guide tone', big: `the 3rd of ${symbol}` }, explain },
          show(g.third),
          [altThird, g.fifth, g.seventh].map(show),
          rand,
        )
      : choice(
          { items, prompt: { ask: 'Guide tone', big: `the 7th of ${symbol}` }, explain },
          show(g.seventh),
          [altSeventh, noteAbove(g.root, '6M'), g.third].map(show),
          rand,
        )

  return choose(
    [
      { w: lvl < 2 ? 2 : 1, kind: 'choice', make: () => ask('third') },
      { w: lvl < 2 ? 2 : 1, kind: 'choice', make: () => ask('seventh') },
      {
        w: lvl < 1 ? 1 : 3,
        kind: 'keys',
        make: () => ({
          kind: 'keys',
          items,
          prompt: { ask: 'Tap the 3rd and the 7th', big: symbol, sub: 'Just the two guide tones.' },
          explain,
          fastMs: FAST.build,
          mode: 'pc',
          target: [chromaOf(g.third), chromaOf(g.seventh)],
          low: PC_LOW,
          high: PC_HIGH,
          marks: [],
          reveal: [inPcRange(PC_LOW + chromaOf(g.third)), inPcRange(PC_LOW + chromaOf(g.seventh))],
        }),
      },
      {
        w: 1,
        kind: 'tf',
        make: () => {
          const which = rand() < 0.5 ? 'third' : 'seventh'
          const right = which === 'third' ? g.third : g.seventh
          const wrong = which === 'third' ? pick([altThird, g.seventh], rand) : pick([altSeventh, g.third], rand)
          return trueFalse(
            { items, prompt: { ask: 'True or false?' }, explain },
            (n) => `${show(n)} is the ${which === 'third' ? '3rd' : '7th'} of ${symbol}`,
            right,
            wrong,
            rand,
          )
        },
      },
    ],
    ctx,
    rand,
  )
}

// ---- guide tone lines through a 2-5-1: "gl:<tonality>:<tonic pc>" ---------------

const TWO_FIVE_ONE_QUALITIES: Record<Tonality, [string, string, string]> = {
  major: ['m7', '7', 'maj7'],
  minor: ['m7b5', '7', 'm7'],
}

function lineItem(tonality: Tonality, tonic: number, ctx: Ctx, rand: () => number): Exercise {
  const syms = chordSymbols(tonality, tonic)
  const g = syms.map((s, i) => guideOf(CH.get(TWO_FIVE_ONE_QUALITIES[tonality][i])!, chromaOf(rootOf(s)), rootOf(s)))
  const items = [`gl:${tonality}:${tonic}`]
  const lineFrom7 = [g[0].seventh, g[1].third, g[2].seventh]
  const lineFrom3 = [g[0].third, g[1].seventh, g[2].third]
  const resolve = tonality === 'minor' ? 'The 7th steps down into the next 3rd (into a minor I, a whole step)' : 'The 7th falls a half step into the next 3rd'
  const explain = `${resolve}; the 3rd stays and becomes the next 7th. ${syms.join(' → ')}: ${lineFrom7.map(show).join(' → ')} and ${lineFrom3.map(show).join(' → ')}.`

  const moves = (step: 0 | 1) => {
    const from = g[step].seventh
    const to = g[step + 1].third
    // Every step it could take within a whole step, but the one it does.
    const wrong = [from, noteAbove(from, '-2m'), noteAbove(from, '-2M'), noteAbove(from, '2m')].filter((n) => chromaOf(n) !== chromaOf(to))
    return choice(
      { items, prompt: { ask: 'Voice leading', big: `${syms[step]} → ${syms[step + 1]}`, sub: `Where does ${show(from)}, the 7th of ${syms[step]}, go?` }, explain },
      show(to),
      wrong.map(show),
      rand,
    )
  }

  return choose(
    [
      { w: 2, kind: 'choice', make: () => moves(0) },
      { w: 2, kind: 'choice', make: () => moves(1) },
      {
        w: 2,
        kind: 'choice',
        make: () =>
          choice(
            {
              items,
              prompt: { ask: 'Voice leading', big: `${syms[0]} → ${syms[1]}`, sub: `${show(g[0].third)}, the 3rd of ${syms[0]}, stays. What is it on ${syms[1]}?` },
              explain,
            },
            'the 7th',
            ['the 3rd', 'the 5th', 'the 9th'],
            rand,
          ),
      },
      {
        w: ctx.level < 1 ? 1 : 3,
        kind: 'tiles',
        make: () => {
          const fromSeventh = rand() < 0.5
          const answer = (fromSeventh ? lineFrom7 : lineFrom3).map(show)
          const line = fromSeventh ? lineFrom7 : lineFrom3
          const extra = [noteAbove(line[0], '2m'), noteAbove(line[2], '-2m')].map(show).filter((n) => !answer.includes(n))
          return {
            kind: 'tiles',
            items,
            prompt: {
              ask: 'Build the guide tone line',
              big: syms.join(' → '),
              sub: `Start on the ${fromSeventh ? '7th' : '3rd'} of ${syms[0]}, one note per chord.`,
            },
            explain,
            fastMs: FAST.build,
            bank: shuffle([...answer, ...extra], rand),
            answer,
          }
        },
      },
    ],
    ctx,
    rand,
  )
}

// ---- the 2-5-1 in a key: "kf:<tonality>:<tonic pc>" -----------------------------

const rootOf = (symbol: string) => /^[A-G][♭♯]?/.exec(symbol)?.[0] ?? symbol
const ROLE = ['ii', 'V', 'I'] as const
const roleName = (tonality: Tonality, i: number) => (tonality === 'minor' ? ['iiø', 'V', 'i'][i] : ROLE[i])

function keyItem(tonality: Tonality, tonic: number, ctx: Ctx, rand: () => number): Exercise {
  const syms = chordSymbols(tonality, tonic)
  const key = keyName(tonality, tonic)
  const items = [`kf:${tonality}:${tonic}`]
  const explain = `${key}: ${syms.join(' – ')}`
  const [two, five, one] = syms.map(rootOf)
  const wrongChords =
    tonality === 'major'
      ? [`${two}7`, `${two}maj7`, `${five}m7`, `${five}maj7`, `${one}7`, `${one}m7`]
      : [`${two}m7`, `${five}m7`, `${one}maj7`, `${one}7`]
  const near = (d: number) => keyName(tonality, pcOf(tonic + d))

  return choose(
    [
      {
        w: ctx.level < 1 ? 1 : 3,
        kind: 'tiles',
        make: () => ({
          kind: 'tiles',
          items,
          prompt: { ask: `Build the ${tonality === 'minor' ? 'iiø–V–i' : 'ii–V–I'}`, big: key },
          explain,
          fastMs: FAST.build,
          bank: shuffle([...syms, ...shuffle(wrongChords, rand).slice(0, 3)], rand),
          answer: [...syms],
        }),
      },
      {
        w: 2,
        kind: 'choice',
        make: () =>
          choice(
            { items, prompt: { ask: 'Which key?', big: syms.join(' – ') }, explain },
            key,
            tonality === 'minor' ? [keyName('major', tonic), near(5), near(7)] : [near(5), near(7), near(2)],
            rand,
          ),
      },
      {
        w: 2,
        kind: 'choice',
        make: () => {
          const i = Math.floor(rand() * 3)
          const other = chordSymbols(tonality, pcOf(tonic + 5))
          return choice(
            { items, prompt: { ask: 'Name the chord', big: `the ${roleName(tonality, i)} of ${key}` }, explain },
            syms[i],
            [...syms.filter((_, j) => j !== i), other[i]],
            rand,
          )
        },
      },
      {
        w: 1,
        kind: 'tf',
        make: () => {
          const wrongKey = near(pick([5, 7, 2], rand))
          return trueFalse(
            { items, prompt: { ask: 'True or false?' }, explain },
            (k) => `${syms[1]} is the V of ${k}`,
            key,
            wrongKey,
            rand,
          )
        },
      },
    ],
    ctx,
    rand,
  )
}

// ---- the lesson's walk through 12 keys: "wk:<step>" -----------------------------

/** The steps of KEY_CHAIN that follow the rule; step 5 is where the walk jumps a half step. */
export const WALK_STEPS = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]

function walkItem(step: number, _ctx: Ctx, rand: () => number): Exercise {
  const from = KEY_CHAIN[step]
  const to = KEY_CHAIN[step + 1]
  const one = chordSymbols('major', from)[2]
  const minorOne = rootOf(one) + 'm7'
  const items = [`wk:${step}`]
  const explain = `Land on ${one}, make it minor: ${minorOne} is the ii of ${keyName('major', to)} — a whole step down. Next: ${chordSymbols('major', to).join(' – ')}.`
  if (rand() < 0.5) {
    return choice(
      { items, prompt: { ask: 'The 12-key walk', big: `${one} → ${minorOne}`, sub: `${minorOne} is the ii of…` }, explain },
      keyName('major', to),
      [keyName('major', from), keyName('major', pcOf(from + 5)), keyName('major', pcOf(from + 7))],
      rand,
    )
  }
  return choice(
    { items, prompt: { ask: 'The 12-key walk', big: `You land on ${one}`, sub: 'What comes next?' }, explain },
    chordSymbols('major', to).join(' – '),
    [pcOf(from + 5), pcOf(from + 7), pcOf(to - 1)].map((k) => chordSymbols('major', k).join(' – ')),
    rand,
  )
}

// ---- voicings: "vo:<voicing>:<quality>:<root pc>" --------------------------------

/** Confusable neighbours first: the other position of the same family. */
const TWIN: Record<string, string> = {
  'shell-a': 'shell-b',
  'shell-b': 'shell-a',
  'rootless-a': 'rootless-b',
  'rootless-b': 'rootless-a',
  'crunch-1': 'crunch-2',
  'crunch-2': 'crunch-1',
  'fourths': 'so-what',
  'so-what': 'fourths',
  open: 'shell-b',
  'kenny-barron': 'so-what',
}

export function voicingNotes(id: string, quality: Quality, pc: number) {
  const v = VOICING_BY_ID.get(id) ?? VOICINGS[0]
  const hands = voicingHands(v, quality)
  const midi = (root: number, tokens: string[]) => tokens.map((d) => root + degreeToSemitones(d, quality)).sort((a, b) => a - b)
  // The right hand sits around middle C, whatever the root.
  let rootMidi = 48 + pc
  while (midi(rootMidi, hands.rh)[0] < 57) rootMidi += 12
  while (midi(rootMidi, hands.rh)[0] >= 69) rootMidi -= 12
  // Each note named as the degree it is, lowest first.
  const named = (tokens: string[]) =>
    tokens
      .map((d) => ({ midi: rootMidi + degreeToSemitones(d, quality), name: show(spell(ROOT_NAMES[pc], degreeInterval(d, quality))) }))
      .sort((a, b) => a.midi - b.midi)
      .map((n) => n.name)
  return {
    voicing: v,
    rootMidi,
    lh: midi(rootMidi, hands.lh),
    rh: midi(rootMidi, hands.rh),
    lhNames: named(hands.lh),
    rhNames: named(hands.rh),
  }
}

function voicingItem(id: string, quality: Quality, pc: number, ctx: Ctx, rand: () => number): Exercise {
  const { voicing, lh, rh, lhNames, rhNames } = voicingNotes(id, quality, pc)
  const symbol = showChord(chordLabel(pc, quality, 'lead'))
  const items = [`vo:${id}:${quality}:${pc}`]
  const explain = `${voicing.label} on ${symbol}: ${lhNames.join(' ')} | ${rhNames.join(' ')}. ${voicing.note ?? ''}`.trim()
  const lhSays = lh.length === 1 ? `Left hand plays ${lhNames[0]}.` : `Left hand: ${lhNames.join(' ')}.`

  const span = rh[rh.length - 1] - rh[0]
  const width = span <= 12 ? 19 : 26
  const offset = 1 + Math.floor(rand() * Math.max(1, width - span - 2))
  const low = whiteFloor(rh[0] - offset)
  const high = whiteCeil(low + width)

  const all = [...lh, ...rh]
  const pictureLow = whiteFloor(Math.min(...all) - 2)
  const pictureHigh = whiteCeil(Math.max(...all) + 2)

  const candidates = VOICINGS.filter((v) => v.qualities.includes(quality) && v.id !== id)
  const twin = candidates.find((v) => v.id === TWIN[id])
  const wrongLabels = distinctBy([...(twin ? [twin] : []), ...shuffle(candidates, rand)], (v) => v.id)
    .slice(0, 3)
    .map((v) => v.label)

  return choose(
    [
      {
        w: 3,
        kind: 'keys',
        make: () => ({
          kind: 'keys',
          items,
          prompt: {
            ask: `Right hand: ${voicing.label}`,
            big: symbol,
            sub: ctx.level < 1 && voicing.note ? `${lhSays} ${voicing.note}` : lhSays,
          },
          explain,
          fastMs: FAST.build,
          mode: 'shape',
          target: rh,
          low,
          high,
          marks: [],
          reveal: rh,
        }),
      },
      {
        w: 2,
        kind: 'choice',
        make: () =>
          choice(
            {
              items,
              prompt: { ask: 'Name that voicing', big: symbol, picture: { low: pictureLow, high: pictureHigh, rh, lh } },
              explain,
            },
            voicing.label,
            wrongLabels,
            rand,
          ),
      },
      {
        w: ctx.level < 1 ? 1 : 2,
        kind: 'tiles',
        make: () => {
          const extra = distinctBy(
            [noteAbove(ROOT_NAMES[pc], '5P'), noteAbove(ROOT_NAMES[pc], quality === 'm7' ? '3M' : '3m'), noteAbove(ROOT_NAMES[pc], '1P')].map(show),
            (x) => x,
          ).filter((n) => !rhNames.includes(n))
          return {
            kind: 'tiles',
            items,
            prompt: { ask: `Right hand of ${voicing.label}, bottom to top`, big: symbol, sub: lhSays },
            explain,
            fastMs: FAST.build,
            bank: shuffle([...rhNames, ...extra.slice(0, 2)], rand),
            answer: rhNames,
          }
        },
      },
    ],
    ctx,
    rand,
  )
}

// ---- ear: intervals "ei:<interval>", chords "eq:<chord>", 2-5-1 "ek:<tonality>",
//      shell position "es:<a|b>" ------------------------------------------------

const ring = (notes: number[], at: number, dur: number) => ({ notes, at, dur })

function earInterval(row: string, ctx: Ctx, rand: () => number): Exercise {
  const iv = IV.get(row) ?? INTERVALS[0]
  const root = 55 + Math.floor(rand() * 10)
  const top = root + iv.semitones
  const sound: Sound = { events: [ring([root], 0, 0.8), ring([top], 0.8, 0.9), ring([root, top], 1.9, 1.4)] }
  const items = [`ei:${row}`]
  const explain = `A ${iv.name}: ${iv.semitones} half steps.`
  const rows = siblings(ctx.pool, 'ei', neighbours(iv).map((n) => n.id)).filter((r) => r !== row)
  const wrong = shuffle(rows, rand).map((r) => IV.get(r)!.name)
  if (ctx.level >= 1 && rand() < 0.4 && !(ctx.kinds && !ctx.kinds.includes('keys'))) {
    // Ear to keys: the root is on the keys, find the note you heard.
    const rootPc = pcOf(root)
    return {
      kind: 'keys',
      items,
      prompt: { ask: 'Listen, then tap the top note', sub: 'The marked key is the bottom note.', sound },
      explain,
      fastMs: FAST.ear,
      mode: 'pc',
      target: [pcOf(top)],
      low: PC_LOW,
      high: PC_HIGH,
      marks: [PC_LOW + rootPc],
      reveal: [inPcRange(PC_LOW + rootPc + iv.semitones)],
    }
  }
  return { ...choice({ items, prompt: { ask: 'What interval do you hear?', sound }, explain }, iv.name, wrong, rand), fastMs: FAST.ear }
}

const FORMULA: Record<string, string> = {
  maj7: '1 3 5 7',
  m7: '1 ♭3 5 ♭7',
  '7': '1 3 5 ♭7',
  m7b5: '1 ♭3 ♭5 ♭7',
  dim7: '1 ♭3 ♭5 𝄫7',
  mMaj7: '1 ♭3 5 7',
  '6': '1 3 5 6',
  m6: '1 ♭3 5 6',
  '7#5': '1 3 ♯5 ♭7',
}

function earChord(row: string, ctx: Ctx, rand: () => number): Exercise {
  const chord = CH.get(row) ?? CHORDS[0]
  const root = 48 + Math.floor(rand() * 10)
  const notes = chordSemitones(chord).map((s) => root + s)
  const sound: Sound = {
    events: [ring(notes, 0, 1.4), ...notes.map((n, i) => ring([n], 1.5 + i * 0.32, 0.5)), ring(notes, 2.9, 1.6)],
  }
  const items = [`eq:${row}`]
  const rows = siblings(ctx.pool, 'eq', ['maj7', 'm7', '7', 'm7b5']).filter((r) => r !== row)
  const explain = `${chord.name}: ${FORMULA[chord.id] ?? ''}`
  return {
    ...choice({ items, prompt: { ask: 'What chord do you hear?', sound }, explain }, chord.name, shuffle(rows, rand).map((r) => CH.get(r)!.name), rand),
    fastMs: FAST.ear,
  }
}

function earTwoFiveOne(tonality: Tonality, _ctx: Ctx, rand: () => number): Exercise {
  const tonic = Math.floor(rand() * 12)
  const form = FORM_BY_ID.get('close')!
  const chords = [0, 1, 2].map((s) => targetNotes(form, tonality, tonic, s))
  const roots = [2, 7, 0].map((d) => 36 + pcOf(tonic + d))
  const sound: Sound = { events: chords.map((c, i) => ring([roots[i], ...c], i * 1.1, i === 2 ? 2 : 1.05)) }
  const syms = chordSymbols(tonality, tonic)
  return {
    ...choice(
      {
        items: [`ek:${tonality}`],
        prompt: { ask: 'Major or minor 2-5-1?', sound },
        explain: `${syms.join(' – ')}. ${tonality === 'minor' ? 'The ii is half-diminished and it lands on a minor chord.' : 'A minor 7 ii, landing on a major 7.'}`,
      },
      tonality === 'major' ? 'major  ii–V–I' : 'minor  iiø–V–i',
      [tonality === 'major' ? 'minor  iiø–V–i' : 'major  ii–V–I'],
      rand,
    ),
    fastMs: FAST.ear,
  }
}

function earShell(position: 'a' | 'b', _ctx: Ctx, rand: () => number): Exercise {
  const quality = pick<Quality>(['maj7', 'm7', '7'], rand)
  const pc = Math.floor(rand() * 12)
  const { lh, rh } = voicingNotes(position === 'a' ? 'shell-a' : 'shell-b', quality, pc)
  const notes = [lh[0] - 12, ...rh]
  const sound: Sound = { events: [ring(notes, 0, 1.3), ring(notes, 1.5, 1.6)] }
  const answer = position === 'a' ? '7th on top  (Shell A)' : '3rd on top  (Shell B)'
  const other = position === 'a' ? '3rd on top  (Shell B)' : '7th on top  (Shell A)'
  return {
    ...choice(
      {
        items: [`es:${position}`],
        prompt: { ask: 'Which note is on top?', sub: 'Root, then a shell: 3rd and 7th.', sound },
        explain: `${showChord(chordLabel(pc, quality, 'lead'))}, ${position === 'a' ? 'Shell A: the 3rd below the 7th' : 'Shell B: the 7th below the 3rd'}. Listen to the top: the 7th wants to fall, the 3rd sounds settled.`,
      },
      answer,
      [other],
      rand,
    ),
    fastMs: FAST.ear,
  }
}

// ---- changes: "fm:<chart>:<tonic pc>", numerals "nu:<numeral>:<tonic pc>" -------

export function chartSymbols(chartId: string, tonic: number): string[][][] {
  const chart = CHART_BY_ID.get(chartId)
  if (!chart) return []
  return chart.phrases.map((ph) => {
    const key = chartKey(tonic, ph)
    return ph.bars.map((bar) => bar.split(' ').map((t) => showChord(symbolFor(t, key, 2))))
  })
}

function formItem(chartId: string, tonic: number, ctx: Ctx, rand: () => number): Exercise {
  const chart = CHART_BY_ID.get(chartId)!
  const phrases = chartSymbols(chartId, tonic)
  const bars = phrases.flat()
  const slots = bars.flatMap((b, i) => b.map((_, j) => [i, j] as [number, number]))
  // Skip the very first chord: it is the key, and with it blank there is nothing to read from.
  const [bi, si] = pick(slots.slice(1), rand)
  const answer = bars[bi][si]
  const root = rootOf(answer)
  const inChart = distinctBy(bars.flat(), (x) => x).filter((s) => s !== answer)
  const wrong = shuffle(
    distinctBy([...['m7', '7', 'maj7'].map((q) => root + q).filter((s) => s !== answer), ...shuffle(inChart, rand)], (x) => x),
    rand,
  )
  const title = `${chart.label} in ${keyName('major', tonic).replace(' major', '')}`
  return {
    ...choice(
      {
        items: [`fm:${chartId}:${tonic}`],
        prompt: { ask: 'Fill in the chart', chart: { title, bars, blank: [bi, si] } },
        explain: `Bar ${bi + 1}: ${answer}. ${chart.note}`,
      },
      answer,
      wrong,
      rand,
    ),
    fastMs: FAST.chart,
  }
}

export const NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viiø', 'VI7', 'II7', 'III7']

const majorKey = (tonic: number): PlanKey => ({ center: tonic, mode: 'major', collectionPc: tonic })

function numeralItem(token: string, tonic: number, _ctx: Ctx, rand: () => number): Exercise {
  const key = majorKey(tonic)
  const sym = (t: string) => showChord(symbolFor(t, key, 2))
  const answer = sym(token)
  const keyLabel = keyName('major', tonic)
  const items = [`nu:${token}:${tonic}`]
  const others = shuffle(NUMERALS.filter((t) => t !== token && sym(t) !== answer), rand)
  const explain = `In ${keyLabel}, ${token} is ${answer}.`
  if (rand() < 0.5) {
    return choice({ items, prompt: { ask: 'Numerals', big: `${token} in ${keyLabel}` }, explain }, answer, others.map(sym), rand)
  }
  return choice({ items, prompt: { ask: 'Numerals', big: `${answer} in ${keyLabel}`, sub: 'is the…' }, explain }, token, others, rand)
}

// ---- scales: "sc:<scale>:<root pc>", chord to scale "ss:<scale>:<root pc>",
//      by ear "esc:<scale>" ------------------------------------------------------

function scaleItem(id: string, pc: number, ctx: Ctx, rand: () => number): Exercise {
  const scale = SCALE_BY_ID.get(id)!
  const name = scaleName(scale, pc)
  const notes = scaleNotes(scale, pc).map(show)
  const items = [`sc:${id}:${pc}`]
  const explain = `${name}: ${notes.join(' ')}. ${scale.why}`
  const others = lookalikes(id)
  const lvl = ctx.level
  const parent = parentRoot(scale, pc)
  const root = show(ROOT_NAMES[pc])
  const chordOver = (s: ScaleDef) => `${root}${s.over}`

  const builders: Builder[] = [
    {
      w: 4,
      kind: 'choice',
      make: () => {
        // Known well enough: sometimes the same notes the plain way, to see through the spelling.
        const plain = lvl >= 2 && rand() < 0.35 && plainNotes(scale, pc).join() !== scaleNotes(scale, pc).join()
        const shown = plain ? plainNotes(scale, pc).map(show) : notes
        return choice(
          {
            items,
            prompt: { ask: plain ? 'Same notes, plain spelling' : 'Name it', card: { title: 'What scale is this?', notes: shown } },
            explain: plain ? `${name}, written with its own spelling: ${notes.join(' ')}. ${scale.why}` : explain,
            fastMs: FAST.chart,
          },
          name,
          others.slice(0, 3).map((o) => scaleName(o, pc)),
          rand,
        )
      },
    },
    {
      w: lvl < 1 ? 1 : 3,
      kind: 'choice',
      make: () => {
        const { at, note } = wrongNote(scale, pc, rand)
        const shown = notes.map((n, i) => (i === at ? show(note) : n))
        return {
          kind: 'choice',
          items,
          prompt: { ask: 'Spot the wrong note', card: { title: name, notes: shown } },
          explain: `${show(note)} is not in ${name}: it should be ${notes[at]}. ${notes.join(' ')}.`,
          fastMs: FAST.chart,
          options: shown,
          answer: at,
          layout: 'notes',
        }
      },
    },
    {
      w: lvl < 1 ? 0 : 2,
      kind: 'keys',
      make: () => ({
        kind: 'keys',
        items,
        prompt: { ask: 'Tap every note', big: name, sub: 'Any octave, any order.' },
        explain,
        fastMs: 15000,
        mode: 'pc',
        target: scaleSemitones(scale).map((s) => pcOf(pc + s)),
        low: PC_LOW,
        high: PC_HIGH,
        marks: [],
        reveal: scaleSemitones(scale).map((s) => inPcRange(PC_LOW + pc + s)),
      }),
    },
    {
      w: 2,
      kind: 'choice',
      make: () =>
        choice(
          { items, prompt: { ask: 'Play it over…', big: name }, explain: `${name} goes over ${chordOver(scale)}. ${scale.why}` },
          chordOver(scale),
          distinctBy(others.filter((o) => o.over !== scale.over), (o) => o.over).slice(0, 3).map(chordOver),
          rand,
        ),
    },
    {
      w: 1,
      kind: 'tf',
      make: () => {
        const { note } = wrongNote(scale, pc, rand)
        return trueFalse({ items, prompt: { ask: 'True or false?' }, explain }, (n) => `${show(n)} is in ${name}`, pick(scaleNotes(scale, pc).slice(1), rand), note, rand)
      },
    },
  ]
  if (parent !== null && scale.parent && scale.parent.degree > 1) {
    const kind = scale.parent.scale
    const parentName = (r: number) => `${show(ROOT_NAMES[r])} ${kind}`
    builders.push({
      w: 3,
      kind: 'choice',
      make: () =>
        choice(
          {
            items,
            prompt: { ask: 'Modes', big: name, sub: `is the ${ordinal(scale.parent!.degree)} mode of…` },
            explain: `${name} is ${parentName(parent)} from its ${ordinal(scale.parent!.degree)} note. ${scale.why}`,
          },
          parentName(parent),
          [parentName(pc), parentName(pcOf(parent + 5)), parentName(pcOf(parent + 7)), `${show(ROOT_NAMES[parent])} ${kind === 'major' ? 'melodic minor' : 'major'}`],
          rand,
        ),
    })
  }
  return choose(builders, ctx, rand)
}

function chordScaleItem(id: string, pc: number, _ctx: Ctx, rand: () => number): Exercise {
  const scale = SCALE_BY_ID.get(id)!
  const chord = `${show(ROOT_NAMES[pc])}${scale.over}`
  // Only scales for other chords: over m7, dorian and aeolian would both be right.
  const wrong = lookalikes(id).filter((o) => o.over !== scale.over)
  return {
    ...choice(
      {
        items: [`ss:${id}:${pc}`],
        prompt: { ask: 'Which scale?', big: chord, sub: 'The first one to reach for.' },
        explain: `${chord}: ${scaleName(scale, pc)} — ${scaleNotes(scale, pc).map(show).join(' ')}. ${scale.why}`,
      },
      scaleName(scale, pc),
      wrong.slice(0, 3).map((o) => scaleName(o, pc)),
      rand,
    ),
    fastMs: FAST.chart,
  }
}

function earScale(id: string, ctx: Ctx, rand: () => number): Exercise {
  const scale = SCALE_BY_ID.get(id)!
  const root = 55 + Math.floor(rand() * 8)
  const steps = [...scaleSemitones(scale), 12]
  const up = steps.map((s, i) => ring([root + s], i * 0.24, 0.3))
  const sound: Sound = { events: [ring([root - 12, root], 0, 0.6), ...up.map((e) => ({ ...e, at: e.at + 0.7 }))] }
  const rows = siblings(ctx.pool, 'esc', lookalikes(id).map((s) => s.id)).filter((r) => r !== id)
  return {
    ...choice(
      { items: [`esc:${id}`], prompt: { ask: 'What scale do you hear?', sound }, explain: `${scale.name}. ${scale.why}` },
      scale.name,
      shuffle(rows, rand).map((r) => SCALE_BY_ID.get(r)!.name),
      rand,
    ),
    fastMs: FAST.ear,
  }
}

// ---- facts: "fact:<n>" ----------------------------------------------------------

export const FACTS: { say: string; truth: boolean; why: string }[] = [
  { say: 'On a dominant, Rootless A swaps the 5th for the 13th.', truth: true, why: 'C7 rootless A is E A B♭ D: the fifth moves up a whole step to the 13th.' },
  { say: 'The Kenny Barron voicing works on any chord quality.', truth: false, why: 'Two stacked fifths in each hand: it only makes sense on a minor chord.' },
  { say: 'Shell A puts the 7th below the 3rd.', truth: false, why: 'Shell A is the 3rd below the 7th. Shell B starts from the 7th.' },
  { say: 'In a 2-5-1, the 7th of the ii falls a half step to the 3rd of the V.', truth: true, why: 'Dm7 → G7: C falls to B. The other guide tone, F, stays put.' },
  { say: 'So What is three perfect fourths with a major third on top.', truth: true, why: 'Over Cm7: G C F B♭ D — fourths, fourths, fourths, then a major third.' },
  { say: 'In the 12-key walk, the I turns minor and becomes the ii of the next key.', truth: true, why: 'Cmaj7 → Cm7, the ii of B♭: every key is a whole step below the last.' },
  { say: 'In a minor 2-5-1, the ii chord is half-diminished.', truth: true, why: 'Dø – G7 – Cm7: the ii has a flat fifth.' },
  { say: 'The guide tones of a chord are its root and 5th.', truth: false, why: 'The guide tones are the 3rd and the 7th: the two notes that say what the chord is.' },
  { say: 'Rootless B is Rootless A turned upside down, starting from the 7th.', truth: true, why: 'Same notes, inverted: 7-9-3-5 instead of 3-5-7-9.' },
  { say: 'A jazz blues has 16 bars.', truth: false, why: 'Twelve bars, with a 2-5 into the top in bars 9-10 and a turnaround at the end.' },
  { say: 'A dominant 7 has a major 3rd and a minor 7th.', truth: true, why: 'C7 = C E G B♭: major third, minor seventh — the tritone between them is what pulls.' },
  { say: 'The 3rd and the 7th of a dominant 7 are a perfect 5th apart.', truth: false, why: 'They are a tritone apart (E–B♭ in C7). That tension is why a dominant wants to resolve.' },
]

function factItem(n: number): Exercise {
  const f = FACTS[n % FACTS.length]
  return { kind: 'tf', items: [`fact:${n}`], prompt: { ask: 'True or false?', big: f.say }, explain: f.why, fastMs: 6000, truth: f.truth }
}

// ---- pairs ------------------------------------------------------------------------

/** One side of a pair for an item that can be matched; null for the rest. */
function pairOf(id: string, which: 'third' | 'seventh'): [string, string] | null {
  const [family, a, b] = id.split(':')
  if (family === 'iv') {
    const iv = IV.get(a)
    if (!iv) return null
    const root = ROOT_NAMES[Number(b)]
    return [`${iv.id.replace('TT', '♭5')} above ${show(root)}`, show(noteAbove(root, iv.tonal))]
  }
  if (family === 'gt') {
    const chord = CH.get(a)
    if (!chord) return null
    const g = guideOf(chord, Number(b))
    return [symbolOf(chord, Number(b)), show(which === 'third' ? g.third : g.seventh)]
  }
  return null
}

/** A match-the-pairs round over the lesson's items, or null when fewer than four match up. */
export function pairsFor(pool: readonly string[], rand: () => number): Pairs | null {
  const which = rand() < 0.5 ? 'third' : 'seventh'
  const all = shuffle(pool, rand)
    .map((id) => ({ id, pair: pairOf(id, which) }))
    .filter((x): x is { id: string; pair: [string, string] } => x.pair !== null)
  const chosen = distinctBy(distinctBy(all, (x) => x.pair[0]), (x) => chromaOf(x.pair[1])).slice(0, 5)
  if (chosen.length < 4) return null
  const isGuide = chosen[0].id.startsWith('gt')
  return {
    kind: 'pairs',
    items: chosen.map((c) => c.id),
    prompt: { ask: isGuide ? `Match each chord to its ${which === 'third' ? '3rd' : '7th'}` : 'Match each interval to its note' },
    explain: '',
    fastMs: FAST.pairs,
    pairs: chosen.map((c) => c.pair),
  }
}

// ---- dispatch -------------------------------------------------------------------

export function exerciseFor(id: string, ctx: Ctx, rand: () => number = Math.random): Exercise {
  const [family, a, b, c] = id.split(':')
  switch (family) {
    case 'iv':
      return intervalItem(a, Number(b), ctx, rand)
    case 'ch':
      return chordItem(a, Number(b), ctx, rand)
    case 'gt':
      return guideItem(a, Number(b), ctx, rand)
    case 'gl':
      return lineItem(a as Tonality, Number(b), ctx, rand)
    case 'kf':
      return keyItem(a as Tonality, Number(b), ctx, rand)
    case 'wk':
      return walkItem(Number(a), ctx, rand)
    case 'vo':
      return voicingItem(a, b as Quality, Number(c), ctx, rand)
    case 'ei':
      return earInterval(a, ctx, rand)
    case 'eq':
      return earChord(a, ctx, rand)
    case 'ek':
      return earTwoFiveOne(a as Tonality, ctx, rand)
    case 'es':
      return earShell(a as 'a' | 'b', ctx, rand)
    case 'fm':
      return formItem(a, Number(b), ctx, rand)
    case 'nu':
      return numeralItem(a, Number(b), ctx, rand)
    case 'fact':
      return factItem(Number(a))
    case 'sc':
      return scaleItem(a, Number(b), ctx, rand)
    case 'ss':
      return chordScaleItem(a, Number(b), ctx, rand)
    case 'esc':
      return earScale(a, ctx, rand)
    default:
      throw new Error(`unknown item ${id}`)
  }
}

// ---- grading ----------------------------------------------------------------------

/** Did the notes tapped answer a keys exercise? */
export function keysCorrect(ex: Keys, tapped: readonly number[]): boolean {
  if (ex.mode === 'pc') {
    const want = new Set(ex.target.map(pcOf))
    const got = new Set(tapped.map(pcOf))
    return want.size === got.size && [...want].every((p) => got.has(p))
  }
  const t = [...ex.target].sort((x, y) => x - y)
  const p = [...tapped].sort((x, y) => x - y)
  if (t.length !== p.length) return false
  const shift = p[0] - t[0]
  return shift % 12 === 0 && t.every((n, i) => p[i] - n === shift)
}

/** How many notes a keys exercise wants: pc mode counts pitch classes. */
export function keysWanted(ex: Keys): number {
  return ex.mode === 'pc' ? new Set(ex.target.map(pcOf)).size : ex.target.length
}

/** Tiles are compared as text: the spelling is part of the answer. */
export function tilesCorrect(ex: Tiles, built: readonly string[]): boolean {
  return built.length === ex.answer.length && built.every((t, i) => t === ex.answer[i])
}
