export interface Block {
  id: 'winter' | 'spring' | 'summer' | 'fall' | 'strength'
  name: string
  from: number
  to: number
  goal: string
  lifting: string
  running: string
}

export const BLOCKS: Block[] = [
  { id: 'winter', name: 'Winter build', from: 1, to: 13, goal: 'Gain strength and 4–6 lb', lifting: 'Foundation, then size, then strength. In the size weeks, Monday’s accessories get a fourth set. Rep-max check in week 12.', running: 'Build from 1.5-mile runs to a steady 5K.' },
  { id: 'spring', name: 'Spring cut', from: 14, to: 23, goal: 'Lose ½–¾ lb a week, lose no strength', lifting: 'Keep the weight on the bar. Accessories do one set fewer, never below 2.', running: 'Hard 4-minute rounds on Tuesday, 5 miles on Saturday.' },
  { id: 'summer', name: 'Summer hold', from: 24, to: 35, goal: 'Stay lean, maintain strength', lifting: 'Three sets of 5–7 on the main lifts, week in, week out.', running: 'The running peak. Timed 5K in weeks 25, 30 and 34.' },
  { id: 'fall', name: 'Fall build', from: 36, to: 47, goal: 'Lifts up, waist unchanged', lifting: 'Size, with a fourth set on Monday’s accessories, then strength, then a three-week peak. Rep-max check in week 46.', running: 'Hold fitness on 4 miles long and one hard day. Thursday can be a bike ride.' },
  { id: 'strength', name: 'Winter strength', from: 48, to: 52, goal: 'Push estimated maxes', lifting: 'Three strength weeks, then two light holiday weeks.', running: 'Hold fitness, then easy holiday miles.' },
]

export interface Phase {
  name: string
  from: number
  to: number
  sets: number
  lo: number
  hi: number
  rir: [number, number] | null
  deload?: boolean
}

export const PHASES: Phase[] = [
  { name: 'Foundation', from: 1, to: 4, sets: 3, lo: 6, hi: 8, rir: [2, 3] },
  { name: 'Size', from: 5, to: 8, sets: 3, lo: 8, hi: 10, rir: [1, 2] },
  { name: 'Strength', from: 9, to: 12, sets: 4, lo: 4, hi: 6, rir: [1, 2] },
  { name: 'Deload', from: 13, to: 13, sets: 2, lo: 5, hi: 5, rir: null, deload: true },
  { name: 'Hold strength', from: 14, to: 22, sets: 3, lo: 4, hi: 6, rir: [1, 2] },
  { name: 'Deload', from: 23, to: 23, sets: 2, lo: 5, hi: 5, rir: null, deload: true },
  { name: 'Maintain', from: 24, to: 28, sets: 3, lo: 5, hi: 7, rir: [1, 2] },
  { name: 'Deload', from: 29, to: 29, sets: 2, lo: 5, hi: 5, rir: null, deload: true },
  { name: 'Maintain', from: 30, to: 34, sets: 3, lo: 5, hi: 7, rir: [1, 2] },
  { name: 'Deload', from: 35, to: 35, sets: 2, lo: 5, hi: 5, rir: null, deload: true },
  { name: 'Size', from: 36, to: 39, sets: 3, lo: 8, hi: 10, rir: [1, 2] },
  { name: 'Strength', from: 40, to: 43, sets: 4, lo: 4, hi: 6, rir: [1, 2] },
  { name: 'Peak', from: 44, to: 46, sets: 4, lo: 3, hi: 5, rir: [1, 1] },
  { name: 'Deload', from: 47, to: 47, sets: 2, lo: 5, hi: 5, rir: null, deload: true },
  { name: 'Strength', from: 48, to: 50, sets: 4, lo: 4, hi: 6, rir: [1, 2] },
  { name: 'Holiday weeks', from: 51, to: 52, sets: 3, lo: 5, hi: 5, rir: [2, 2] },
]

export const REP_MAX_WEEKS = [12, 46]
export const HOLIDAY_WEEKS = [51, 52]
export const DELOAD_WEEKS = PHASES.filter(p => p.deload).map(p => p.from)

export interface KeyDate { week: number; day: number; what: string }
/** day: 0 = Monday … 6 = Sunday */
export const KEY_DATES: KeyDate[] = [
  { week: 1, day: 0, what: 'Day one. Winter build starts' },
  { week: 12, day: 0, what: 'Rep-max check week' },
  { week: 13, day: 0, what: 'Deload week' },
  { week: 13, day: 5, what: 'First 5K check, steady' },
  { week: 14, day: 0, what: 'Spring cut starts' },
  { week: 23, day: 0, what: 'Deload week' },
  { week: 24, day: 0, what: 'Summer hold starts' },
  { week: 25, day: 5, what: 'Timed 5K' },
  { week: 29, day: 0, what: 'Deload week' },
  { week: 30, day: 5, what: 'Timed 5K' },
  { week: 34, day: 5, what: 'Timed 5K' },
  { week: 35, day: 0, what: 'Deload week' },
  { week: 36, day: 0, what: 'Fall build starts' },
  { week: 46, day: 0, what: 'Rep-max check week' },
  { week: 47, day: 0, what: 'Deload week' },
  { week: 48, day: 0, what: 'Winter strength starts' },
  { week: 51, day: 0, what: 'Holiday weeks: two lifts and one run are enough' },
  { week: 52, day: 6, what: 'Last day of the year plan' },
]
