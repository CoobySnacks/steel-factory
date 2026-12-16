import { describe, expect, it, test } from 'vitest'
import type { Adjustment, Session, WaistLog, WeighIn } from '../types'
import { DEFAULT_EQUIPMENT } from '../data/equipment'
import { exercise } from '../data/exercises'
import { FOOD } from '../data/food'
import { runsForWeek } from '../data/runs'
import { DAYS, SLOTS } from '../data/sessions'
import { QUOTES, quoteFor } from '../data/quotes'
import { addDays, blockOf, mondayOf, nextMonday, phaseOf, weekOf, weekStart } from './calendar'
import { foodFor, suggestion } from './food'
import { hasGear, isOptional, liftBefore, pickExercise, planDay, restAfter, newEntry, schemeFor, skippedLift, targetForSlot } from './plan'
import { fiveKs, runFor, runWeekFor, speeds } from './runs'
import { fallingLifts } from './stats'
import { ctx, did, run, session, START } from './testkit'

describe('Calendar', () => {
  test.each([[1, '2027-01-04'], [13, '2027-03-29'], [14, '2027-04-05'], [24, '2027-06-14'], [36, '2027-09-06'], [48, '2027-11-29']])('week %i starts on %s', (w, d) => {
    expect(weekStart(w, START)).toBe(d)
  })
  it('ends the year on January 2, 2028', () => expect(addDays(weekStart(52, START), 6)).toBe('2028-01-02'))
  it('finds the week from any date, across daylight saving changes', () => {
    expect(weekOf('2027-01-03', START)).toBe(0)
    expect(weekOf('2027-01-10', START)).toBe(1)
    expect(weekOf('2027-03-15', START)).toBe(11)
    expect(weekOf('2027-11-08', START)).toBe(45)
  })
  it('gives every week exactly one block and one phase', () => {
    for (let w = 1; w <= 52; w++) { expect(blockOf(w).from <= w && blockOf(w).to >= w).toBe(true); expect(phaseOf(w).from <= w && phaseOf(w).to >= w).toBe(true) }
  })
  it('defaults the start to the coming Monday', () => {
    expect(nextMonday('2026-12-16')).toBe('2026-12-21')
    expect(nextMonday('2026-12-21')).toBe('2026-12-21')
    expect(mondayOf('2027-01-10')).toBe('2027-01-04')
  })
})

describe('Sets and reps by season', () => {
  const squat = exercise('back-squat'), curl = exercise('ez-curl')
  it('follows the phase table on main lifts', () => {
    expect(schemeFor(SLOTS.L1, squat, 6)).toMatchObject({ sets: 3, lo: 8, hi: 10 })
    expect(schemeFor(SLOTS.L1, squat, 45)).toMatchObject({ sets: 4, lo: 3, hi: 5 })
  })
  it('drops 3-set accessories to 2 in the Spring cut, and back again in summer', () => {
    expect([13, 14, 22, 24].map(w => schemeFor(SLOTS.U6, curl, w).sets)).toEqual([2, 2, 2, 3])
  })
  it('leaves core work on run days alone', () => expect(schemeFor(SLOTS.T1, exercise('cable-crunch'), 16).sets).toBe(3))
  it('marks the rep-max check in weeks 12 and 46 only', () => {
    const marked = Array.from({ length: 52 }, (_, i) => i + 1).filter(w => schemeFor(SLOTS.U1, squat, w).amrap)
    expect(marked).toEqual([12, 46])
  })
})

