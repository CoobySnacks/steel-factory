import type { DayKind, Unit } from '../types'

export interface Slot {
  id: string
  /** In order: the program's exercise first, then the swaps. */
  options: string[]
  /** 'phase' = ★ lift, follows the phase table. */
  scheme: 'phase' | { sets: number; lo: number; hi: number; rir: [number, number] | null; unit?: Unit }
  /** Done back to back with this slot. */
  pair?: string
  /** One more set in the size phases. */
  bonus?: boolean
}

export interface DayPlan {
  kind: DayKind
  name: string
  tag: 'Lift' | 'Run + core' | 'Bike + core' | 'Long run' | 'Rest'
  minutes: number | null
  /** Shown under the name. */
  note?: string
  slots: Slot[]
}

const acc = (sets: number, lo: number, hi: number, rir: [number, number] | null = [1, 2], unit: Unit = 'reps') => ({ sets, lo, hi, rir, unit })

/** Monday has no leg work, so it has room for a fourth set in the size phases. */
const monday = (id: string, options: string[], lo: number, hi: number, pair?: string): Slot => ({ id, options, scheme: acc(3, lo, hi), bonus: true, ...(pair ? { pair } : {}) })

export const DAYS: Record<DayKind, DayPlan> = {
  A: {
    kind: 'A', name: 'Upper', tag: 'Lift', minutes: 65, note: 'No leg work today. Tomorrow’s intervals get fresh legs.', slots: [
      { id: 'U1', options: ['bench-press', 'db-bench', 'chest-press'], scheme: 'phase' },
      { id: 'U2', options: ['pull-up', 'lat-pulldown'], scheme: 'phase' },
      monday('U3', ['incline-db-press', 'chest-press'], 10, 12, 'U4'),
      monday('U4', ['db-row', 'low-row'], 10, 12, 'U3'),
      monday('U5', ['cable-lateral', 'db-lateral'], 12, 15),
      monday('U6', ['ez-curl', 'db-curl'], 10, 12, 'U7'),
      monday('U7', ['rope-pushdown', 'db-oh-triceps'], 10, 12, 'U6'),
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
    kind: 'B', name: 'Lower', tag: 'Lift', minutes: 75, slots: [
      { id: 'L1', options: ['back-squat', 'smith-squat', 'leg-press'], scheme: 'phase' },
      { id: 'L2', options: ['rdl', 'db-rdl'], scheme: acc(3, 8, 10, [3, 3]) },
      { id: 'L3', options: ['leg-press', 'smith-squat'], scheme: acc(3, 10, 12) },
      // The swaps are for a gym without the machine. Romanian deadlifts are already on this day, so one leg at a time comes first.
      { id: 'L4', options: ['seated-leg-curl', 'single-leg-rdl', 'split-squat', 'db-rdl'], scheme: acc(3, 10, 12) },
      { id: 'L5', options: ['smith-calf-raise', 'calf-press'], scheme: acc(4, 12, 15) },
      { id: 'L6', options: ['db-lateral', 'cable-lateral'], scheme: acc(3, 15, 20), pair: 'L7' },
      { id: 'L7', options: ['reverse-fly', 'face-pull', 'db-reverse-fly'], scheme: acc(3, 15, 20), pair: 'L6' },
      { id: 'L8', options: ['cable-oh-triceps', 'db-oh-triceps'], scheme: acc(3, 10, 12), pair: 'L9' },
      { id: 'L9', options: ['incline-curl', 'db-curl'], scheme: acc(3, 10, 12), pair: 'L8' },
      { id: 'L10', options: ['bird-dog'], scheme: acc(2, 10, 10, null) },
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
    kind: 'C', name: 'Full body', tag: 'Lift', minutes: 75, note: 'Leg accessories stay at 2 sets so tomorrow’s long run isn’t on wrecked legs.', slots: [
      { id: 'F1', options: ['overhead-press', 'seated-db-press', 'smith-press'], scheme: 'phase' },
      { id: 'F2', options: ['front-squat', 'leg-press', 'goblet-squat'], scheme: 'phase' },
      { id: 'F3', options: ['low-row', 'chest-supported-row'], scheme: 'phase' },
      { id: 'F4', options: ['db-bench', 'chest-press'], scheme: acc(3, 8, 12) },
      { id: 'F5', options: ['lat-pulldown', 'low-row'], scheme: acc(3, 10, 12) },
      { id: 'F6', options: ['smith-hip-thrust', 'hip-thrust'], scheme: acc(3, 8, 12) },
      { id: 'F7', options: ['leg-extension', 'goblet-squat-heels'], scheme: acc(2, 12, 15) },
      { id: 'F8', options: ['single-leg-curl', 'seated-leg-curl'], scheme: acc(2, 12, 15) },
      { id: 'F9', options: ['hammer-curl'], scheme: acc(2, 10, 12), pair: 'F10' },
      { id: 'F10', options: ['bar-pushdown', 'rope-pushdown'], scheme: acc(2, 10, 12), pair: 'F9' },
    ],
  },
  sat: { kind: 'sat', name: 'Long run', tag: 'Long run', minutes: null, slots: [] },
  sun: { kind: 'sun', name: 'Rest day', tag: 'Rest', minutes: null, slots: [] },
}

const from = (kind: 'A' | 'B' | 'C', ids: string[]) => ids.map(id => DAYS[kind].slots.find(s => s.id === id)!)
const accessories = (kind: 'A' | 'B' | 'C') => DAYS[kind].slots.filter(s => s.scheme !== 'phase')
/** Weeks 51 and 52: two short sessions are the whole job. Friday only holds extras. */
export const HOLIDAY_DAYS: Record<'A' | 'B' | 'C', DayPlan> = {
  A: { kind: 'A', name: 'Holiday 1', tag: 'Lift', minutes: 40, note: 'Do it on any day this week. Accessories are extra: add any you like inside the workout.', slots: [...from('A', ['U1']), ...from('B', ['L1']), ...from('A', ['U2'])] },
  B: { kind: 'B', name: 'Holiday 2', tag: 'Lift', minutes: 40, note: 'Do it on any day this week. Accessories are extra: add any you like inside the workout.', slots: from('C', ['F1', 'F2', 'F3']) },
  C: { kind: 'C', name: 'Extras', tag: 'Lift', minutes: 45, note: 'All of this is optional. Two lifts and one run are a full week.', slots: accessories('C') },
}
export const EXTRAS: Slot[] = [...accessories('A'), ...accessories('B'), ...accessories('C')]

/** Every slot by id. The old layout's stay, so workouts logged with them still open. Filled in by oldLayout. */
export const SLOTS: Record<string, Slot> = Object.fromEntries(Object.values(DAYS).flatMap(d => d.slots).map(s => [s.id, s]))
export const LIFT_DAYS: DayKind[] = ['A', 'B', 'C']
export const RUN_DAYS: DayKind[] = ['tue', 'thu', 'sat']

export const REST = { main: 150, pair: 45, other: 75 }
