import { useEffect, useMemo, useRef, useState } from 'react'
import type { Choice, Exercise, Keys as KeysEx, Pairs, Prompt as PromptT, Tiles, TrueFalse } from './items'
import { keysCorrect, keysWanted, tilesCorrect } from './items'
import { Keys, type KeyState } from './Keys'
import { pcOf, shuffle } from './music'
import { playSound, stopSound, tapNote } from './sound'

// One component per kind of exercise. Each one owns its own taps and says
// when it has an answer; the lesson around it owns the clock, the feedback
// and what comes next.

export type AnswerFn = (ok: boolean) => void

type Props<E> = { ex: E; locked: boolean; onAnswer: AnswerFn }

// ---- the question ------------------------------------------------------------------

/** Plays the prompt's sound on arrival; `onHeard` once it has rung out the first time. */
export function Prompt({ prompt, onHeard }: { prompt: PromptT; onHeard?: () => void }) {
  const [playing, setPlaying] = useState(false)
  const heard = useRef(false)
  const play = () => {
    setPlaying(true)
    playSound(prompt.sound!, () => {
      setPlaying(false)
      if (!heard.current) {
        heard.current = true
        onHeard?.()
      }
    })
  }
  useEffect(() => {
    if (prompt.sound) play()
    return stopSound
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt])

  return (
    <div className="prompt">
      <p className="ask">{prompt.ask}</p>
      {prompt.card && <Card title={prompt.card.title} notes={prompt.card.notes} />}
      {prompt.big && <h2 className={`big${prompt.big.length > 28 ? ' big-long' : ''}`}>{prompt.big}</h2>}
      {prompt.sub && <p className="sub">{prompt.sub}</p>}
      {prompt.sound && (
        <button type="button" className={`listen${playing ? ' is-playing' : ''}`} onClick={play} aria-label="play again">
          <SpeakerIcon />
          <span>{playing ? 'listen…' : 'play again'}</span>
        </button>
      )}
      {prompt.picture && (
        <div className="picture">
          <Keys
            low={prompt.picture.low}
            high={prompt.picture.high}
            still
            states={
              new Map<number, KeyState>([
                ...(prompt.picture.lh ?? []).map((n) => [n, 'lh'] as [number, KeyState]),
                ...prompt.picture.rh.map((n) => [n, 'on'] as [number, KeyState]),
              ])
            }
          />
        </div>
      )}
      {prompt.chart && <Chart chart={prompt.chart} />}
    </div>
  )
}

/** The hand-written card: blue marker title, red marker notes, held a little crooked. */
export function Card({ title, notes, onNote, states }: { title: string; notes: string[]; onNote?: (i: number) => void; states?: (string | undefined)[] }) {
  return (
    <div className="card-paper">
      <p className="card-title">{title}</p>
      <div className="card-notes">
        {notes.map((n, i) =>
          onNote ? (
            <button key={i} type="button" className="card-note" data-state={states?.[i]} onClick={() => onNote(i)}>
              {n}
            </button>
          ) : (
            <span key={i} className="card-note">
              {n}
            </span>
          ),
        )}
      </div>
    </div>
  )
}

