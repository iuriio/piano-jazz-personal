import { useEffect, useRef, useState } from 'react'
import { ExerciseView, answerText } from './Exercises'
import { exerciseFor, type Exercise } from './items'
import { XP } from './progress'
import { cue } from './sound'

// A run of exercises: one at a time, the clock on each, a sheet that says how
// it went. A miss comes back once more at the end of the lesson, asked a
// different way. Three modes on the same machinery:
//
//   lesson / review — ten questions, misses come back
//   test            — testing out of lessons: three misses and it is over
//   blitz           — sixty seconds, no sheet, as many as you can, combo multiplier

export type Mode = 'lesson' | 'review' | 'test' | 'blitz'

export type Result = {
  mode: Mode
  xp: number
  right: number
  asked: number
  fast: number
  bestCombo: number
  seconds: number
  perfect: boolean
  /** test: passed; blitz: always true. */
  passed: boolean
  score: number
}

type Props = {
  title: string
  hue: number
  mode: Mode
  run: Exercise[]
  /** Blitz asks for more when it runs low. */
  more?: () => Exercise[]
  /** A first answer, for the spaced repetition. */
  onAnswer: (items: string[], ok: boolean, ms: number, fastMs: number) => void
  onDone: (r: Result) => void
  onQuit: () => void
}

const BLITZ_S = 60
const HEARTS = 3

type Feedback = { ok: boolean; fast: boolean; ms: number }

const PRAISE = ['nice', 'yes', 'clean', 'swinging', 'right on', 'that’s it', 'in the pocket']
const FAST_PRAISE = ['fast!', 'under the clock', 'quick hands', 'no hesitation']

