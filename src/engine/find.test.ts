import { describe, expect, it } from 'vitest'
import type { Profile, Scheme, Session, SetLog, Settings } from '../types'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { addDays } from './calendar'
import { adjust, firstTouch, foundWeight, heavier, ramp, rampSets } from './find'
import { levelOf, newEntry, pickExercise, planDay, resolveSlot, unknownWeight, type Ctx } from './plan'
import { runFor, runScale, runWeekFor, speeds } from './runs'
import { ctx as base, did, run, session, settings, slotDate, START } from './testkit'
import { baseline, placeholderMaxes, readyToStart, weekOffer } from './weeks'

const bench = exercise('bench-press')
const at8: Scheme = { main: true, sets: 3, lo: 8, hi: 8, rir: [2, 3], unit: 'reps', deload: false, amrap: false, fastWindow: false, cut: false, find: 'ramp' }
const set = (weight: number, reps: number, rir?: number): SetLog => ({ weight, reps, done: true, ...(rir == null ? {} : { rir }) })
const novice = (sessions: Session[] = [], o: Partial<Settings> = {}, p: Partial<Profile> = {}): Ctx => ({
  profile: { name: 'New', bodyWeight: 150, maxes: placeholderMaxes(150), startDate: START, discovery: { unknown: ['squat', 'bench', 'press'] }, newRunner: true, ...p }, settings: settings(o), sessions, bodyWeight: 150,
})
const plan = (slot: string, week: number, c: Ctx) => resolveSlot(SLOTS[slot], pickExercise(SLOTS[slot], c).exerciseId, week, slotDate(slot, week), c)
/** A discovery session: [weight, reps, reps left] for each set. */
const find = (slot: string, week: number, sets: [number, number, number?][], how: 'ramp' | 'confirm' = 'ramp', ex?: string) => {
  const s = did(slot, week, sets.map(x => x[0]), sets.map(x => x[1]), { rir: sets.map(x => x[2] ?? null), ex })
  s.entries[0].scheme = { ...s.entries[0].scheme, ...(s.entries[0].scheme.main ? { lo: 8, hi: 8, sets: 3 } : {}), rir: [2, 3], find: how }
  delete s.entries[0].level
  return s
}

describe('Worked examples from Update 3', () => {
  it('1. ramps up from the bar', () => {
    expect(plan('U1', 1, novice())).toMatchObject({ target: { weight: 45, move: 'find' }, scheme: { find: 'ramp', lo: 8, hi: 8 } })
    expect(ramp([set(45, 8, 4)], at8, bench)).toMatchObject({ weight: 55, text: 'Too light. Go to 55 lb.' })
    expect(ramp([set(45, 8, 4), set(55, 8, 4)], at8, bench).weight).toBe(65)
    const three = [set(45, 8, 4), set(55, 8, 4), set(65, 8, 3)]
    expect(ramp(three, at8, bench)).toMatchObject({ status: 'found', weight: 65, text: 'Found it. Do your remaining sets here.' })
    expect(rampSets(three, at8, bench).slice(3)).toEqual([{ weight: 65, reps: null, done: false }, { weight: 65, reps: null, done: false }])
  })
  it('2. takes a bigger jump', () => expect(heavier(185, 5)).toBe(220))
  it('3. still moves small weights', () => expect([heavier(10, 5), heavier(20, 5)]).toEqual([15, 25]))
  it('4. backs off when it is too heavy', () => expect(ramp([set(95, 5)], at8, bench)).toMatchObject({ weight: 85, text: 'Too heavy. Drop to 85 lb.' }))
  it('5. backs off a little', () => expect(ramp([set(100, 8, 1)], at8, bench)).toMatchObject({ weight: 95, text: 'A little heavy. Drop to 95 lb.' }))
  it('6. sets the level at graduation', () => {
    const c = novice([find('U1', 1, [[45, 8, 4], [55, 8, 4], [65, 8, 3], [65, 8], [65, 8]]), find('U1', 2, [[65, 8], [65, 8], [65, 8, 3]], 'confirm')])
    expect(levelOf('bench-press', c).level).toBeCloseTo(88.8, 1)
    const p = plan('U1', 3, c)
    expect(p.target.weight).toBe(65)
    expect(p.scheme).toMatchObject({ lo: 6, hi: 8 })
    expect(p.scheme.find).toBeUndefined()
  })
  it.each([[120, [45, 45, 60, 40]], [200, [70, 60, 100, 70]]])('7. suggests a first weight at %i lb', (bw, want) => {
    expect(['back-squat', 'bench-press', 'leg-press', 'lat-pulldown'].map(id => firstTouch(exercise(id), bw))).toEqual(want)
  })
  it.each([[1.2, 0.71, 1.75], [2.1, 1.24, 3]])('8. scales the runs after %f miles in 20 minutes', (miles, scale, sat) => {
    const r = run({ plan: { type: 'easy', miles: null, minutes: 20, label: '20 min easy' }, miles, seconds: 1200 })
    const log = (['tue', 'thu', 'sat'] as const).flatMap(k => [1, 2].map(w => session(k, w, { run: r })))
    expect(runScale(log)).toBeCloseTo(scale, 2)
    expect(runFor('sat', 3, START, log, addDays(START, 19), true)).toMatchObject({ miles: sat, label: `${sat} mi` })
  })
  it('9. leaves an existing user alone', () => {
    const c = base([did('U1', 1, 160, [8, 8, 8])])
    expect(plan('U1', 2, c).scheme.find).toBeUndefined()
    expect(planDay('A', 2, slotDate('L1', 2), c).some(i => i.scheme.find)).toBe(false)
    expect(readyToStart(c, addDays(START, 30))).toBe(false)
    expect(runFor('tue', 1, START, [], START)!.label).toBe('1.5 mi easy')
  })
})

