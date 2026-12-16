import { describe, expect, it } from 'vitest'
import type { Session, Settings } from '../types'
import { SLOTS } from '../data/sessions'
import { addDays } from './calendar'
import { levelOf, pickExercise, planDay, resolveSlot, unknownWeight, type Ctx } from './plan'
import { runOn } from './runs'
import { draftErrors, findLabel, firstWeek, forgetLift, fromDraft, liftError, NEW_DRAFT, NO_LIFT, numberFor, pullupsAt, setToMax, shownLift, tooBig, trained, typeLift, typePullups, type Draft, type LiftDraft } from './setup'
import { ctx as existing, did, settings, slotDate, START } from './testkit'
import { baseline, readyToStart } from './weeks'

const max = (weight: number): LiftDraft => ({ how: 'max', weight, reps: null })
const set = (weight: number, reps: number): LiftDraft => ({ how: 'set', weight, reps })
const person = (o: Partial<Draft> = {}, lifts: Partial<Draft['lifts']> = {}, sessions: Session[] = [], s: Partial<Settings> = {}): Ctx => {
  const made = fromDraft({ ...NEW_DRAFT, name: 'New', bodyWeight: 173, runs: 'yes', ...o, lifts: { ...NEW_DRAFT.lifts, ...lifts } }, START)
  return { profile: made.profile, settings: settings({ pullups: made.pullups, ...s }), sessions, bodyWeight: 173 }
}
const plan = (slot: string, c: Ctx, week = 1) => resolveSlot(SLOTS[slot], pickExercise(SLOTS[slot], c).exerciseId, week, slotDate(slot, week), c)
const days = (c: Ctx, week = 1) => (['A', 'B', 'C', 'tue', 'thu'] as const).flatMap(k => planDay(k, week, START, c))
const found = (c: Ctx) => Object.fromEntries(days(c).map(i => [i.exerciseId, i.scheme.find ? 'find' : i.target.weight]))
/** A search that stopped before it was settled. */
const halfway = (slot: string, weight: number) => {
  const s = did(slot, 1, weight, [8], { rir: 4 })
  s.entries[0].scheme = { ...s.entries[0].scheme, lo: 8, hi: 8, rir: [2, 3], find: 'ramp' }
  return s
}

describe('Worked examples from Update 5', () => {
  it('1. typed max', () => {
    const c = person({}, { bench: max(225) })
    expect(levelOf('bench-press', c).level).toBeCloseTo(209.25)
    expect(plan('U1', c)).toMatchObject({ target: { weight: 160 }, scheme: { lo: 6, hi: 8, rir: [2, 3] } })
  })
  it('2. recent set', () => {
    const c = person({}, { bench: set(185, 5) })
    expect(setToMax(185, 5)).toBeCloseTo(215.8, 1)
    expect(levelOf('bench-press', c).level).toBeCloseTo(200.7, 1)
    expect(plan('U1', c).target.weight).toBe(150)
  })
  it('3. one unknown', () => {
    const c = person({ pullups: 10 }, { squat: max(315), press: max(115) })
    const f = found(c)
    expect(f).toMatchObject({ 'back-squat': 225, 'front-squat': 155, 'leg-press': 265, 'overhead-press': 80, 'lat-pulldown': 120 })
    for (const id of ['bench-press', 'low-row', 'incline-db-press', 'db-bench', 'db-row', 'ez-curl', 'incline-curl', 'hammer-curl', 'rope-pushdown', 'bar-pushdown', 'cable-oh-triceps', 'cable-lateral', 'db-lateral', 'reverse-fly']) expect(f[id], id).toBe('find')
    for (const id of ['rdl', 'smith-hip-thrust', 'leg-extension', 'seated-leg-curl', 'single-leg-curl', 'smith-calf-raise', 'cable-crunch', 'carry', 'pallof', 'pull-up']) expect(f[id], id).not.toBe('find')
  })
  it('4. all unknown', () => {
    const c = person()
    for (const i of days(c)) if (i.target.weight != null) expect(i.scheme.find, i.exerciseId).toBe('ramp')
    expect(findLabel(planDay('A', 1, START, c), 1).full).toBe(true)
  })
  it('5. sanity check', () => {
    expect(tooBig('bench', 400, 170)).toBe(true)
    expect(tooBig('bench', 300, 170)).toBe(false)
    expect([tooBig('squat', 467.5, 170), tooBig('squat', 468, 170), tooBig('press', 212.5, 170), tooBig('press', 213, 170)]).toEqual([false, true, false, true])
  })
  it('6. pull-ups', () => {
    const ten = person({ pullups: 10 })
    expect(levelOf('pull-up', ten).level).toBeCloseTo(214.5, 1)
    expect(plan('U2', ten)).toMatchObject({ exerciseId: 'pull-up', target: { weight: 0 } })
    expect(plan('U2', person({ pullups: 3 })).exerciseId).toBe('lat-pulldown')
    expect(plan('U2', person()).exerciseId).toBe('lat-pulldown')
    expect(levelOf('pull-up', person({ pullups: 20 })).level).toBeCloseTo(173 * 1.4 * 0.93)
  })
  it('7. running', () => {
    for (const runs of ['no', 'unknown'] as const) expect(runOn('tue', 1, person({ runs }, { squat: max(315), bench: max(225), press: max(115) }), START)!.label).toBe('20 min easy')
    expect(runOn('tue', 1, person({ runs: 'yes' }), START)!.label).toBe('1.5 mi easy')
  })
  it('8. edit guard', () => {
    const c = existing([did('U1', 1, 200, [6], { rir: 2 })], { levelEdits: [{ lift: 'bench-press', level: 250, date: slotDate('U1', 1), at: 9 }] })
    expect(trained('bench-press', c)).toBe(true) // so the page asks first
    expect(shownLift('bench', c)).toMatchObject({ max: 250, from: 'training' })
    const x = typeLift('bench', 225, undefined, c, slotDate('F1', 1), 10)
    expect(levelOf('bench-press', { ...c, profile: x.profile, settings: { ...c.settings, ...x.settings } }).level).toBe(225)
    expect(x.profile.maxes).toEqual(c.profile.maxes)
    expect(levelOf('bench-press', c).level).toBe(250)
  })
  it('9. late answer', () => {
    const c = person({}, { bench: max(225), press: max(115) })
    expect(plan('L1', c).scheme.find).toBe('ramp')
    const x = typeLift('squat', 185, undefined, c, START, 5)
    const after = { ...c, profile: x.profile, settings: { ...c.settings, ...x.settings } }
    expect(levelOf('back-squat', after).level).toBeCloseTo(172.05)
    expect(plan('L1', after)).toMatchObject({ target: { weight: 130 }, scheme: { lo: 6, hi: 8 } })
    expect(plan('L1', after).scheme.find).toBeUndefined()
    expect(x.profile.discovery).toBeUndefined()
  })
  it('10. existing device', () => {
    const c = existing([did('U1', 1, 200, [6], { rir: 2 })])
    expect(shownLift('bench', c).from).toBe('training')
    expect(shownLift('bench', c).max).toBe(levelOf('bench-press', c).level)
    expect(shownLift('squat', c)).toMatchObject({ max: 315, from: 'typed' })
    expect(days(c).some(i => i.scheme.find)).toBe(false)
    expect(levelOf('pull-up', c).level).toBeCloseTo(173 * 1.3)
  })
})

