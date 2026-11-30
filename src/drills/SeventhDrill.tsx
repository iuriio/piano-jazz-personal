import { useEffect, useMemo, useRef, useState } from 'react'
import { useMidiEvents } from '../midi'
import { useAskedRoots } from '../stage/asked'
import { usePlay, useSettings } from '../stage/settings'
import { Workspace } from '../stage/Workspace'
import { Swap } from '../ui/Swap'
import { playCue } from './cues'
import { DrillPicker } from './DrillPicker'
import { FocusPanel } from './FocusPanel'
import { isKnown } from './focus'
import { LADDER, STAGES, THROWBACK_EVERY, ladderState, pickLadder, roleOf } from './ladder'
import { CHORDS, chordMarks, chordQuestion, isRootPosition } from './sevenths'
import { sayChord } from './say'
import { GOAL_MS } from './speed'
import { SpeedGrid } from './SpeedGrid'
import { ROOT_NAMES } from './spell'
import { useCue, useSpokenQuestion } from './useDrillSound'
import { seconds, useSpeedRound, verdictClass, verdictCue } from './useSpeedRound'

/** A moment worth a fanfare: a chord learned, or a whole rung of the ladder. */
type Moment = { kind: 'learned' | 'level' | 'top'; text: string; sub?: string; key: number }

const MOMENT_MS = { learned: 1500, level: 2400, top: 3200 }

/**
 * The seventh chords as a ladder: the drill picks the chords itself, from
 * Cmaj7 up to F♯7♯5 (ladder.ts). It waits for the right chord as long as it
 * takes; a chord only counts toward learned when it lands inside two seconds.
 * Root position, any octave.
 */
