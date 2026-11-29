import { resumeAudio } from '../audio'
import { playCue, type Cue } from '../drills/cues'
import { instrument } from '../instrument'
import type { Sound } from './items'

// Pocket's sound: the keyboard app's own sampled grand (the synth piano covers
// while it downloads), the same answer chimes, and a buzz on a miss where the
// phone has one.

let on = true

export function setSoundOn(v: boolean): void {
  on = v
  instrument.setVoice(v ? 'grand' : 'off')
}

/** Starts the grand downloading. Call from a tap: browsers want a gesture first. */
export function warmUp(): void {
  if (!on) return
  instrument.setVoice('grand')
  void resumeAudio().catch(() => {})
}

/**
 * A pending release per key. A key struck again before its last release fires
 * must not be cut off by it.
 */
const releases = new Map<number, number>()
const timers = new Set<number>()

function strike(midi: number, dur: number, velocity = 84): void {
  if (!on) return
  const prev = releases.get(midi)
  if (prev !== undefined) window.clearTimeout(prev)
  instrument.play('on', midi, velocity)
  const t = window.setTimeout(() => {
    releases.delete(midi)
    instrument.play('off', midi)
  }, dur * 1000)
  releases.set(midi, t)
}

export function tapNote(midi: number): void {
  strike(midi, 1.1, 90)
}

/** Plays a prompt's sound; returns a stop function, and calls `done` when it has rung out. */
export function playSound(sound: Sound, done?: () => void): () => void {
  stopSound()
  if (!on) {
    done?.()
    return () => {}
  }
  void resumeAudio().catch(() => {})
  let end = 0
  for (const e of sound.events) {
    end = Math.max(end, e.at + e.dur)
    const t = window.setTimeout(() => {
      timers.delete(t)
      for (const n of e.notes) strike(n, e.dur, 78)
    }, e.at * 1000)
    timers.add(t)
  }
  const t = window.setTimeout(() => {
    timers.delete(t)
    done?.()
  }, end * 1000)
  timers.add(t)
  return stopSound
}

export function stopSound(): void {
  for (const t of timers) window.clearTimeout(t)
  timers.clear()
}

export function cue(c: Cue): void {
  if (on) playCue(c)
  if (c === 'wrong') navigator.vibrate?.(40)
}