describe('Finding a weight', () => {
  it('waits for an answer, but a short set answers itself', () => {
    expect(ramp([set(45, 8)], at8, bench).status).toBe('rate')
    expect(ramp([set(45, 6)], at8, bench)).toMatchObject({ status: 'find', weight: 40 })
  })
  it('stops after five sets and carries on next time', () => {
    const s: [number, number, number][] = [[45, 8, 4], [55, 8, 4], [65, 8, 4], [80, 8, 4], [95, 8, 4]]
    expect(ramp(s.map(x => set(...x)), at8, bench).status).toBe('stop')
    expect(plan('U1', 2, novice([find('U1', 1, s)]))).toMatchObject({ target: { weight: 95 }, scheme: { find: 'ramp' } })
  })
  it('settles when the answer sits between two weights', () => {
    expect(ramp([set(20, 12, 4), set(25, 12, 1)], { ...at8, lo: 10, hi: 12 }, exercise('db-curl'))).toMatchObject({ status: 'found', weight: 20 })
  })
  it('settles at the lightest there is', () => {
    expect(ramp([set(5, 15, 1)], { ...at8, lo: 15, hi: 20 }, exercise('cable-lateral'))).toMatchObject({ status: 'found', weight: 5 })
    expect(ramp([set(0, 4, 0)], at8, exercise('pull-up'))).toMatchObject({ status: 'found', weight: 0 })
  })
  it('lets someone use their own weight', () => expect(ramp([set(45, 8, 4), set(95, 8, 2)], at8, bench)).toMatchObject({ status: 'found', weight: 95 }))
  it('starts with one set and adds the rest as it goes', () => {
    const p = plan('U1', 1, novice())
    expect(newEntry('U1', 'bench-press', p.scheme, p.target).sets).toHaveLength(1)
  })
  it('gives every weighted exercise in the program a first touch', () => {
    for (const s of Object.values(SLOTS)) for (const o of s.options) {
      const ex = exercise(o), w = firstTouch(ex, 150)
      if (ex.load === 'none') expect(w).toBeNull()
      else expect(w, o).toBeGreaterThanOrEqual(0)
      if (ex.load === 'weight' && !ex.noPlates) expect(w, o).toBeGreaterThanOrEqual(4)
    }
  })
})