describe('Choosing the exercise', () => {
  const without = (...ids: string[]) => ({ equipment: DEFAULT_EQUIPMENT.filter(e => !ids.includes(e)) })
  it('can do the whole program as written with the default gym', () => {
    for (const d of Object.values(DAYS)) for (const s of d.slots) expect(pickExercise(s, ctx())).toMatchObject({ exerciseId: s.options[0], missingGear: false })
  })
  it('uses the next option when equipment is missing', () => {
    expect(pickExercise(SLOTS.L1, ctx([], without('rack'))).exerciseId).toBe('smith-squat')
    expect(pickExercise(SLOTS.L1, ctx([], without('rack', 'smith'))).exerciseId).toBe('leg-press')
  })
  it('without a pull-up bar: pulldown on Monday, neutral grip on Friday, lying leg raises on Tuesday', () => {
    const c = ctx([], without('pullup'))
    expect(pickExercise(SLOTS.U2, c).exerciseId).toBe('lat-pulldown')
    expect(pickExercise(SLOTS.F5, c).exerciseId).toBe('lat-pulldown-neutral')
    expect(pickExercise(SLOTS.T2, c).exerciseId).toBe('lying-leg-raise')
  })
  it('says so when nothing in the gym fits', () => expect(pickExercise(SLOTS.H2, ctx([], without('dumbbells', 'kettlebells'))).missingGear).toBe(true))
  it('offers the swap first after pain, until the original is done pain-free', () => {
    const hurt = did('U1', 1, 160, [5], { pain: true })
    expect(pickExercise(SLOTS.U1, ctx([hurt]))).toMatchObject({ exerciseId: 'db-bench', avoided: 'bench-press' })
    expect(pickExercise(SLOTS.U1, ctx([hurt, did('U1', 2, 135, [8, 8, 8])])).exerciseId).toBe('bench-press')
  })
  it('always shows a weight for every loaded exercise, every week, with any one piece of equipment missing', () => {
    for (const gone of ['none', ...DEFAULT_EQUIPMENT]) for (let w = 1; w <= 52; w += 3) for (const k of ['A', 'tue', 'B', 'thu', 'C'] as const)
      for (const it of planDay(k, w, weekStart(w, START), ctx([], without(gone)))) {
        const ex = exercise(it.exerciseId)
        if (ex.load === 'none') expect(it.target.weight).toBeNull()
        else expect(it.target.weight).toBeGreaterThanOrEqual(ex.load === 'added' ? 0 : 5)
      }
  })
  it('gives every swap option a usable weight', () => {
    for (const s of Object.values(SLOTS)) for (const o of s.options) {
      const t = targetForSlot(s, o, 1, START, ctx()).target
      if (exercise(o).load === 'weight') expect(t.weight, o).toBeGreaterThanOrEqual(5)
    }
    expect(hasGear(exercise('bird-dog'), [])).toBe(true)
  })
})

describe('The week', () => {
  it('offers the earliest skipped lift first', () => {
    expect(skippedLift(1, '2027-01-06', ctx())).toBe('A')
    expect(skippedLift(1, '2027-01-07', ctx([session('A', 1)]))).toBe('B')
    expect(skippedLift(1, '2027-01-04', ctx())).toBeNull()
  })
  it('stops asking about a lift that was skipped on purpose', () => {
    const c = { ...ctx(), skipped: ['2027-01-04'] }
    expect(skippedLift(1, '2027-01-06', c)).toBeNull()
    expect(skippedLift(1, '2027-01-07', c)).toBe('B') // another missed lift is asked about once too
    expect(skippedLift(1, '2027-01-08', { ...c, skipped: ['2027-01-04', '2027-01-06'] })).toBeNull()
    expect(skippedLift(2, '2027-01-13', c)).toBe('A') // only that week
    expect(liftBefore('B', 1, c)).toBeNull()
    expect(liftBefore('C', 1, c)).toBe('B')
    expect(planDay('A', 2, '2027-01-11', c)).toEqual(planDay('A', 2, '2027-01-11', ctx())) // weights don't change
  })
  it('keeps lifts in order', () => {
    expect(liftBefore('C', 1, ctx([session('A', 1)]))).toBe('B')
    expect(liftBefore('C', 1, ctx([session('A', 1), session('B', 1)]))).toBeNull()
  })
  it('asks for only two lifts and one run in holiday weeks, and never calls the rest missed', () => {
    const c = ctx([session('A', 51), session('B', 51), session('tue', 51)])
    expect(isOptional('C', 51, c)).toBe(true)
    expect(isOptional('sat', 51, c)).toBe(true)
    expect(skippedLift(51, '2028-01-01', c)).toBeNull()
  })
  it('rests 2:30 on main lifts, 0:45 between a pair and 1:15 otherwise', () => {
    const items = planDay('A', 1, START, ctx()).map(i => newEntry(i.slot.id, i.exerciseId, i.scheme, i.target))
    const a4 = items.find(e => e.slotId === 'U3')!, a5 = items.find(e => e.slotId === 'U4')!
    expect(restAfter(items[0], items)).toBe(150)
    a4.sets[0].done = true
    expect(restAfter(a4, items)).toBe(45)
    a5.sets[0].done = true
    expect(restAfter(a5, items)).toBe(75)
  })
})