describe('Discovery, lift by lift', () => {
  it('sends every weighted exercise to one of the numbers', () => {
    expect(['smith-squat', 'split-squat', 'db-rdl', 'hip-thrust', 'calf-press', 'leg-press-single', 'goblet-squat'].map(numberFor)).toEqual(Array(7).fill('squat'))
    expect(['chest-press', 'face-pull', 'db-oh-triceps', 'chest-supported-row', 'db-reverse-fly', 'pushdown-single', 'db-curl'].map(numberFor)).toEqual(Array(7).fill('bench'))
    expect(['seated-db-press', 'smith-press'].map(numberFor)).toEqual(['press', 'press'])
    expect(['lat-pulldown', 'lat-pulldown-neutral', 'db-crunch', 'carry', 'pallof'].map(numberFor)).toEqual(Array(5).fill('bodyWeight'))
  })
  it('keeps body-weight estimates while one lift is known', () => {
    expect(found(person({}, { press: max(115) }))['cable-crunch']).toBe(80)
    expect(found(person())['cable-crunch']).toBe('find')
  })
  it('counts what there is to find', () => {
    const c = person({ pullups: 10 }, { squat: max(315), bench: max(225) })
    expect(findLabel(planDay('C', 1, slotDate('F1', 1), c), 1)).toEqual({ full: false, text: '1 weight to find today' })
    expect(findLabel(planDay('A', 1, START, c), 1)).toEqual({ full: false, text: null })
    expect(findLabel(planDay('A', 3, START, person()), 3).full).toBe(false)
  })
  it('reports only what had to be found, and only when something did', () => {
    const c = person({}, { squat: max(315), bench: max(225) })
    expect(baseline(c).map(r => r.id)).toEqual(['overhead-press'])
    const press = did('F1', 1, 65, [8], { rir: 2, scheme: { find: 'ramp' } })
    expect(readyToStart(c, '2027-01-18')).toBe(false)
    expect(readyToStart({ ...c, sessions: [press] }, '2027-01-18')).toBe(true)
    expect(readyToStart(person({}, { squat: max(315), bench: max(225), press: max(115) }), '2027-01-18')).toBe(false)
  })
  it('lets a typed number win over a search that stopped halfway, also for what follows it', () => {
    const c = person({}, { bench: max(225), press: max(115) }, [halfway('L1', 60), halfway('F2', 50), halfway('L3', 80)])
    expect(unknownWeight('back-squat', c)).toBe(true)
    const x = typeLift('squat', 315, undefined, c, slotDate('F2', 1), 9)
    const after = { ...c, profile: x.profile, settings: { ...c.settings, ...x.settings } }
    const on = (slot: string) => resolveSlot(SLOTS[slot], SLOTS[slot].options[0], 2, slotDate(slot, 2), after)
    expect(on('L1').target.weight).toBe(225)
    expect(on('F2').target.weight).toBe(155)
    expect(on('L3').target.weight).toBe(found(person({}, { squat: max(315) }))[SLOTS.L3.options[0]])
    expect(on('L1').scheme.find).toBeUndefined()
  })
  it('keeps a weight that was already found', () => {
    const s = halfway('U3', 30)
    s.entries[0].sets[0].rir = 3
    s.entries[0].sets[0].reps = 10
    s.entries[0].scheme = { ...s.entries[0].scheme, lo: 10, hi: 12 }
    const c = person({}, { squat: max(315), press: max(115) }, [s])
    const x = typeLift('bench', 225, undefined, c, slotDate('F1', 1), 9)
    expect(plan('U3', { ...c, profile: x.profile, settings: { ...c.settings, ...x.settings } }, 2).target.weight).toBe(30)
  })
  it('can go back to not knowing', () => {
    const c = person({}, { squat: max(315), bench: set(185, 5), press: max(115) })
    const x = forgetLift('bench', c)
    const after = { ...c, profile: x.profile, settings: { ...c.settings, ...x.settings } }
    expect(shownLift('bench', after)).toEqual({ max: null, from: 'unknown' })
    expect(plan('U1', after).scheme.find).toBe('ramp')
  })
  it('shows what comes up first for a sign-up in the middle of a week', () => {
    const c = person({}, { bench: max(225) })
    const days = (today: string) => firstWeek(c, today).main.map(x => [x.id, x.date])
    for (let d = 0; d < 6; d++) {
      const today = addDays(START, d), list = days(today)
      expect(list).toHaveLength(days(START).length)
      expect(list.every(([, date]) => date >= today && date < addDays(today, 7))).toBe(true)
      expect(list.map(x => x[1])).toEqual(list.map(x => x[1]).sort())
    }
    expect(firstWeek(c, addDays(START, 2)).main.find(x => x.id === 'bench-press')).toMatchObject({ day: 'Monday', date: '2027-01-11', item: { target: { weight: plan('U1', c, 2).target.weight } } })
  })
  it('still finds every weight when the first days were over before the sign-up', () => {
    const c = person()
    expect([1, 2, 3].map(w => plan('U1', c, w).scheme.find)).toEqual(['ramp', 'ramp', 'ramp']) // for as long as it takes
    expect(readyToStart(c, addDays(START, 14))).toBe(false)
  })
  it('lists the first week', () => {
    const w = firstWeek(person({ pullups: 10 }, { bench: max(225), press: max(115) }), START)
    expect(w.main.find(x => x.id === 'bench-press')!.item.target.weight).toBe(160)
    expect(w.main.find(x => x.id === 'back-squat')).toMatchObject({ day: 'Wednesday', item: { scheme: { find: 'ramp' } } })
    expect(w.known).toBeGreaterThan(0)
    expect(w.toFind).toBeGreaterThan(0)
  })
})

