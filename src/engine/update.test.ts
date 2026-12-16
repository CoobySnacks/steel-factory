import { describe, expect, it } from 'vitest'
import type { Profile, Session } from '../types'
import { ADDED_IN_2, DEFAULT_EQUIPMENT, EQUIPMENT } from '../data/equipment'
import { EXERCISES, exercise } from '../data/exercises'
import { DAYS, SLOTS } from '../data/sessions'
import { readSettings } from '../db/db'
import { addDays } from './calendar'
import { suggestion } from './food'
import { liftBefore, newEntry, nextOption, pickExercise, planDay, resolveSlot, summarize } from './plan'
import { speeds, weeklyMiles } from './runs'
import { poundsIn, stalledLifts, yearSummary } from './stats'
import { ctx, did, next, run, session, slotDate, START } from './testkit'
import { compare, featuredYear, hasRecap, minutesOf, recap } from './wrapped'

const without = (...ids: string[]) => ({ equipment: DEFAULT_EQUIPMENT.filter(e => !ids.includes(e)) })

describe('The gym', () => {
  it('lists nothing the gym does not have', () => {
    const names = [...Object.values(EXERCISES), ...EQUIPMENT].map(e => e.name.toLowerCase()).join(' | ')
    for (const gone of ['squat press', 'hack squat', 't-bar row', 'lying leg curl', 'back extension', 'landmine', 'reverse crunch']) expect(names).not.toContain(gone)
  })
  it('reminds about the safety arms on back squat, front squat and bench only', () => {
    expect(Object.values(EXERCISES).filter(e => e.safety).map(e => e.id).sort()).toEqual(['back-squat', 'bench-press', 'front-squat'])
  })
  it('swaps seated leg curls for a Romanian deadlift, a single-leg one or split squats', () => {
    const opts: string[] = []
    for (let o: string | null = nextOption(SLOTS.A4, 'seated-leg-curl', DEFAULT_EQUIPMENT); o && o !== 'seated-leg-curl'; o = nextOption(SLOTS.A4, o, DEFAULT_EQUIPMENT)) opts.push(o)
    expect(opts).toEqual(['db-rdl', 'rdl', 'single-leg-rdl', 'split-squat'])
    expect(pickExercise(SLOTS.A4, ctx([], without('legcombo')))).toMatchObject({ exerciseId: 'db-rdl', missingGear: false })
    expect(pickExercise(SLOTS.C7, ctx([], without('legcombo')))).toMatchObject({ exerciseId: 'single-leg-rdl', missingGear: false })
  })
  it('goes from ropes to the SkiErg when there are none, and straight to the bike after pain', () => {
    expect(pickExercise(SLOTS.H1, ctx([], without('ropes'))).exerciseId).toBe('ski-sprint')
    expect(pickExercise(SLOTS.H1, ctx([did('H1', 1, null, [4], { pain: true })])).exerciseId).toBe('bike-sprint')
  })
  it('adds new equipment to settings saved by the first version, and never again after that', () => {
    expect(readSettings({ equipment: ['rack'] }).equipment).toEqual(['rack', ...ADDED_IN_2])
    expect(readSettings({ equipment: ['rack'], gearVersion: 2 }).equipment).toEqual(['rack'])
  })
})

describe('Light lifts, where one step is a big jump', () => {
  it('asks for more reps before a 15 to 20 lb lateral raise', () => {
    const t = next('B5', 4, [did('B5', 3, 15, [20, 20, 20])])
    expect(t).toMatchObject({ weight: 15, move: 'same' })
    expect(t.why).toContain('20 lb is a big jump')
  })
  it('goes up once those reps are there, and accepts fewer right after', () => {
    const up = next('B5', 4, [did('B5', 3, 15, [30, 30, 30])])
    expect(up).toMatchObject({ weight: 20, move: 'up' })
    expect(next('B5', 5, [did('B5', 3, 15, [30, 30, 30]), did('B5', 4, 20, [10, 9, 9])])).toMatchObject({ weight: 20, move: 'same' })
  })
  it('leaves heavier accessories on the normal rule', () => {
    expect(next('A8', 4, [did('A8', 3, 60, [12, 12, 12])])).toMatchObject({ weight: 65, move: 'up' })
  })
})

