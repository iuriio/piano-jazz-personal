import { useCallback, useEffect, useMemo, useState } from 'react'
import { LESSONS, UNIT_OF, type Lesson as LessonT } from './course'
import type { Exercise } from './items'
import { Lesson, type Mode, type Result } from './Lesson'
import { Bolt, Flame, Home } from './Home'
import {
  GOALS,
  NEW_PROGRESS,
  addXp,
  answer,
  buildRun,
  dayKey,
  dueItems,
  finishLesson,
  load,
  save,
  seenItems,
  streak,
  testOut,
  testPool,
  type Progress,
} from './progress'
import { setSoundOn, warmUp } from './sound'
import { merge } from './sync'
import { ImportModal, PasteBox, SendSheet, progressInLink } from './Sync'

type Screen =
  | { at: 'home' }
  | { at: 'lesson'; mode: Mode; title: string; hue: number; run: Exercise[]; lesson?: LessonT; pool: string[]; key: number }
  | { at: 'result'; result: Result; title: string; lesson?: LessonT; streakBefore: number }

const BLITZ_KINDS = ['choice', 'tf'] as const

export default function App() {
  const [progress, setProgress] = useState<Progress>(() => {
    const p = load()
    setSoundOn(p.sound)
    return p
  })
  const [screen, setScreen] = useState<Screen>({ at: 'home' })
  const [settings, setSettings] = useState(false)
  /** Progress that came from another device, waiting for a yes. */
  const [incoming, setIncoming] = useState<Progress | null>(null)

  const update = useCallback((f: (p: Progress) => Progress) => setProgress((p) => save(f(p))), [])

  // A link opened in a tab where pocket is already open only changes the hash:
  // no reload, so listen for that too.
  useEffect(() => {
    const check = () => void progressInLink().then((p) => p && setIncoming(p))
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [])
  const due = useMemo(() => dueItems(progress, Date.now()).length, [progress, screen])

  const begin = (mode: Mode, title: string, hue: number, pool: string[], lesson?: LessonT) => {
    warmUp()
    const now = Date.now()
    const size = mode === 'test' ? 12 : mode === 'blitz' ? 20 : 10
    const kinds = mode === 'blitz' ? BLITZ_KINDS : undefined
    const run = buildRun(progress, pool, now, Math.random, { size, kinds })
    setScreen({ at: 'lesson', mode, title, hue, run, lesson, pool, key: now })
  }

  const blitzPool = () => {
    const seen = seenItems(progress).filter((id) => !id.startsWith('e')) // no ear in blitz: it needs listening time
    return seen.length >= 8 ? seen : LESSONS.slice(0, 3).flatMap((l) => l.items)
  }

  const done = (r: Result) => {
    if (screen.at !== 'lesson') return
    const today = dayKey(new Date())
    const streakBefore = streak(progress.days, today)
    update((p) => {
      let q = r.xp > 0 ? addXp(p, today, r.xp) : p
      if (screen.lesson && r.passed) {
        q = screen.mode === 'test' ? finishLesson(testOut(q, screen.lesson.id), screen.lesson.id, r.perfect) : finishLesson(q, screen.lesson.id, r.perfect)
      }
      if (r.mode === 'blitz') q = { ...q, blitzBest: Math.max(q.blitzBest, r.score) }
      return q
    })
    setScreen({ at: 'result', result: r, title: screen.title, lesson: screen.lesson, streakBefore })
  }

  if (screen.at === 'lesson') {
    return (
      <Lesson
        key={screen.key}
        title={screen.title}
        hue={screen.hue}
        mode={screen.mode}
        run={screen.run}
        more={screen.mode === 'blitz' ? () => buildRun(progress, screen.pool, Date.now(), Math.random, { size: 20, kinds: BLITZ_KINDS }) : undefined}
        onAnswer={(items, ok, ms, fastMs) => update((p) => answer(p, items, ok, ms, fastMs, Date.now()))}
        onDone={done}
        onQuit={() => setScreen({ at: 'home' })}
      />
    )
  }

  if (screen.at === 'result') {
    return <ResultView screen={screen} progress={progress} onHome={() => setScreen({ at: 'home' })} />
  }

  return (
    <>
      <Home
        progress={progress}
        due={due}
        onStart={(l) => begin('lesson', l.title, UNIT_OF.get(l.id)?.hue ?? 0, l.items, l)}
        onTest={(l) => begin('test', `Test out: ${l.title}`, UNIT_OF.get(l.id)?.hue ?? 0, testPool(l.id), l)}
        onReview={() => begin('review', 'Review', 0, dueItems(progress, Date.now()).slice(0, 30))}
        onBlitz={() => begin('blitz', 'Blitz', 2, blitzPool())}
        onSettings={() => setSettings(true)}
      />
      {settings && (
        <Settings
          progress={progress}
          update={update}
          onReceive={(p) => {
            setSettings(false)
            setIncoming(p)
          }}
          onClose={() => setSettings(false)}
        />
      )}
      {incoming && (
        <ImportModal
          here={progress}
          there={incoming}
          onMerge={() => {
            update((p) => merge(p, incoming))
            setIncoming(null)
          }}
          onCancel={() => setIncoming(null)}
        />
      )}
    </>
  )
}

function ResultView({ screen, progress, onHome }: { screen: Extract<Screen, { at: 'result' }>; progress: Progress; onHome: () => void }) {
  const r = screen.result
  const today = dayKey(new Date())
  const days = streak(progress.days, today)
  const grew = days > screen.streakBefore
  const pct = r.asked ? Math.round((100 * Math.min(r.right, r.asked)) / r.asked) : 0
  const headline =
    r.mode === 'blitz' ? `${r.score} points` : r.mode === 'test' ? (r.passed ? 'Tested out!' : 'Not this time') : r.perfect ? 'Perfect lesson!' : 'Lesson complete!'
  return (
    <div className="result" data-pass={r.passed || undefined}>
      {r.passed && <Confetti />}
      <h1>{headline}</h1>
      <p className="result-sub">
        {r.mode === 'blitz'
          ? r.score > 0 && r.score >= progress.blitzBest
            ? 'A new best.'
            : `Best: ${progress.blitzBest}`
          : r.mode === 'test' && !r.passed
            ? 'Three misses. The lessons are open below it — work up to it.'
            : screen.title}
      </p>
      <div className="tiles-stats">
        <div className="stat stat-xp">
          <span>XP</span>
          <b>
            <Bolt /> {r.xp}
          </b>
        </div>
        <div className="stat">
          <span>{r.mode === 'blitz' ? 'right' : 'first try'}</span>
          <b>{r.mode === 'blitz' ? r.right : `${pct}%`}</b>
        </div>
        <div className="stat">
          <span>fast</span>
          <b>{r.fast}</b>
        </div>
        <div className="stat">
          <span>best run</span>
          <b>{r.bestCombo}</b>
        </div>
      </div>
      {grew && (
        <div className="streak-up">
          <Flame /> {days}-day streak
        </div>
      )}
      <button type="button" className="btn btn-main btn-wide" onClick={onHome} autoFocus>
        continue
      </button>
    </div>
  )
}

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        ch: ['♪', '♫', '♩', '♭', '♯', '7', 'ø', 'Δ'][i % 8],
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        dur: 1.8 + Math.random() * 1.4,
        hue: i % 5,
      })),
    [],
  )
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <span key={i} data-hue={b.hue} style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }}>
          {b.ch}
        </span>
      ))}
    </div>
  )
}