describe('What can be typed', () => {
  const errors = (o: Partial<Draft>) => Object.keys(draftErrors({ ...NEW_DRAFT, name: 'A', bodyWeight: 173, ...o }))
  it('needs a name and a body weight, nothing else', () => {
    expect(errors({})).toEqual([])
    expect(errors({ name: ' ', bodyWeight: null })).toEqual(['name', 'bodyWeight'])
  })
  it('refuses numbers that cannot be right', () => {
    expect([69, 501].map(bodyWeight => errors({ bodyWeight }))).toEqual([['bodyWeight'], ['bodyWeight']])
    expect([70, 500].map(bodyWeight => errors({ bodyWeight }))).toEqual([[], []])
    expect([2.9, 61, 3, 60].map(bodyFat => errors({ bodyFat }).length)).toEqual([1, 1, 0, 0])
    expect([set(0, 5), set(-5, 5), set(100, 0), set(100, 11), set(100, 2.5), max(0), { ...NO_LIFT, weight: 100 }, { ...NO_LIFT, reps: 5 }].every(d => liftError(d))).toBe(true)
    expect([NO_LIFT, set(100, 1), set(100, 10), max(225)].some(d => liftError(d))).toBe(false)
  })
  it('changes pull-ups without rewriting old sessions', () => {
    const c = person({ pullups: 10 })
    expect(typePullups(4, c, START, 1)).toMatchObject({ profile: { pullups: 4 }, settings: { pullups: false } })
    const log = [did('U2', 1, 0, [8, 8, 8], { ex: 'pull-up', rir: 2 })]
    const x = typePullups(12, { ...c, sessions: log }, slotDate('F1', 1), 9)
    expect(x.profile.pullups).toBe(10)
    expect(pullupsAt(x.settings.levelEdits![0].level, 173)).toBe(12)
  })
})