describe('Carries, Pallof press and dead bugs', () => {
  const clean = (w: number, weight = 70) => did('H2', w, weight, [40, 40, 40, 40])
  it('go up after three clean sessions in a row', () => {
    expect(next('H2', 3, [clean(1), clean(2)])).toMatchObject({ weight: 70, move: 'same' })
    expect(next('H2', 4, [clean(1), clean(2), clean(3)])).toMatchObject({ weight: 75, move: 'up' })
  })
  it('start the count again after a short session', () => {
    expect(next('H2', 5, [clean(1), clean(2), did('H2', 3, 70, [40, 40, 30, 30]), clean(4)]).weight).toBe(70)
  })
  it('come down after two short sessions', () => {
    expect(next('H2', 3, [did('H2', 1, 70, [30, 30, 30, 30]), did('H2', 2, 70, [30, 30, 30, 30])])).toMatchObject({ weight: 65, move: 'down' })
  })
  it('stop at the heaviest medicine ball', () => {
    expect(next('H4', 4, [1, 2, 3].map(w => did('H4', w, 20, [10, 10, 10]))).weight).toBe(20)
  })
})

describe('When a weight stack runs out', () => {
  const log = [did('B4', 3, 300, [12, 12, 12])]
  const at = (sessions: Session[], max: number, week = 4) => resolveSlot(SLOTS.B4, 'leg-press', week, slotDate('B4', week), ctx(sessions, { stackMax: { legpress: max } }))
  it('keeps both legs while the weight still fits', () => expect(at(log, 310)).toMatchObject({ exerciseId: 'leg-press', target: { weight: 310 } }))
  it('switches to one leg at half the weight once it does not', () => {
    expect(at(log, 300)).toMatchObject({ exerciseId: 'leg-press-single', target: { weight: 155, move: 'stack' }, stack: { from: 'leg-press', max: 300 } })
  })
  it('stays on one leg, going up from its own log, until the limit is raised', () => {
    const r = at(log, 300)
    const one: Session = session('B', 4, { entries: [{ ...newEntry('B4', r.exerciseId, r.scheme, r.target, r.stack), sets: [12, 12, 12].map(reps => ({ weight: 155, reps, done: true })) }] })
    expect(at([...log, one], 300, 5)).toMatchObject({ exerciseId: 'leg-press-single', target: { weight: 160, move: 'up' } })
    expect(at([...log, one], 400, 5)).toMatchObject({ exerciseId: 'leg-press', target: { weight: 275, move: 'away' } }) // two weeks off the two-leg version
  })
  it('does nothing when no limit is set', () => {
    for (const i of planDay('B', 4, slotDate('B4', 4), ctx(log))) expect(i.stack).toBeUndefined()
  })
})

describe('Fastest mile', () => {
  it('caps fast and hard running', () => {
    const quick = session('tue', 1, { run: run({ miles: 2, seconds: 2 * 3600 / 7 }) })
    expect(speeds([quick]).fast[0]).toBe(9)
    expect(speeds([quick], 465)).toMatchObject({ fast: [7.7, 7.7], hard: [7.3, 7.3] })
  })
  it('goes up when a faster mile is logged', () => {
    const quick = session('tue', 1, { run: run({ miles: 2, seconds: 2 * 3600 / 7 }) })
    const race = session('sat', 2, { run: run({ plan: { type: '5k', miles: 3.1, label: '' }, miles: 3.1, seconds: 3.1 * 3600 / 8 }) })
    expect(speeds([quick, race], 465).fast[0]).toBe(8)
  })
})

describe('Cross-training', () => {
  const bike = session('tue', 1, { run: run({ miles: 8, seconds: 1500, cross: { machine: 'bike', minutes: 25 } }) })
  it('never changes running pace or miles', () => {
    expect(speeds([bike])).toMatchObject({ easy: [5, 5.5], measured: false })
    expect(weeklyMiles([bike], START)).toEqual([])
    expect(yearSummary([bike], START)).toMatchObject({ runs: 0, miles: 0 })
  })
})

describe('Flat body weight in the fall', () => {
  const day = '2027-10-10' // Sunday of week 40
  const weighins = Array.from({ length: 42 }, (_, i) => ({ date: addDays(day, -i), weight: 172 }))
  const lifts = (gain: number) => ([['A1', 235], ['B1', 170], ['C1', 165]] as [string, number][]).flatMap(([slot, w]) =>
    [35, 36, 37, 39, 40].map(week => did(slot, week, w + (week >= 39 ? gain : 0), [6, 6, 6])))
  const check = (sessions: Session[]) => suggestion(day, { profile: ctx().profile, weighins, waist: [], adjustments: [], sessions })
  it('is fine while the lifts climb', () => {
    expect(stalledLifts(lifts(10), START, 40)).toEqual({ compared: 3, stalled: 0 })
    expect(check(lifts(10))).toBeNull()
  })
  it('asks for more food once the lifts stall too', () => expect(check(lifts(0))?.kcal).toBe(150))
})