describe('Runs', () => {
  it('follows the run table', () => {
    expect(runsForWeek(1).tue.label).toBe('1.5 mi easy')
    expect(runsForWeek(9).tue.label).toBe('4 × 4 min hard')
    expect(runsForWeek(26).sat.label).toBe('5–6 mi')
    expect(runsForWeek(51).thu.optional).toBe(true)
  })
  it('puts timed 5Ks in weeks 25, 30 and 34 and a check in week 13', () => {
    expect(Array.from({ length: 52 }, (_, i) => i + 1).filter(w => runsForWeek(w).sat.type === '5k')).toEqual([13, 25, 30, 34])
  })
  it('repeats a winter week with fewer than two runs', () => {
    const log = [session('tue', 1, { run: run() }), session('sat', 1, { run: run() }), session('tue', 2, { run: run() })]
    expect(runWeekFor(2, START, log, '2027-01-12')).toBe(2)
    expect(runWeekFor(3, START, log, '2027-01-18')).toBe(2)
    expect(runFor('tue', 3, START, log, '2027-01-18')!.label).toBe('1.5 mi easy')
  })
  it('counts cross-training as a run done', () => {
    const log = [session('tue', 1, { run: run() }), session('thu', 1, { run: run({ miles: null, seconds: null, cross: { machine: 'bike', minutes: 25 } }) })]
    expect(runWeekFor(2, START, log, '2027-01-11')).toBe(2)
  })
  it('never repeats weeks after the Winter build', () => expect(runWeekFor(20, START, [], '2027-05-20')).toBe(20))
  it('takes easy pace from the median of the last four easy runs', () => {
    const mk = (w: number, mph: number) => session('thu', w, { run: run({ miles: 2, seconds: (2 / mph) * 3600 }) })
    expect(speeds([mk(1, 4), mk(2, 5), mk(3, 5.2), mk(4, 5.4), mk(5, 6)])).toMatchObject({ easy: [5.3, 5.3], fast: [7.3, 7.3], hard: [6.8, 6.8], measured: true })
  })
  it('starts at 5.0–5.5 mph before any run is logged', () => expect(speeds([]).easy).toEqual([5, 5.5]))
  it('moves hard pace up 0.1 after a finished session and down 0.2 after an unfinished one', () => {
    const plan = { type: 'interval' as const, miles: null, interval: '4x4', label: '' }
    const done = session('tue', 9, { run: run({ plan, rounds: 4, feel: 'okay' }) })
    const tough = session('tue', 10, { run: run({ plan, rounds: 4, feel: 'hard' }) })
    const missed = session('tue', 11, { run: run({ plan, rounds: 3, feel: 'hard' }) })
    expect(speeds([done]).hard[0]).toBe(6.6)
    expect(speeds([done, tough]).hard[0]).toBe(6.6)
    expect(speeds([done, tough, missed]).hard[0]).toBe(6.4)
  })
  it('never lets hard pace climb past fast pace', () => {
    const plan = { type: 'interval' as const, miles: null, interval: '4x4', label: '' }
    const many = Array.from({ length: 12 }, (_, i) => session('tue', 9 + i, { run: run({ plan, rounds: 4, feel: 'easy' }) }))
    expect(speeds(many).hard).toEqual(speeds(many).fast)
  })
  it('reads 5K times from 5K days only', () => {
    const k = session('sat', 13, { run: run({ plan: runsForWeek(13).sat, miles: 3.1, seconds: 1800 }) })
    expect(fiveKs([k, session('sat', 5, { run: run({ miles: 3.1, seconds: 1700 }) })]).map(x => Math.round(x.seconds))).toEqual([1800])
  })
})

