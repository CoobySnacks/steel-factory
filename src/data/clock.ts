import type { ClockRow } from '../types'

/** A plain example day. Everyone changes it to their own in Settings. */
export const WEEKDAY_CLOCK: ClockRow[] = [
  { id: 'wake', time: '07:00', what: 'Wake up', note: 'Water and a few easy carbs before training' },
  { id: 'gym', time: '07:30', what: 'Train', note: 'Lift Monday, Wednesday, Friday. Run and core Tuesday, Thursday.' },
  { id: 'breakfast', time: '09:00', what: 'Breakfast', note: 'Protein first' },
  { id: 'lunch', time: '12:30', what: 'Lunch' },
  { id: 'snack', time: '15:30', what: 'Snack' },
  { id: 'dinner', time: '18:30', what: 'Dinner' },
  { id: 'lights', time: '22:30', what: 'Lights out', note: 'Seven hours of sleep or more' },
]
export const SATURDAY_NOTE = 'Long run, whenever suits you.'
export const SUNDAY_NOTE = 'Rest, an easy walk, groceries and food for the week.'