describe('Practice before the year starts', () => {
  const practice = did('B1', 0, 150, [6, 6, 6])
  it('teaches the app real weights, without counting as week one', () => {
    expect(next('B1', 1, [practice])).toMatchObject({ weight: 150 })
    expect(yearSummary([practice], START).lifts).toBe(0)
  })
  it('never makes day one look like time away', () => {
    expect(next('B1', 1, [did('B1', -3, 150, [6, 6, 6])])).toMatchObject({ weight: 150, move: 'same' })
  })
  it('can start with any workout', () => {
    expect(liftBefore('B', 0, ctx())).toBeNull()
    expect(liftBefore('B', 1, ctx())).toBe('A')
  })
  it('sums up without an error', () => expect(summarize(practice, ctx([practice]))[0].name).toBe('Barbell bench press'))
})

describe('The December recap', () => {
  const at = (date: string, min: number) => { const t = new Date(`${date}T06:00:00`).getTime(); return { startedAt: t, finishedAt: t + min * 60_000 } }
  const days = Array.from({ length: 12 }, (_, i) => i + 1)
  const log = days.map(w => ({ ...did('B1', w, 160 + w, [5, 5, 5]), ...at(slotDate('B1', w), 60) }))
  const data = (sessions: Session[]) => ({ sessions, weighins: [], waist: [], bodyFat: [] })
  it('opens on December 15 and is featured through January', () => {
    expect(hasRecap(2027, '2027-12-14', log)).toBe(false)
    expect(featuredYear('2027-12-15', log)).toBe(2027)
    expect(featuredYear('2028-01-31', log)).toBe(2027)
    expect(featuredYear('2028-02-01', log)).toBeNull()
    expect(hasRecap(2027, '2028-06-01', log)).toBe(true)
    expect(featuredYear('2027-12-15', log.slice(0, 9))).toBeNull()
  })
  it('adds up weight, time and peaks', () => {
    const r = recap(2027, data(log))
    expect(r).toMatchObject({ workouts: 12, sets: 36, reps: 180, minutes: 720, streak: 12, pounds: days.reduce((a, w) => a + (160 + w) * 15, 0) })
    expect(r.heaviest).toMatchObject({ id: 'bench-press', weight: 172, reps: 5 })
    expect(r.lifts[0]).toMatchObject({ id: 'bench-press', best: { date: slotDate('B1', 12) } })
  })
  it('counts both dumbbells, both sides and body weight on pull-ups', () => {
    expect(poundsIn(did('C2', 1, 50, [10]))).toBe(1000)
    expect(poundsIn(did('C5', 1, 50, [10]))).toBe(1000)
    expect(poundsIn(did('A3', 1, 10, [5], { bodyWeight: 170 }))).toBe(900)
  })
  it('uses the planned length when a workout was filled in late or left open', () => {
    const base = did('B1', 1, 160, [5, 5, 5])
    expect(minutesOf({ ...base, ...at(slotDate('B1', 1), 62) })).toBe(62)
    expect(minutesOf({ ...base, ...at(slotDate('B1', 1), 600) })).toBe(DAYS.B.minutes)
    expect(minutesOf({ ...base, ...at('2027-03-01', 62) })).toBe(DAYS.B.minutes)
  })
  it('shows body weight and body fat peaks from averages, not one odd morning', () => {
    const weighins = Array.from({ length: 30 }, (_, i) => ({ date: addDays('2027-03-01', i), weight: i === 15 ? 190 : 175 }))
    const r = recap(2027, { ...data(log), weighins, bodyFat: [{ date: '2027-03-07', percent: 18 }, { date: '2027-06-06', percent: 13.5 }, { date: '2027-09-05', percent: 14 }] })
    expect(r.weight!.high.value).toBeLessThan(181)
    expect(r.fat).toMatchObject({ first: { value: 18 }, last: { value: 14 }, low: { value: 13.5, date: '2027-06-06' } })
  })
  it('compares the total with something big', () => {
    expect(compare(500)).toBeNull()
    expect(compare(2_000_000)).toBe('4.4 Statues of Liberty')
  })
  it('works for a year of running only', () => {
    const runs = days.map(w => session('sat', w, { run: run(), ...at(slotDate('A1', w), 30) }))
    expect(recap(2027, data(runs))).toMatchObject({ pounds: 0, heaviest: null, miles: 24, workouts: 12 })
  })
  it('keeps a profile type that older backups still match', () => {
    const old: Profile = { name: 'A', bodyWeight: 170, maxes: { squat: 1, bench: 1, press: 1 }, startDate: START }
    expect(old.mileSec).toBeUndefined()
    expect(exercise('hip-thrust').name).toBe('Barbell hip thrust') // history logged before the Smith version became the default
  })
})