export function SeventhDrill() {
  const { held, settled } = usePlay()
  const { settings } = useSettings()

  const r = useSpeedRound('keytrainer.speed.sevenths', LADDER, 'focus', pickLadder)
  const q = chordQuestion(r.id)
  // The card reads the chord back with the root name it is asked by.
  useAskedRoots([ROOT_NAMES[q.rootPc]])

  // What the chord on screen is, read before its answer changes the stats.
  const [role, setRole] = useState(() => roleOf(r.stats, r.id))
  useEffect(() => setRole(roleOf(r.stats, r.id)), [r.round])

  // With the voice on, the two seconds start when it has finished asking.
  const spoken = useSpokenQuestion(sayChord(q.symbol), r.round, () => {
    r.startedAt.current = performance.now()
  })
  useCue(verdictCue(r.verdict), `${r.round}:${r.tries}`)

  // Past two seconds the chord can no longer count toward learned, but it is
  // still asked: say so, so the empty bar does not read as time running out.
  const [late, setLate] = useState(false)
  useEffect(() => {
    setLate(false)
    const t = window.setTimeout(() => setLate(true), GOAL_MS)
    return () => window.clearTimeout(t)
  }, [r.round, spoken])

  // When the last note went down: that is the moment the chord was played, not
  // the moment the page got around to looking at it.
  const lastOn = useRef(0)
  useMidiEvents((e) => {
    if (e.kind === 'on') lastOn.current = e.time
  })
  // Notes still ringing from the previous chord say nothing about this one:
  // the question is only judged once a key has gone down since it was asked.
  const fresh = () => lastOn.current > r.startedAt.current

  useEffect(() => {
    if (fresh() && isRootPosition(held, q.rootPc, q.chord)) r.answer(true, lastOn.current)
  }, [held])

  // A wrong chord only counts once four notes have settled: a chord still
  // being built, or one note brushed on the way, is not a miss.
  useEffect(() => {
    if (!fresh() || settled.length < 4) return
    if (!isRootPosition(settled, q.rootPc, q.chord)) r.answer(false, lastOn.current)
  }, [settled])

  const v = r.verdict
  const verdictRef = useRef(v)
  verdictRef.current = v

  // ---- the game around it: streak, chords learned, rungs climbed -------------
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  useEffect(() => {
    if (r.tries !== 1) return // only the first answer to a chord counts
    if (v.kind === 'fast') {
      setCombo((c) => {
        setBest((b) => Math.max(b, c + 1))
        return c + 1
      })
    } else if (v.kind === 'slow' || v.kind === 'miss') setCombo(0)
  }, [r.round, r.tries, v.kind])

  const ladder = useMemo(() => ladderState(r.stats), [r.stats])
  const [moment, setMoment] = useState<Moment | null>(null)
  const prev = useRef({ stats: r.stats, ladder })
  useEffect(() => {
    const before = prev.current
    prev.current = { stats: r.stats, ladder }
    if (before.stats === r.stats) return
    const stage = STAGES[before.ladder.current]
    let m: Omit<Moment, 'key'> | null = null
    if (ladder.allDone && !before.ladder.allDone) {
      m = { kind: 'top', text: 'top of the ladder', sub: 'every seventh chord, in all 12 keys · reviews from here on' }
    } else if (ladder.current > before.ladder.current) {
      const next = STAGES[ladder.current]
      m = { kind: 'level', text: `level ${ladder.current + 1}`, sub: `all 12 ${stage.chord.name} chords learned · ${next.chord.name} unlocked` }
    } else if (!isKnown(before.stats[r.id]) && isKnown(r.stats[r.id])) {
      m = { kind: 'learned', text: 'learned', sub: q.symbol }
    }
    if (!m) return
    setMoment({ ...m, key: Date.now() })
    if (settings.drillCues) playCue(m.kind === 'learned' ? 'learned' : 'level')
    const kind = m.kind
    const t = window.setTimeout(() => {
      setMoment(null)
      // A level-up covers the strip, and the next chord is already under it: its
      // two seconds start when it can be seen, unless it was played blind.
      if (kind !== 'learned' && verdictRef.current.kind === 'pending') r.startedAt.current = performance.now()
    }, MOMENT_MS[kind])
    return () => window.clearTimeout(t)
  }, [r.stats])

  const marks = useMemo(
    () => (fresh() || v.kind !== 'pending' ? chordMarks(held, q.rootPc, q.chord, v.kind === 'miss') : new Map()),
    [held, r.id, v.kind],
  )

  const verdict =
    v.kind === 'fast'
      ? seconds(v.ms)
      : v.kind === 'slow'
        ? `${seconds(v.ms)} · not yet learned`
        : v.kind === 'miss'
          ? `wrong · ${q.spelled.join(' ')}`
          : v.kind === 'right'
            ? 'right'
            : late
              ? 'no rush · play it right'
              : '…'

  const here = ladder.stages[ladder.current]
  const stageOfChord = STAGES.findIndex((s) => s.chord.id === q.chord.id)
  const tag =
    role === 'new' ? 'new chord' : role === 'review' ? 'throwback' : stageOfChord < ladder.current ? 'again' : `level ${stageOfChord + 1}`

  return (
    <Workspace
      sidebar={
        <>
          <DrillPicker />
          <section className="side-group">
            <h3>the ladder</h3>
            <ol className="ladder">
              {ladder.stages.map((s, i) => {
                const state = s.done ? 'done' : i === ladder.current ? 'now' : s.introduced ? 'open' : 'locked'
                return (
                  <li key={s.stage.chord.id} data-state={state} title={`${s.stage.chord.name}: ${s.known} of ${s.total} learned`}>
                    <span className="ladder-n">{s.done ? '✓' : i + 1}</span>
                    <span className="ladder-name">{s.stage.chord.suffix}</span>
                    <span className="ladder-bar" aria-hidden="true">
                      <i style={{ width: `${(100 * s.known) / s.total}%` }} />
                    </span>
                    <span className="ladder-count">
                      {s.known}/{s.total}
                    </span>
                  </li>
                )
              })}
            </ol>
            <div className="side-buttons">
              <button onClick={r.skip}>skip</button>
              <button className="small" onClick={r.reset}>
                start over
              </button>
            </div>
            <p className="side-note">
              The drill picks the chords: one type at a time, the twelve roots from all-white keys to the most black
              ones. Root position, any octave. It waits for the right chord; under {GOAL_MS / 1000}s counts toward
              learned. Every {THROWBACK_EVERY} chords or so a learned one comes back, to check it is still there.
            </p>
          </section>

          <FocusPanel stats={r.stats} ids={LADDER} current={r.id} label={(id) => chordQuestion(id).symbol} />
        </>
      }
      banner={
        <div className={`prompt speed ladder-prompt ${verdictClass(v)}`}>
          <div className="ladder-head">
            <span className={`ladder-tag tag-${role}`}>{tag}</span>
            <span className="ladder-level">
              {here.stage.chord.name} · {here.known}/{here.total}
            </span>
            <span className="ladder-pips" aria-label={`${here.known} of ${here.total} ${here.stage.chord.name} chords learned`}>
              {here.stage.items.map((id) => (
                <i key={id} data-state={isKnown(r.stats[id]) ? 'known' : r.stats[id]?.level !== undefined ? 'learning' : undefined} data-now={id === r.id || undefined} />
              ))}
            </span>
          </div>
          <Swap k={String(r.round)}>
            <div className="chord-symbol">{q.symbol}</div>
          </Swap>
          <Swap k={q.chord.id}>
            <div className="voicing-name">{q.chord.name}</div>
          </Swap>
          {combo >= 2 && (
            <span key={combo} className={`streak${combo >= 5 ? ' hot' : ''}`} title={`best this sitting: ${best}`}>
              ×{combo}
              <small>in a row</small>
            </span>
          )}
          <Swap className="at-end" k={`${r.round}:${verdict}`}>
            <div className="verdict">{verdict}</div>
          </Swap>
          <span key={`${r.round}:${spoken}`} className={`goal-bar${v.kind === 'pending' ? '' : ' stopped'}`} aria-hidden="true" />
          {moment && (
            <div key={moment.key} className={`moment moment-${moment.kind}`} role="status">
              {moment.kind !== 'learned' && <Sparks />}
              <strong>{moment.text}</strong>
              {moment.sub && <span>{moment.sub}</span>}
            </div>
          )}
        </div>
      }
      aside={
        <SpeedGrid
          rows={CHORDS.map((c) => ({ id: c.id, label: c.suffix, name: c.name }))}
          stats={r.stats}
          current={r.id}
          practice="focus"
        />
      }
      marks={marks}
    />
  )
}

/** Chord glyphs bursting out of a level-up. */
function Sparks() {
  const bits = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        ch: ['7', 'Δ', 'ø', '♭', '♯', '°', 'm7', '♪'][i % 8],
        x: Math.cos((i / 18) * Math.PI * 2) * (120 + Math.random() * 160),
        y: Math.sin((i / 18) * Math.PI * 2) * (30 + Math.random() * 40),
        d: Math.random() * 0.25,
      })),
    [],
  )
  return (
    <span className="sparks" aria-hidden="true">
      {bits.map((b, i) => (
        <i key={i} style={{ ['--x' as string]: `${b.x}px`, ['--y' as string]: `${b.y}px`, animationDelay: `${b.d}s` }}>
          {b.ch}
        </i>
      ))}
    </span>
  )
}
