import type { DayKind, Unit } from '../types'

export interface Slot {
  id: string
  /** In order: the program's exercise first, then the swaps. */
  options: string[]
  /** 'phase' = ★ lift, follows the phase table. */
  scheme: 'phase' | { sets: number; lo: number; hi: number; rir: [number, number] | null; unit?: Unit }
  /** Done back to back with this slot. */
  pair?: string
}

export interface DayPlan {
  kind: DayKind
  name: string
  tag: 'Lift' | 'Run + core' | 'Long run' | 'Rest'
  minutes: number | null
  slots: Slot[]
}

const acc = (sets: number, lo: number, hi: number, rir: [number, number] | null = [1, 2], unit: Unit = 'reps') => ({ sets, lo, hi, rir, unit })

export const DAYS: Record<DayKind, DayPlan> = {
  A: {
    kind: 'A', name: 'Full body A', tag: 'Lift', minutes: 70, slots: [
      { id: 'A1', options: ['back-squat', 'smith-squat', 'leg-press'], scheme: 'phase' },
      { id: 'A2', options: ['overhead-press', 'seated-db-press', 'smith-press'], scheme: 'phase' },
      { id: 'A3', options: ['pull-up', 'lat-pulldown'], scheme: 'phase' },
      { id: 'A4', options: ['seated-leg-curl', 'db-rdl', 'rdl', 'single-leg-rdl', 'split-squat'], scheme: acc(3, 10, 12), pair: 'A5' },
      { id: 'A5', options: ['incline-db-press', 'chest-press'], scheme: acc(3, 10, 12), pair: 'A4' },
      { id: 'A6', options: ['cable-lateral', 'db-lateral'], scheme: acc(3, 12, 15), pair: 'A7' },
      { id: 'A7', options: ['smith-calf-raise', 'calf-press'], scheme: acc(3, 12, 15), pair: 'A6' },
      { id: 'A8', options: ['ez-curl', 'db-curl'], scheme: acc(3, 10, 12), pair: 'A9' },
      { id: 'A9', options: ['rope-pushdown', 'db-oh-triceps'], scheme: acc(3, 10, 12), pair: 'A8' },
    ],
  },
  tue: {
    kind: 'tue', name: 'Speed run + core', tag: 'Run + core', minutes: 50, slots: [
      { id: 'T1', options: ['cable-crunch', 'db-crunch'], scheme: acc(3, 10, 15) },
      { id: 'T2', options: ['hanging-knee-raise', 'lying-leg-raise'], scheme: acc(3, 8, 12) },
      { id: 'T3', options: ['pallof', 'side-plank'], scheme: acc(2, 10, 10, null) },
    ],
  },
  B: {
    kind: 'B', name: 'Full body B', tag: 'Lift', minutes: 70, slots: [
      { id: 'B1', options: ['bench-press', 'db-bench', 'chest-press'], scheme: 'phase' },
      { id: 'B2', options: ['low-row', 'chest-supported-row'], scheme: 'phase' },
      { id: 'B3', options: ['rdl', 'db-rdl'], scheme: acc(3, 8, 10, [3, 3]) },
      { id: 'B4', options: ['leg-press', 'smith-squat'], scheme: acc(3, 10, 12) },
      { id: 'B5', options: ['db-lateral', 'cable-lateral'], scheme: acc(3, 15, 20), pair: 'B6' },
      { id: 'B6', options: ['reverse-fly', 'face-pull', 'db-reverse-fly'], scheme: acc(3, 15, 20), pair: 'B5' },
      { id: 'B7', options: ['cable-oh-triceps', 'db-oh-triceps'], scheme: acc(3, 10, 12), pair: 'B8' },
      { id: 'B8', options: ['incline-curl', 'db-curl'], scheme: acc(3, 10, 12), pair: 'B7' },
      { id: 'B9', options: ['bird-dog'], scheme: acc(2, 10, 10, null) },
    ],
  },
  thu: {
    kind: 'thu', name: 'Easy run, ropes + core', tag: 'Run + core', minutes: 55, slots: [
      { id: 'H1', options: ['battle-ropes', 'ski-sprint', 'bike-sprint', 'rower-sprint'], scheme: acc(1, 6, 8, null, 'rounds') },
      { id: 'H2', options: ['carry'], scheme: acc(4, 40, 40, null, 'yd') },
      { id: 'H3', options: ['ab-wheel', 'front-plank'], scheme: acc(3, 8, 12) },
      { id: 'H4', options: ['dead-bug-ball', 'dead-bug'], scheme: acc(3, 8, 10, null) },
      { id: 'H5', options: ['side-plank'], scheme: acc(2, 30, 45, null, 'sec') },
    ],
  },
  C: {
    kind: 'C', name: 'Full body C', tag: 'Lift', minutes: 70, slots: [
      { id: 'C1', options: ['front-squat', 'leg-press', 'goblet-squat'], scheme: 'phase' },
      { id: 'C2', options: ['db-bench', 'chest-press'], scheme: acc(3, 8, 12) },
      { id: 'C3', options: ['lat-pulldown', 'low-row'], scheme: acc(3, 10, 12) },
      { id: 'C4', options: ['smith-hip-thrust', 'hip-thrust'], scheme: acc(3, 8, 12) },
      { id: 'C5', options: ['db-row', 'low-row'], scheme: acc(3, 10, 12) },
      { id: 'C6', options: ['leg-extension', 'goblet-squat-heels'], scheme: acc(3, 12, 15) },
      { id: 'C7', options: ['single-leg-curl', 'seated-leg-curl'], scheme: acc(3, 12, 15) },
      { id: 'C8', options: ['hammer-curl'], scheme: acc(2, 10, 12), pair: 'C9' },
      { id: 'C9', options: ['bar-pushdown', 'rope-pushdown'], scheme: acc(2, 10, 12), pair: 'C8' },
      { id: 'C10', options: ['calf-press', 'smith-calf-raise'], scheme: acc(3, 12, 20) },
    ],
  },
  sat: { kind: 'sat', name: 'Long run', tag: 'Long run', minutes: null, slots: [] },
  sun: { kind: 'sun', name: 'Rest day', tag: 'Rest', minutes: null, slots: [] },
}

export const SLOTS: Record<string, Slot> = Object.fromEntries(Object.values(DAYS).flatMap(d => d.slots).map(s => [s.id, s]))
export const LIFT_DAYS: DayKind[] = ['A', 'B', 'C']
export const RUN_DAYS: DayKind[] = ['tue', 'thu', 'sat']

export const REST = { main: 150, pair: 45, other: 75 }
