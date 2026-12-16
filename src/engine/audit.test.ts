import { describe, expect, it } from 'vitest'
import type { Profile, Session, Settings } from '../types'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { addDays, isPractice, moveStart } from './calendar'
import { ramp, adjust } from './find'
import { suggestNext } from './levels'
import { findPlan, limitFor, pickExercise, planDay, resolveSlot, schemeFor } from './plan'
import { yearSummary } from './stats'
import { forgetLift, fromDraft, NEW_DRAFT } from './setup'
import { ctx, did, next, settings, slotDate, START } from './testkit'

/** Everything the full check of the program rules found. */
const at = (slot: string, ex: string, week: number, sessions: Session[], o: { date?: string; settings?: Partial<Settings>; profile?: Partial<Profile> } = {}) => {
  const c = ctx(sessions, o.settings)
  return resolveSlot(SLOTS[slot], ex, week, o.date ?? slotDate(slot, week), { ...c, profile: { ...c.profile, ...o.profile } })
}

describe('Moving the start date', () => {
  const squat = did('L1', 10, 245, [5, 5, 5, 5], { rir: 2 }), press = did('U3', 10, 60, [11, 11, 11])
  const moved = [squat, press].map(s => { const x = structuredClone(s); moveStart(x, '2027-04-12'); return x })
  it('never turns logged workouts into practice', () => {
    expect(moved.map(isPractice)).toEqual([false, false])
    expect(isPractice(did('U1', 0, 150, [6]))).toBe(true)
    expect(yearSummary(moved, '2027-04-12').lifts).toBe(2)
    const twice = structuredClone(moved[0]); moveStart(twice, '2027-05-03')
    expect(isPractice(twice)).toBe(false)
    const practice = did('U1', 0, 150, [6]); moveStart(practice, '2027-04-12')
    expect(isPractice(practice)).toBe(true)
  })
  it('still comes back lighter after time away', () => {
    const o = { date: '2027-04-14', profile: { startDate: '2027-04-12' } }
    expect(at('L1', 'back-squat', 1, moved, o).target).toMatchObject({ weight: 180, move: 'away' }) // 80% of the week 1 weight
    expect(at('U3', 'incline-db-press', 1, moved, o).target.move).toBe('away')
    expect(at('L1', 'back-squat', 1, [squat], { date: '2028-03-08', profile: { startDate: '2028-03-06' } }).target.move).toBe('away') // a new year too
  })
})

describe('What the gym has', () => {
  it('never sends a search past a cap or the top of a stack', () => {
    const rdl = findPlan(SLOTS.L2, 'rdl', 1, START, ctx()).scheme
    expect(ramp([{ weight: 225, reps: 8, done: true, rir: 4 }], rdl, exercise('rdl'), 5, 225)).toMatchObject({ status: 'found', weight: 225 })
    expect(ramp([{ weight: 200, reps: 8, done: true, rir: 4 }], rdl, exercise('rdl'), 5, 225).text).toBe('Too light. Go to 225 lb.')
    expect(adjust([{ weight: 150, reps: 12, done: true, rir: 4 }], 0, schemeFor(SLOTS.F5, exercise('lat-pulldown'), 2), exercise('lat-pulldown'), 5, 150)).toBeNull()
    expect(findPlan(SLOTS.L3, 'leg-press', 1, START, ctx([], { stackMax: { legpress: 70 } })).target.weight).toBeLessThanOrEqual(70)
  })
  it('never offers more than the stack in the middle of a workout', () => {
    const sets = [{ weight: 200, reps: 6, done: true, rir: 4 }, { weight: 200, reps: null, done: false }]
    expect(suggestNext(sets, 0, schemeFor(SLOTS.F3, exercise('low-row'), 9), exercise('low-row'), 173)?.weight).toBeGreaterThan(200)
    expect(suggestNext(sets, 0, schemeFor(SLOTS.F3, exercise('low-row'), 9), exercise('low-row'), 173, 5, 200)).toBeNull()
  })
  it('stops dumbbells at 120 and kettlebells at 45', () => {
    expect(next('U4', 20, [did('U4', 19, 120, [12, 12, 12])], { ex: 'db-row' }).weight).toBe(120)
    expect(limitFor(exercise('db-bench'), settings())!.at).toBe(120)
    const kettlebells = settings({ equipment: settings().equipment.filter(x => x !== 'dumbbells') })
    expect(limitFor(exercise('carry'), kettlebells)!.at).toBe(45)
  })
  it('keeps one arm within the stack', () => {
    expect(at('F5', 'lat-pulldown', 1, [], { settings: { stackMax: { pulldown: 50 } } }).target.weight).toBeLessThanOrEqual(50)
  })
  it('never plans one exercise twice in a day', () => {
    for (const gone of [['rack', 'smith'], ['rack', 'dumbbells'], ['pulldown', 'pullup'], ['cable', 'dumbbells']]) {
      const c = ctx([], { equipment: settings().equipment.filter(x => !gone.includes(x)) })
      for (const k of ['A', 'B', 'C', 'tue', 'thu'] as const) {
        const ids = planDay(k, 1, START, c).filter(i => !i.missingGear).map(i => i.exerciseId)
        expect(ids.length).toBe(new Set(ids).size)
      }
    }
  })
  it('says so when something that hurt has no swap', () => {
    const both = ctx(SLOTS.L2.options.map((ex, i) => did('L2', i + 1, 60, [8], { ex, pain: true })))
    expect(pickExercise(SLOTS.L2, both).hurt).toBe(true)
    expect(pickExercise(SLOTS.L2, ctx()).hurt).toBeUndefined()
  })
})