function Chart({ chart }: { chart: NonNullable<PromptT['chart']> }) {
  return (
    <div className="chart">
      <p className="chart-title">{chart.title}</p>
      <div className="chart-bars">
        {chart.bars.map((bar, i) => (
          <div key={i} className="chart-bar">
            {bar.map((sym, j) => {
              const blank = chart.blank[0] === i && chart.blank[1] === j
              return (
                <span key={j} className={blank ? 'chart-blank' : undefined}>
                  {blank ? '?' : sym}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function SpeakerIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

// ---- choice ------------------------------------------------------------------------

function ChoiceView({ ex, locked, onAnswer }: Props<Choice>) {
  const [picked, setPicked] = useState<number | null>(null)
  const tap = (i: number) => {
    if (locked || picked !== null) return
    setPicked(i)
    onAnswer(i === ex.answer)
  }
  const stateOf = (i: number) => {
    if (picked === null) return undefined
    if (i === ex.answer) return 'right'
    return i === picked ? 'wrong' : 'dim'
  }

  if (ex.layout === 'notes') {
    return (
      <div className="exercise">
        <Prompt prompt={{ ...ex.prompt, card: undefined }} />
        <Card title={ex.prompt.card?.title ?? ''} notes={ex.options} onNote={tap} states={ex.options.map((_, i) => stateOf(i))} />
        <p className="hint">Tap the note that does not belong.</p>
      </div>
    )
  }
  const long = ex.options.some((o) => o.length > 12)
  return (
    <div className="exercise">
      <Prompt prompt={ex.prompt} />
      <div className={`options${long ? ' options-list' : ''}`}>
        {ex.options.map((o, i) => (
          <button key={i} type="button" className="option" data-state={stateOf(i)} onClick={() => tap(i)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---- true / false --------------------------------------------------------------------

function TrueFalseView({ ex, locked, onAnswer }: Props<TrueFalse>) {
  const [picked, setPicked] = useState<boolean | null>(null)
  const tap = (v: boolean) => {
    if (locked || picked !== null) return
    setPicked(v)
    onAnswer(v === ex.truth)
  }
  const stateOf = (v: boolean) => (picked === null ? undefined : v === ex.truth ? 'right' : v === picked ? 'wrong' : 'dim')
  return (
    <div className="exercise">
      <Prompt prompt={ex.prompt} />
      <div className="options tf">
        <button type="button" className="option" data-state={stateOf(false)} onClick={() => tap(false)}>
          false
        </button>
        <button type="button" className="option" data-state={stateOf(true)} onClick={() => tap(true)}>
          true
        </button>
      </div>
    </div>
  )
}

// ---- keys --------------------------------------------------------------------------

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']

function KeysView({ ex, locked, onAnswer }: Props<KeysEx>) {
  const [held, setHeld] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const want = keysWanted(ex)

  const submit = (notes: number[]) => {
    const ok = keysCorrect(ex, notes)
    setChecked(ok)
    onAnswer(ok)
  }

  const tap = (m: number) => {
    tapNote(m)
    if (locked || checked !== null) return
    if (want === 1) {
      setHeld([m])
      submit([m])
      return
    }
    setHeld((h) => (h.includes(m) ? h.filter((x) => x !== m) : [...h, m]))
  }

  const states = new Map<number, KeyState>()
  for (const m of ex.marks) states.set(m, 'mark')
  const targetPcs = new Set(ex.target.map(pcOf))
  const isRight = (m: number) => (ex.mode === 'pc' ? targetPcs.has(pcOf(m)) : keysCorrect(ex, held) || ex.target.includes(m))
  for (const m of held) states.set(m, checked === null ? 'on' : isRight(m) ? 'right' : 'wrong')
  const labels = new Map<number, string>()
  if (checked === false) {
    for (const m of ex.reveal) {
      const shown = ex.mode === 'pc' ? held.some((h) => pcOf(h) === pcOf(m)) : held.includes(m)
      if (!shown) states.set(m, 'missing')
      labels.set(m, NAMES[pcOf(m)])
    }
  }

  return (
    <div className="exercise">
      <Prompt prompt={ex.prompt} />
      <div className="keys-wrap">
        {want > 1 && (
          <p className="count" aria-live="polite">
            {held.length} of {want}
          </p>
        )}
        <Keys low={ex.low} high={ex.high} states={states} onKey={tap} labels={labels} />
      </div>
      {want > 1 && checked === null && (
        <div className="footer">
          <button type="button" className="btn btn-main" disabled={held.length === 0} onClick={() => submit(held)}>
            check
          </button>
        </div>
      )}
    </div>
  )
}

// ---- tiles -------------------------------------------------------------------------

function TilesView({ ex, locked, onAnswer }: Props<Tiles>) {
  const [built, setBuilt] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const done = locked || checked !== null
  const add = (i: number) => !done && !built.includes(i) && setBuilt((b) => [...b, i])
  const remove = (i: number) => !done && setBuilt((b) => b.filter((x) => x !== i))
  const submit = () => {
    const ok = tilesCorrect(
      ex,
      built.map((i) => ex.bank[i]),
    )
    setChecked(ok)
    onAnswer(ok)
  }
  return (
    <div className="exercise">
      <Prompt prompt={ex.prompt} />
      <div className="tiles-built" data-state={checked === null ? undefined : checked ? 'right' : 'wrong'}>
        {built.length === 0 && <span className="tiles-empty">tap the tiles in order</span>}
        {built.map((i) => (
          <button key={i} type="button" className="tile" onClick={() => remove(i)}>
            {ex.bank[i]}
          </button>
        ))}
      </div>
      <div className="tiles-bank">
        {ex.bank.map((t, i) => (
          <button key={i} type="button" className="tile" data-used={built.includes(i) || undefined} onClick={() => add(i)}>
            {t}
          </button>
        ))}
      </div>
      {checked === null && (
        <div className="footer">
          <button type="button" className="btn btn-main" disabled={built.length < ex.answer.length} onClick={submit}>
            check
          </button>
        </div>
      )}
    </div>
  )
}

// ---- pairs -------------------------------------------------------------------------

function PairsView({ ex, locked, onAnswer }: Props<Pairs>) {
  const right = useMemo(() => shuffle(ex.pairs.map((_, i) => i), Math.random), [ex])
  const [left, setLeft] = useState<number | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  const [shake, setShake] = useState<number | null>(null)
  const misses = useRef(0)

  const pickRight = (i: number) => {
    if (locked || left === null || matched.includes(i)) return
    if (i === left) {
      const next = [...matched, i]
      setMatched(next)
      setLeft(null)
      if (next.length === ex.pairs.length) onAnswer(misses.current === 0)
    } else {
      misses.current++
      setShake(i)
      navigator.vibrate?.(25)
      window.setTimeout(() => setShake(null), 350)
    }
  }

  return (
    <div className="exercise">
      <Prompt prompt={ex.prompt} />
      <div className="pairs">
        <div className="pairs-col">
          {ex.pairs.map((p, i) => (
            <button
              key={i}
              type="button"
              className="option pair"
              data-state={matched.includes(i) ? 'done' : left === i ? 'on' : undefined}
              onClick={() => !matched.includes(i) && setLeft(i)}
            >
              {p[0]}
            </button>
          ))}
        </div>
        <div className="pairs-col">
          {right.map((i) => (
            <button
              key={i}
              type="button"
              className={`option pair${shake === i ? ' shake' : ''}`}
              data-state={matched.includes(i) ? 'done' : shake === i ? 'wrong' : undefined}
              onClick={() => pickRight(i)}
            >
              {ex.pairs[i][1]}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ExerciseView({ ex, locked, onAnswer }: Props<Exercise>) {
  switch (ex.kind) {
    case 'choice':
      return <ChoiceView ex={ex} locked={locked} onAnswer={onAnswer} />
    case 'tf':
      return <TrueFalseView ex={ex} locked={locked} onAnswer={onAnswer} />
    case 'keys':
      return <KeysView ex={ex} locked={locked} onAnswer={onAnswer} />
    case 'tiles':
      return <TilesView ex={ex} locked={locked} onAnswer={onAnswer} />
    case 'pairs':
      return <PairsView ex={ex} locked={locked} onAnswer={onAnswer} />
  }
}

/** The right answer in words, for the feedback after a miss. */
export function answerText(ex: Exercise): string {
  switch (ex.kind) {
    case 'choice':
      return ex.options[ex.answer]
    case 'tf':
      return ex.truth ? 'true' : 'false'
    case 'tiles':
      return ex.answer.join('  ')
    case 'keys':
      return [...new Set(ex.reveal)].sort((a, b) => a - b).map((m) => NAMES[pcOf(m)]).join('  ')
    case 'pairs':
      return ''
  }
}
