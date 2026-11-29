import { isBlack, pcOf } from './music'

// A touch keyboard drawn in plain DOM. Keys answer on pointerdown, not click:
// a finger on glass should sound the moment it lands, with no 300 ms wait.

export type KeyState = 'on' | 'right' | 'wrong' | 'missing' | 'mark' | 'lh'

type Props = {
  low: number
  high: number
  states: Map<number, KeyState>
  onKey?: (midi: number) => void
  /** Small labels on keys (note names after an answer). */
  labels?: Map<number, string>
  /** A picture, not an instrument: shorter and inert. */
  still?: boolean
}

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']

export function Keys({ low, high, states, onKey, labels, still }: Props) {
  const whites: number[] = []
  for (let m = low; m <= high; m++) if (!isBlack(m)) whites.push(m)
  const w = 100 / whites.length
  const blackW = w * 0.62
  const indexOf = new Map(whites.map((m, i) => [m, i]))

  const keyProps = (m: number) => {
    const state = states.get(m)
    return {
      'data-state': state,
      'aria-label': NAMES[pcOf(m)] + (Math.floor(m / 12) - 1),
      'aria-pressed': state === 'on' ? true : undefined,
      onPointerDown: onKey
        ? (e: React.PointerEvent) => {
            e.preventDefault()
            onKey(m)
          }
        : undefined,
    }
  }

  return (
    <div className={`kb${still ? ' kb-still' : ''}`} role={onKey ? 'group' : 'img'} aria-label="keyboard">
      {whites.map((m, i) => (
        <button
          key={m}
          type="button"
          tabIndex={onKey ? 0 : -1}
          className="kb-white"
          style={{ left: `${i * w}%`, width: `${w}%` }}
          disabled={!onKey}
          {...keyProps(m)}
        >
          {labels?.get(m) && <span className="kb-label">{labels.get(m)}</span>}
          {!labels?.get(m) && pcOf(m) === 0 && !still && <span className="kb-c">C</span>}
        </button>
      ))}
      {Array.from({ length: high - low + 1 }, (_, k) => low + k)
        .filter(isBlack)
        .map((m) => {
          const left = indexOf.get(m - 1)
          if (left === undefined) return null
          return (
            <button
              key={m}
              type="button"
              tabIndex={onKey ? 0 : -1}
              className="kb-black"
              style={{ left: `${(left + 1) * w - blackW / 2}%`, width: `${blackW}%` }}
              disabled={!onKey}
              {...keyProps(m)}
            >
              {labels?.get(m) && <span className="kb-label">{labels.get(m)}</span>}
            </button>
          )
        })}
    </div>
  )
}