describe('Accessories', () => {
  it('ignore a set that was saved without its weight', () => {
    const t = next('U3', 3, [did('U3', 1, 50, [12, 12, 12]), did('U3', 2, [null, 55, 55] as number[], [12, 12, 12], { target: 55 })])
    expect(t.weight).toBeGreaterThanOrEqual(55)
  })
  it('only keep a heavier weight when every set holds', () => {
    const try60 = (reps: number[], weight: number | number[] = 60) => next('U3', 2, [did('U3', 1, weight, reps, { target: 50 })]).weight
    expect(try60([11, 10, 10])).toBe(60)
    expect(try60([10, 8, 7])).toBe(50)
    expect(try60([7, 6, 5])).toBe(50)
    expect(try60([12, 10, 6], [50, 60, 60])).toBe(50)
  })
  it('never go up from no plates because of time off or misses', () => {
    const none = [1, 2].map(w => did('F6', w, 0, [8, 8, 8], { scheme: { find: 'confirm', rir: [2, 3] }, rir: 2 }))
    expect(next('F6', 6, none, { date: addDays(slotDate('F6', 2), 20) }).weight).toBe(0)
    expect(next('F6', 5, [...none, did('F6', 3, 0, [5, 5, 5]), did('F6', 4, 0, [5, 5, 5])]).weight).toBe(0)
  })
  it('start a deload and a maintenance week with their own words', () => {
    const log = [did('L3', 12, 265, [12, 12, 12])], weeks = { [addDays(START, 84)]: 'maintain' as const }
    expect(next('L3', 13, log).why).toContain('Deload')
    expect(next('L3', 13, log, { settings: { weeks } }).why).toContain('Maintenance week')
  })
})

describe('Main lifts', () => {
  it('always go up after every set hits the top of the range', () => {
    const t = next('F1', 2, [did('F1', 1, 80, [8, 8, 8], { rir: 2, target: 80 })])
    expect(t).toMatchObject({ weight: 85 })
    expect(t.why).toContain('Up 5 lb to 85 lb: every set hit 8.')
    expect(next('F1', 2, [did('F1', 1, 80, [8, 8, 7], { rir: 2, target: 80 })]).weight).toBe(80)
    expect(next('F1', 2, [did('F1', 1, 80, [8, 8, 8], { rir: 0, target: 80 })]).weight).toBe(80) // nothing left: hold
  })
  it('check the level when the first session back was a deload', () => {
    const r = at('L1', 'back-squat', 14, [did('L1', 10, 245, [5, 5, 5, 5], { rir: 2 }), did('L1', 13, 195, [5, 5])])
    expect(r.scheme.plus).toBe(true)
  })
  it('round to 5 lb on every machine', () => {
    const levelEdits = [{ lift: 'leg-press', level: 359, date: '2027-01-01', at: 0 }]
    expect(at('F2', 'leg-press', 9, [], { settings: { levelEdits } }).target.weight).toBe(295)
  })
})

describe('Saying “I don’t know” later', () => {
  it('keeps the weights that were already trained', () => {
    const max = (weight: number) => ({ how: 'max' as const, weight, reps: null })
    const made = fromDraft({ ...NEW_DRAFT, name: 'N', bodyWeight: 173, runs: 'yes', pullups: 10, lifts: { squat: max(315), bench: max(225), press: max(115) } } as never, START)
    const c = { ...ctx([did('L3', 1, 265, [12, 12, 12], { rir: 3 })]), profile: made.profile }
    const before = resolveSlot(SLOTS.L3, 'leg-press', 2, slotDate('L3', 2), c)
    const after = resolveSlot(SLOTS.L3, 'leg-press', 2, slotDate('L3', 2), { ...c, profile: forgetLift('squat', c).profile })
    expect(before.target.weight).toBeGreaterThan(265)
    expect(after.target.weight).toBe(before.target.weight)
  })
})