function Settings({
  progress,
  update,
  onReceive,
  onClose,
}: {
  progress: Progress
  update: (f: (p: Progress) => Progress) => void
  onReceive: (p: Progress) => void
  onClose: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [sending, setSending] = useState(false)
  if (sending) return <SendSheet progress={progress} onClose={() => setSending(false)} />
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="settings" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <h3>Daily goal</h3>
        <div className="seg">
          {GOALS.map((g) => (
            <button key={g.xp} type="button" data-on={progress.goal === g.xp || undefined} onClick={() => update((p) => ({ ...p, goal: g.xp }))}>
              {g.label}
              <small>{g.xp} XP</small>
            </button>
          ))}
        </div>
        <h3>Sound</h3>
        <div className="seg">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              data-on={progress.sound === v || undefined}
              onClick={() => {
                setSoundOn(v)
                update((p) => ({ ...p, sound: v }))
              }}
            >
              {v ? 'on' : 'off'}
              <small>{v ? 'grand piano' : 'ear lessons need it'}</small>
            </button>
          ))}
        </div>
        <h3>Other devices</h3>
        <button type="button" className="btn btn-ghost" onClick={() => setSending(true)}>
          send my progress
        </button>
        <PasteBox onProgress={onReceive} />
        <p className="settings-note">
          Progress lives in this browser. To carry it to another device, send it as a link and open or paste it there; the two are merged.
          On an iPhone, the home-screen app keeps its own progress apart from Safari: paste the link here inside the app.
        </p>
        {confirm ? (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              update(() => ({ ...NEW_PROGRESS, sound: progress.sound }))
              setConfirm(false)
              onClose()
            }}
          >
            yes, erase everything
          </button>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm(true)}>
            reset progress
          </button>
        )}
        <button type="button" className="btn btn-main" onClick={onClose}>
          done
        </button>
      </div>
    </div>
  )
}