describe('Confirming and starting the program', () => {
  const week1 = find('U3', 1, [[15, 10, 4], [20, 10, 3], [20, 10], [20, 10]])
  it('opens week 2 at the week-1 weight for every set', () => {
    const p = plan('U3', 2, novice([week1]))
    expect(p).toMatchObject({ target: { weight: 20, why: 'Your week-1 weight. Do every set here.' }, scheme: { find: 'confirm', sets: 3 } })
    expect(newEntry('U3', p.exerciseId, p.scheme, p.target).sets).toHaveLength(3)
  })
  it('moves the weight on the last set’s rating', () => {
    const two = (reps: number, left?: number) => foundWeight([week1, find('U3', 2, [[20, 10], [20, 10], [20, reps, left]], 'confirm')].map(s => ({ date: s.id, scheme: s.entries[0].scheme, sets: s.entries[0].sets, bodyWeight: 150 })), exercise('incline-db-press')).weight
    expect([two(10, 4), two(10, 3), two(10, 1), two(8), two(10)]).toEqual([25, 20, 15, 15, 20])
    expect(adjust([set(20, 10, 4)], 0, { ...at8, lo: 10 }, exercise('incline-db-press'))).toEqual({ weight: 25, verdict: 'light' })
  })
  it('hands accessories over at the confirmed weight, then follows the normal rules', () => {
    const log = [week1, find('U3', 2, [[20, 10], [20, 10], [20, 10, 3]], 'confirm')]
    expect(plan('U3', 3, novice(log)).target).toMatchObject({ weight: 20 })
    expect(plan('U3', 4, novice([...log, did('U3', 3, 20, [14, 14, 14])])).target.weight).toBe(25)
  })
  it('keeps looking for anything not found, also after week 2', () => {
    expect(plan('U6', 3, novice([week1])).scheme.find).toBe('ramp')
    expect(plan('U3', 3, novice([week1])).scheme.find).toBeUndefined()
    const swap = resolveSlot(SLOTS.U1, 'smith-press', 30, slotDate('U1', 30), novice([week1]))
    expect(swap).toMatchObject({ target: { weight: 0 }, scheme: { find: 'ramp' } })
  })
  it('has no plus sets or rep-max sets in weeks 1 to 3', () => {
    const c = novice([find('U1', 1, [[45, 8, 4], [55, 8, 4], [65, 8, 3]]), find('U1', 2, [[65, 8], [65, 8], [65, 8, 4]], 'confirm')])
    for (const w of [1, 2, 3]) expect(plan('U1', w, c).scheme).toMatchObject({ amrap: false })
    for (const w of [1, 2, 3]) expect(plan('U1', w, c).scheme.plus).toBeUndefined()
  })
  it('is ready when week 2 ends, or when every lifting day is done twice', () => {
    const twice = (['A', 'B', 'C'] as const).flatMap(k => [1, 2].map(w => session(k, w)))
    expect(readyToStart(novice(), addDays(START, 13))).toBe(false)
    const found = [week1]
    expect(readyToStart(novice(found), addDays(START, 13))).toBe(false)
    expect(readyToStart(novice(found), addDays(START, 14))).toBe(true)
    expect(readyToStart(novice(), addDays(START, 14))).toBe(false) // nothing found yet, so nothing to show
    expect(readyToStart(novice(twice), addDays(START, 12))).toBe(true)
    expect(readyToStart(novice(twice.slice(1)), addDays(START, 12))).toBe(false)
    expect(readyToStart(novice(twice, {}, { discovery: { unknown: ['bench'], done: START } }), addDays(START, 14))).toBe(false)
  })
  it('lists what was found, and takes corrections', () => {
    const log = [week1, find('U1', 1, [[65, 8, 3]])]
    const rows = baseline(novice(log))
    expect(rows.find(r => r.id === 'incline-db-press')).toMatchObject({ weight: 20, main: false, level: null })
    expect(rows.find(r => r.id === 'bench-press')!.level).toBeCloseTo(88.8, 1)
    expect(rows.find(r => r.id === 'back-squat')).toMatchObject({ weight: null, level: null })
    const edited = { weightEdits: [{ id: 'incline-db-press', weight: 35, date: slotDate('F2', 2), at: 9 }], levelEdits: [{ lift: 'back-squat', level: 130, date: slotDate('F2', 2), at: 9 }] }
    expect(plan('U3', 3, novice(log, edited)).target.weight).toBe(35)
    expect(plan('L1', 3, novice(log, edited)).target.weight).toBe(100)
    expect(unknownWeight('back-squat', novice(log, edited))).toBe(false)
  })
  it('gives someone without pull-ups the lat pulldown, and Friday another grip', () => {
    const c = novice([], { pullups: false })
    expect(pickExercise(SLOTS.U2, c).exerciseId).toBe('lat-pulldown')
    expect(pickExercise(SLOTS.F5, c).exerciseId).not.toBe('lat-pulldown')
  })
  it('lets practice before week 1 count as finding', () => {
    expect(plan('U1', 1, novice([find('U1', 0, [[65, 8, 3]])])).scheme.find).toBe('confirm')
  })
})

