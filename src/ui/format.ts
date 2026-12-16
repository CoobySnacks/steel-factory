import type { Scheme, StackSwitch } from '../types'
import { exercise, type Exercise } from '../data/exercises'
import { num } from '../engine/progression'

export const SAFETY_NOTE = 'Set the safety arms before your first set.'
export const stackNote = (s: StackSwitch) =>
  `${exercise(s.from).name} passed the ${num(s.max)} lb stack, so this is one ${exercise(exercise(s.from).single!).per === 'leg' ? 'leg' : 'arm'} at a time.`

const range = (s: Scheme) => (s.lo === s.hi ? String(s.lo) : `${s.lo}–${s.hi}`)
export const repRange = range

/** "3 × 6–8", "2 × 30–45 sec per side", "6–8 rounds" */
export function setsText(s: Scheme, ex: Exercise): string {
  if (s.unit === 'rounds') return `${range(s)} rounds`
  const unit = s.unit === 'sec' ? ' sec' : s.unit === 'yd' ? ' yd' : ''
  return `${s.sets} × ${range(s)}${unit}${ex.per ? ` per ${ex.per}` : ''}`
}

/** Big number and its small unit. */
export function weightParts(ex: Exercise, w: number | null): [string, string] {
  if (ex.sprint) return ['20 s on, 40 s off', '']
  if (ex.load === 'added') return w ? [`+${num(w)}`, 'lb added'] : ['Body weight', '']
  if (w == null || ex.load === 'none') return ['Body weight', '']
  return [num(w), ex.perHand ? 'lb per hand' : 'lb']
}
export const weightText = (ex: Exercise, w: number | null) => weightParts(ex, w).filter(Boolean).join(' ')
export const rirText = (s: Scheme) => (s.rir ? `${s.rir[0] === s.rir[1] ? s.rir[0] : `${s.rir[0]}–${s.rir[1]}`} in the tank` : null)
export const unitName = (s: Scheme) => ({ reps: 'Reps', sec: 'Seconds', yd: 'Yards', rounds: 'Rounds' })[s.unit]
