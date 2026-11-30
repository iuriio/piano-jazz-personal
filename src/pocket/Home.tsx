import { useEffect, useRef, useState } from 'react'
import { UNITS, type Lesson as LessonT, type Unit } from './course'
import { CROWN, GOALS, dayKey, isOpen, nextLesson, streak, totalXp, week, type Progress } from './progress'

// Home: the streak and the day's goal at the top, three ways in (carry on,
// review what is due, blitz), and the path — every unit a winding column of
// lessons, open one after another.

type Props = {
  progress: Progress
  due: number
  onStart: (lesson: LessonT) => void
  onTest: (lesson: LessonT) => void
  onReview: () => void
  onBlitz: () => void
  onSettings: () => void
}

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function Home({ progress, due, onStart, onTest, onReview, onBlitz, onSettings }: Props) {
  const today = dayKey(new Date())
  const todayXp = progress.days[today] ?? 0
  const days = streak(progress.days, today)
  const goalPct = Math.min(1, todayXp / progress.goal)
  const up = nextLesson(progress)
  const [open, setOpen] = useState<string | null>(null)
  const upRef = useRef<HTMLDivElement>(null)

  // Land on the lesson that is next, not on unit 1 every time.
  useEffect(() => {
    upRef.current?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <div className="home">
      <header className="home-top">
        <span className="brand">
          keytrainer<em>pocket</em>
        </span>
        <span className="chip chip-streak" title="days in a row" data-cold={todayXp === 0 || undefined}>
          <Flame /> {days}
        </span>
        <span className="chip" title="total XP">
          <Bolt /> {totalXp(progress)}
        </span>
        <button type="button" className="icon-btn" aria-label="settings" onClick={onSettings}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </button>
      </header>

      <section className="today">
        <div className="today-goal">
          <div className="ring" style={{ ['--p' as string]: goalPct }}>
            <span>{todayXp >= progress.goal ? '✓' : `${todayXp}`}</span>
          </div>
          <div>
            <p className="today-title">{todayXp >= progress.goal ? 'Goal done for today' : todayXp ? 'Keep it going' : days ? `Keep your ${days}-day streak` : 'Start a streak today'}</p>
            <p className="today-sub">
              {todayXp} / {progress.goal} XP · {GOALS.find((g) => g.xp === progress.goal)?.label ?? 'custom'} goal
            </p>
          </div>
        </div>
        <ol className="week" aria-label="this week">
          {week(progress.days, today).map((d) => {
            const [y, m, dd] = d.key.split('-').map(Number)
            return (
              <li key={d.key} data-done={d.xp > 0 || undefined} data-today={d.today || undefined}>
                <span>{DAY_LETTER[new Date(y, m - 1, dd).getDay()]}</span>
                <i aria-label={d.xp > 0 ? 'practised' : 'not practised'} />
              </li>
            )
          })}
        </ol>
      </section>

      <section className="ways">
        <button type="button" className="way way-main" onClick={() => onStart(up)}>
          <span className="way-k">{progress.lessons[up.id]?.done ? 'practise' : 'next up'}</span>
          <span className="way-v">{up.title}</span>
        </button>
        <button type="button" className="way" onClick={onReview} disabled={due === 0}>
          <span className="way-k">review</span>
          <span className="way-v">{due ? `${due} due` : 'nothing due'}</span>
        </button>
        <button type="button" className="way" onClick={onBlitz}>
          <span className="way-k">blitz 60s</span>
          <span className="way-v">{progress.blitzBest ? `best ${progress.blitzBest}` : 'go'}</span>
        </button>
      </section>

      {UNITS.map((u, ui) => (
        <UnitPath
          key={u.id}
          unit={u}
          number={ui + 1}
          progress={progress}
          upId={up.id}
          upRef={upRef}
          open={open}
          setOpen={setOpen}
          onStart={onStart}
          onTest={onTest}
        />
      ))}
      <p className="foot">
        Practise at the piano on <a href="/">keytrainer</a>. Progress lives in this browser: send it to another device from settings.
      </p>
    </div>
  )
}

function UnitPath({
  unit,
  number,
  progress,
  upId,
  upRef,
  open,
  setOpen,
  onStart,
  onTest,
}: {
  unit: Unit
  number: number
  progress: Progress
  upId: string
  upRef: React.RefObject<HTMLDivElement | null>
  open: string | null
  setOpen: (id: string | null) => void
  onStart: (l: LessonT) => void
  onTest: (l: LessonT) => void
}) {
  const doneCount = unit.lessons.filter((l) => progress.lessons[l.id]?.done).length
  return (
    <section className="unit" data-hue={unit.hue}>
      <div className="unit-head">
        <p className="unit-k">
          unit {number} · {doneCount}/{unit.lessons.length}
        </p>
        <h2>{unit.title}</h2>
        <p className="unit-blurb">{unit.blurb}</p>
      </div>
      <div className="path">
        {unit.lessons.map((l, i) => {
          const rec = progress.lessons[l.id]
          const unlocked = isOpen(progress, l.id)
          const crowns = Math.min(CROWN, rec?.done ?? 0)
          const isUp = l.id === upId
          const x = Math.sin(i * 1.1) * 30
          const state = !unlocked ? 'locked' : crowns >= CROWN ? 'gold' : crowns ? 'done' : 'open'
          return (
            <div key={l.id} className="node-row" style={{ transform: `translateX(${x}%)` }} ref={isUp ? upRef : undefined}>
              <button
                type="button"
                className="node"
                data-state={state}
                data-up={isUp || undefined}
                aria-label={`${l.title}${unlocked ? '' : ', locked'}${crowns ? `, done ${rec?.done} times` : ''}`}
                onClick={() => setOpen(open === l.id ? null : l.id)}
              >
                <span className="node-glyph">{state === 'locked' ? <Lock /> : l.glyph}</span>
                {isUp && <span className="node-start">start</span>}
              </button>
              <span className="crowns" aria-hidden="true">
                {Array.from({ length: CROWN }, (_, k) => (
                  <i key={k} data-on={k < crowns || undefined} />
                ))}
              </span>
              {open === l.id && (
                <div className="pop" role="dialog" aria-label={l.title}>
                  <p className="pop-title">{l.title}</p>
                  {unlocked ? (
                    <>
                      <p className="pop-sub">
                        {rec?.done ? `Done ${rec.done}× ${rec.perfect ? '· perfect once' : ''}` : `${l.items.length} things to know`}
                      </p>
                      <button type="button" className="btn btn-main" onClick={() => onStart(l)}>
                        {rec?.done ? 'practise again' : 'start'}
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="pop-sub">Know this already? Test out: three misses and it's over.</p>
                      <button type="button" className="btn btn-main" onClick={() => onTest(l)}>
                        test out
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function Flame() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 .2 1.8 1 3 2 3.5C11 9 10.5 5.5 12 2z" />
    </svg>
  )
}

export function Bolt() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
    </svg>
  )
}

function Lock() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}