describe('Runs for someone new', () => {
  it('are 20 easy minutes for two weeks', () => {
    expect(runFor('sat', 2, START, [], START, true)).toMatchObject({ label: '20 min easy', miles: null, minutes: 20 })
  })
  it('keep interval times and the 5K distance', () => {
    const slow = [session('tue', 1, { run: run({ plan: { type: 'easy', miles: null, minutes: 20, label: '' }, miles: 1, seconds: 1200 }) })]
    const today = addDays(START, 7 * 30)
    expect(runFor('tue', 30, START, slow, today, true)!.interval).toBe('5x3')
    expect(runFor('sat', 30, START, slow, today, true)!.miles).toBe(3.1)
    expect(runFor('sat', 26, START, slow, today, true)).toMatchObject({ miles: 3, milesMax: 3.5, label: '3–3.5 mi' })
    expect(speeds(slow).easy[0]).toBe(3)
  })
  it('start low when no run was logged', () => expect(runFor('sat', 14, START, [], addDays(START, 100), true)!.miles).toBe(3.75))
  it('count as done with only a time', () => {
    const done = ['tue', 'thu'].map(k => session(k as 'tue', 1, { run: run({ plan: { type: 'easy', miles: null, minutes: 20, label: '' }, miles: null, seconds: 1200 }) }))
    expect(runWeekFor(2, START, done, addDays(START, 8))).toBe(2)
  })
})

describe('Offers about the week', () => {
  const miss = (slot: string, week: number, w: number, lo: number) => did(slot, week, w, [lo - 2, lo - 2, lo - 2], { rir: 0 })
  const day = (week: number, d: number) => addDays(START, (week - 1) * 7 + d)
  const rough = [miss('L1', 6, 220, 8), miss('U1', 6, 150, 8)]
  it('offers an early deload on Sunday after two lifts fell short', () => {
    expect(weekOffer(base(rough), day(6, 5))).toBeNull()
    expect(weekOffer(base(rough), day(6, 6))).toMatchObject({ kind: 'early', week: 7 })
    expect(weekOffer(base(rough), day(7, 0))).toMatchObject({ kind: 'early', week: 7, reason: expect.stringContaining('last week') })
    expect(weekOffer(base([...rough, did('L1', 7, 200, [8])]), day(7, 1))).toBeNull()
    expect(weekOffer(base(rough, { weeks: { [day(7, 0)]: 'normal' } }), day(7, 0))).toBeNull()
  })
  it('offers it after pain in two workouts, and not after one miss', () => {
    expect(weekOffer(base([did('U3', 6, 50, [10], { pain: true }), did('L6', 6, 10, [10], { pain: true })]), day(6, 6))?.reason).toContain('pain')
    expect(weekOffer(base(rough.slice(1)), day(6, 6))).toBeNull()
  })
  it('does not offer a deload right before a scheduled one', () => {
    expect(weekOffer(base([miss('L1', 12, 250, 4), miss('U1', 12, 180, 4)]), day(12, 6))).toBeNull()
  })
  it('offers a maintenance week when four lifts are climbing and nothing hurt', () => {
    const up = [did('L1', 12, 300, [6], { rir: 3 }), did('U1', 12, 220, [6], { rir: 3 }), did('F2', 12, 220, [6], { rir: 3 }), did('F1', 11, 115, [6], { rir: 3 })]
    expect(weekOffer(base(up), day(13, 0))).toMatchObject({ kind: 'scheduled', week: 13 })
    expect(weekOffer(base(up.slice(1)), day(13, 0))).toBeNull()
    expect(weekOffer(base([...up, did('U3', 12, 50, [3], { pain: true })]), day(13, 0))).toBeNull()
  })
})
