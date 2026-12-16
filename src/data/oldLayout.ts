import type { Unit } from '../types'
import { SLOTS, type DayPlan, type Slot } from './sessions'

const acc = (sets: number, lo: number, hi: number, rir: [number, number] | null = [1, 2], unit: Unit = 'reps') => ({ sets, lo, hi, rir, unit })

/** The three full-body days from before the Upper / Lower / Full body layout. Workouts logged with it keep it. */
export const OLD_DAYS: Record<'A' | 'B' | 'C', DayPlan> = {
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
}

/** Where each old slot lives now. Friday's extra calf press has no slot any more: it is the swap for calf raises. */
export const MOVED: Record<string, string> = {
  A1: 'L1', A2: 'F1', A3: 'U2', A4: 'L4', A5: 'U3', A6: 'U5', A7: 'L5', A8: 'U6', A9: 'U7',
  B1: 'U1', B2: 'F3', B3: 'L2', B4: 'L3', B5: 'L6', B6: 'L7', B7: 'L8', B8: 'L9', B9: 'L10',
  C1: 'F2', C2: 'F4', C3: 'F5', C4: 'F6', C5: 'U4', C6: 'F7', C7: 'F8', C8: 'F9', C9: 'F10',
}

for (const s of Object.values(OLD_DAYS).flatMap(d => d.slots)) SLOTS[s.id] = s

export const nowId = (slotId: string) => MOVED[slotId] ?? slotId
/** The slot as the program has it now. */
export const nowSlot = (slotId: string): Slot => SLOTS[nowId(slotId)]
