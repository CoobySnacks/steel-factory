import type { DayKind, Entry, ISODate, RunLog, Scheme, Session, Settings } from '../types'
import { exercise } from '../data/exercises'
import { DEFAULT_EQUIPMENT } from '../data/equipment'
import { DAYS, SLOTS } from '../data/sessions'
import { dateOf, schemeFor, targetForSlot, type Ctx } from './plan'
import { blockOf } from './calendar'

/** Example lifter used only by the tests. */
export const START = '2027-01-04'
export const settings = (o: Partial<Settings> = {}): Settings => ({ equipment: DEFAULT_EQUIPMENT, steps: {}, rdlCap: 225, clock: {}, stackMax: {}, ...o })
export const ctx = (sessions: Session[] = [], o: Partial<Settings> = {}): Ctx => ({
  profile: { name: 'Test', bodyWeight: 173, maxes: { squat: 315, bench: 225, press: 115 }, startDate: START },
  settings: settings(o), sessions, bodyWeight: 173,
})

const KIND: Record<string, DayKind> = { A: 'A', B: 'B', C: 'C', T: 'tue', H: 'thu' }
export const slotDate = (slotId: string, week: number): ISODate => dateOf(week, KIND[slotId[0]], START)

/** A logged session with one exercise. reps null = skipped set. */
export function did(slotId: string, week: number, weight: number | number[] | null, reps: (number | null)[], o: { ex?: string; date?: ISODate; pain?: boolean; scheme?: Partial<Scheme>; bodyWeight?: number } = {}): Session {
  const exId = o.ex ?? SLOTS[slotId].options[0]
  const planned = slotDate(slotId, week)
  const entry: Entry = {
    id: `${slotId}:${exId}`, slotId, exerciseId: exId, scheme: { ...schemeFor(SLOTS[slotId], exercise(exId), week), ...o.scheme },
    target: null, move: 'same', why: '', pain: o.pain,
    sets: reps.map((r, i) => ({ weight: Array.isArray(weight) ? weight[i] : weight, reps: r, done: r != null })),
  }
  return session(KIND[slotId[0]], week, { entries: [entry], performedOn: o.date ?? planned, bodyWeight: o.bodyWeight ?? 173 })
}

export function session(kind: DayKind, week: number, o: Partial<Session> = {}): Session {
  const id = dateOf(week, kind, START)
  return { id, kind, week, programStart: START, performedOn: id, startedAt: 1, finishedAt: 2, bodyWeight: 173, entries: [], run: null, ...o }
}

export const run = (o: Partial<RunLog> = {}): RunLog => ({
  plan: { type: 'easy', miles: 2, label: '2 mi easy' }, miles: 2, seconds: 1440, where: 'treadmill', feel: 'okay', rounds: null, cross: null, ...o,
})

/** The target for a slot in a given week, after a log. */
export const next = (slotId: string, week: number, sessions: Session[], o: { ex?: string; date?: ISODate; settings?: Partial<Settings> } = {}) =>
  targetForSlot(SLOTS[slotId], o.ex ?? SLOTS[slotId].options[0], week, o.date ?? slotDate(slotId, week), ctx(sessions, o.settings)).target

export { DAYS, SLOTS, blockOf }