export function Lesson({ title, hue, mode, run, more, onAnswer, onDone, onQuit }: Props) {
  const [queue, setQueue] = useState<{ ex: Exercise; retry: boolean }[]>(() => run.map((ex) => ({ ex, retry: false })))
  const [index, setIndex] = useState(0)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [combo, setCombo] = useState(0)
  const [hearts, setHearts] = useState(HEARTS)
  const [left, setLeft] = useState(BLITZ_S)
  const [quitting, setQuitting] = useState(false)
  const shownAt = useRef(performance.now())
  const startedAt = useRef(performance.now())
  const stats = useRef({ xp: 0, right: 0, asked: 0, fast: 0, bestCombo: 0, firstMisses: 0, score: 0 })
  const ended = useRef(false)

  const current = queue[index]

  useEffect(() => {
    shownAt.current = performance.now()
  }, [index])

  const finish = (passed = true) => {
    if (ended.current) return
    ended.current = true
    const s = stats.current
    const perfect = s.firstMisses === 0 && mode !== 'blitz'
    const bonus = mode === 'blitz' ? 0 : passed ? XP.lesson + (perfect ? XP.perfect : 0) : 0
    onDone({
      mode,
      xp: s.xp + bonus,
      right: s.right,
      asked: s.asked,
      fast: s.fast,
      bestCombo: s.bestCombo,
      seconds: Math.round((performance.now() - startedAt.current) / 1000),
      perfect,
      passed,
      score: s.score,
    })
  }

  // The blitz clock.
  useEffect(() => {
    if (mode !== 'blitz') return
    const t = window.setInterval(() => {
      const l = BLITZ_S - Math.floor((performance.now() - startedAt.current) / 1000)
      setLeft(Math.max(0, l))
      if (l <= 0) {
        window.clearInterval(t)
        finish()
      }
    }, 200)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const next = () => {
    setFeedback(null)
    if (index + 1 >= queue.length) {
      if (mode === 'blitz' && more) {
        setQueue((q) => [...q, ...more().map((ex) => ({ ex, retry: false }))])
        setIndex((i) => i + 1)
        return
      }
      finish()
      return
    }
    setIndex((i) => i + 1)
  }

  const answer = (ok: boolean) => {
    if (feedback || ended.current) return
    const ms = performance.now() - shownAt.current
    const ex = current.ex
    const fast = ok && ms <= ex.fastMs
    const s = stats.current
    if (!current.retry) {
      s.asked++
      onAnswer(ex.items, ok, ms, ex.fastMs)
      if (!ok) s.firstMisses++
    }
    if (ok) {
      s.right++
      if (fast) s.fast++
      const c = combo + 1
      setCombo(c)
      s.bestCombo = Math.max(s.bestCombo, c)
      if (mode === 'blitz') s.score += c >= 10 ? 3 : c >= 5 ? 2 : 1
      s.xp += current.retry ? 1 : XP.right + (fast ? XP.fast : 0)
      cue(fast ? 'right' : 'slow')
    } else {
      setCombo(0)
      cue('wrong')
      if (mode === 'test') {
        const h = hearts - 1
        setHearts(h)
        if (h <= 0) {
          // Out of lives: the sheet's button goes to the results, not to another question.
          setFeedback({ ok, fast, ms })
          return
        }
      }
      // A miss comes back once, asked afresh, at the end.
      if (!current.retry && mode !== 'blitz' && ex.kind !== 'pairs') {
        const again = exerciseFor(ex.items[0], { level: 0, pool: ex.items })
        setQueue((q) => [...q, { ex: again, retry: true }])
      }
    }
    setFeedback({ ok, fast, ms })
    if (mode === 'blitz') window.setTimeout(next, ok ? 380 : 1500)
  }

  const progress = mode === 'blitz' ? left / BLITZ_S : index / queue.length
  const praise = useRef('')
  if (feedback && !praise.current) {
    const list = feedback.fast ? FAST_PRAISE : PRAISE
    praise.current = list[Math.floor(Math.random() * list.length)]
  }
  if (!feedback) praise.current = ''

  return (
    <div className="lesson" data-hue={hue}>
      <header className="lesson-top">
        <button type="button" className="icon-btn" aria-label="quit" onClick={() => (mode === 'blitz' ? finish() : setQuitting(true))}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={title}>
          <div className={`bar-fill${mode === 'blitz' && left <= 10 ? ' bar-hurry' : ''}`} style={{ width: `${Math.max(3, progress * 100)}%` }} />
        </div>
        {mode === 'test' && (
          <span className="hearts" aria-label={`${hearts} lives left`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <span key={i} className={i < hearts ? 'heart' : 'heart heart-lost'}>
                ♥
              </span>
            ))}
          </span>
        )}
        {mode === 'blitz' ? (
          <span className="blitz-clock">
            <b>{left}</b>s · {stats.current.score}
          </span>
        ) : (
          <span className={`combo${combo >= 3 ? ' combo-hot' : ''}`} aria-label={`${combo} in a row`}>
            {combo >= 2 ? `${combo}×` : ''}
          </span>
        )}
      </header>

      <main className="lesson-body" key={`${index}`}>
        {mode === 'blitz' && combo >= 5 && <div className="multiplier">×{combo >= 10 ? 3 : 2}</div>}
        {current && <ExerciseView ex={current.ex} locked={feedback !== null} onAnswer={answer} />}
      </main>

      {feedback && mode !== 'blitz' && (
        <div className={`sheet ${feedback.ok ? 'sheet-ok' : 'sheet-bad'}`} role="status">
          <div className="sheet-head">
            <span className="sheet-icon" aria-hidden="true">
              {feedback.ok ? '✓' : '✕'}
            </span>
            <strong>{feedback.ok ? praise.current : current.ex.kind === 'pairs' ? 'all matched, with a slip' : 'not quite'}</strong>
            {feedback.ok && <span className="sheet-ms">{(feedback.ms / 1000).toFixed(1)}s</span>}
          </div>
          {!feedback.ok && current.ex.kind !== 'pairs' && (
            <p className="sheet-answer">
              <span>answer</span> {answerText(current.ex)}
            </p>
          )}
          {current.ex.explain && <p className="sheet-explain">{current.ex.explain}</p>}
          <button type="button" className="btn btn-sheet" onClick={() => (mode === 'test' && hearts <= 0 ? finish(false) : next())} autoFocus>
            {mode === 'test' && hearts <= 0 ? 'see results' : 'continue'}
          </button>
        </div>
      )}
      {feedback && mode === 'blitz' && !feedback.ok && (
        <div className="blitz-miss" role="status">
          {answerText(current.ex)}
        </div>
      )}

      {quitting && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="quit lesson">
          <div className="modal-box">
            <p>Quit now? This lesson's progress on each question is kept, but it won't count as done.</p>
            <button type="button" className="btn btn-main" onClick={() => setQuitting(false)}>
              keep going
            </button>
            <button type="button" className="btn btn-ghost" onClick={onQuit}>
              quit
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