describe('Food', () => {
  const profile = ctx().profile
  it('shows the block targets as written at the reference body weight', () => {
    expect(foodFor('2027-01-05', profile, []).day).toEqual({ kcal: 2450, protein: 180, carbs: 265, fat: 75 })
    expect(foodFor('2027-01-09', profile, []).day).toEqual({ kcal: 2650, protein: 180, carbs: 300, fat: 80 })
    expect(foodFor('2027-05-05', profile, []).day).toEqual({ kcal: 2100, protein: 190, carbs: 190, fat: 65 })
  })
  it('splits every block into meals that add up to the day', () => {
    for (const f of Object.values(FOOD)) {
      const sum = f.meals.reduce((a, m) => [a[0] + m[0], a[1] + m[1], a[2] + m[2]], [0, 0, 0])
      expect(sum).toEqual([f.weekday.protein, f.weekday.carbs, f.weekday.fat])
    }
  })
  it('scales the plan for a different body weight', () => {
    expect(foodFor('2027-01-05', { ...profile, bodyWeight: 211 }, []).day).toMatchObject({ kcal: 2990, protein: 220, carbs: 323 })
  })

  const from = (start: string, days: number, w: (i: number) => number): WeighIn[] => Array.from({ length: days }, (_, i) => ({ date: addDays(start, i), weight: w(i) }))
  const check = (today: string, weighins: WeighIn[], waist: WaistLog[] = [], adjustments: Adjustment[] = [], sessions: Session[] = []) => suggestion(today, { profile, weighins, waist, adjustments, sessions })
  it('says nothing in the first two weeks of a block', () => expect(check('2027-04-18', from('2027-04-05', 14, () => 180))).toBeNull())
  it('build: suggests less food when gaining too fast', () => expect(check('2027-02-14', from(START, 42, i => 173 + i * 0.15))?.kcal).toBe(-150))
  it('build: suggests less food when the waist is up half an inch', () => {
    expect(check('2027-02-14', [], [{ date: '2027-01-10', inches: 32 }, { date: '2027-02-14', inches: 32.5 }])?.kcal).toBe(-150)
  })
  it('build: suggests more food after three flat weeks', () => expect(check('2027-02-21', from(START, 49, () => 173))?.kcal).toBe(150))
  it('build: leaves good progress alone', () => expect(check('2027-02-21', from(START, 49, i => 173 + i * 0.055))).toBeNull())
  it('cut: suggests less food after two slow weeks, but never under 2,000', () => {
    expect(check('2027-04-25', from('2027-04-05', 21, () => 178))?.kcal).toBe(-100)
  })
  it('cut: suggests more food when losing faster than 1 lb a week', () => {
    expect(check('2027-04-25', from('2027-04-05', 21, i => 178 - i * 0.2))?.kcal).toBe(150)
  })
  it('summer: pulls back toward the block-start weight', () => {
    expect(check('2027-07-11', from('2027-06-14', 28, i => (i < 7 ? 172 : 174.5)))?.kcal).toBe(-150)
  })
  it('asks once a week, and waits two weeks after a change', () => {
    const w = from('2027-04-05', 28, () => 178)
    const a = (accepted: boolean, date: string): Adjustment => ({ id: '1', date, blockId: 'spring', programStart: START, kcal: -100, accepted })
    expect(check('2027-04-26', w, [], [a(false, '2027-04-25')])).toBeNull()
    expect(check('2027-05-02', w, [], [a(true, '2027-04-25')])).toBeNull()
  })
  it('takes confirmed changes out of carbs, never protein', () => {
    const a: Adjustment[] = [{ id: '1', date: '2027-02-07', blockId: 'winter', programStart: START, kcal: -150, accepted: true }]
    expect(foodFor('2027-02-08', profile, a).day).toEqual({ kcal: 2300, protein: 180, carbs: 227, fat: 75 })
    expect(foodFor('2027-04-05', profile, a).day.kcal).toBe(2100)
  })
})

describe('Spring cut warning', () => {
  it('flags main lifts whose estimated max fell more than 5% in three weeks', () => {
    const log = [did('L1', 15, 285, [5, 5, 5]), did('U1', 15, 200, [5, 5, 5]), did('L1', 18, 265, [5, 5, 5]), did('U1', 18, 185, [5, 5, 5])]
    expect(fallingLifts(log, START, 18)).toEqual(['back-squat', 'bench-press'])
  })
  it('does not compare a normal week with the rep-max check', () => {
    const log = [did('U1', 12, 200, [5, 5, 5, 9]), did('U1', 15, 200, [5, 5, 5])]
    expect(fallingLifts(log, START, 15)).toEqual([])
  })
  it('stays quiet outside the cut', () => {
    const log = [did('L1', 5, 285, [5, 5, 5]), did('L1', 8, 245, [5, 5, 5])]
    expect(fallingLifts(log, START, 8)).toEqual([])
  })
})

describe('Quote of the day', () => {
  it('has at least 366 lines and no repeats', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(366)
    expect(new Set(QUOTES.map(q => q.text.toLowerCase())).size).toBe(QUOTES.length)
  })
  it('shows a different line every day of the year', () => {
    const seen = new Set(Array.from({ length: 366 }, (_, i) => quoteFor(addDays('2028-01-01', i))))
    expect(seen.size).toBe(366)
  })
})
