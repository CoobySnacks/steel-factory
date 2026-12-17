import { HOWTO } from '../data/howto'
import { EXERCISES } from '../data/exercises'
import { describe, expect, it } from 'vitest'
import type { DayKind, Session, Settings } from '../types'
import { SLOTS } from '../data/sessions'
import { MOVED, nowSlot, OLD_DAYS } from '../data/oldLayout'
import { HOLIDAY_WEEKS } from '../data/program'
import { exercise } from '../data/exercises'
import { dateOf, dayPlan, extrasFor, isOptional, layoutStart, levelOf, painful, pickExercise, planDay, planOf, recordsFor, summarize } from './plan'
import { askAboutBike, legsBeforeRun, runDone, runOn, thursdayMode } from './runs'
import { ctx, did, run, session, slotDate, START } from './testkit'

const day = (kind: DayKind, week: number, sessions: Session[] = [], s: Partial<Settings> = {}) => planDay(kind, week, dateOf(week, kind, START), ctx(sessions, s))
/** [exercise, sets, bottom, top, weight] for a whole workout. */
const rows = (kind: DayKind, week: number) => day(kind, week).map(i => [i.exerciseId, i.scheme.sets, i.scheme.lo, i.scheme.hi, i.target.weight])
const sets = (kind: DayKind, week: number) => Object.fromEntries(day(kind, week).map(i => [i.slot.id, i.scheme.sets]))

const LEGS = ['back-squat', 'rdl', 'leg-press', 'seated-leg-curl', 'smith-calf-raise', 'front-squat', 'smith-hip-thrust', 'leg-extension', 'single-leg-curl']
const MUSCLES: Record<string, string[]> = {
  chest: ['bench-press', 'incline-db-press', 'db-bench'],
  back: ['pull-up', 'db-row', 'low-row', 'lat-pulldown', 'reverse-fly'],
  shoulders: ['overhead-press', 'cable-lateral', 'db-lateral'],
  biceps: ['ez-curl', 'incline-curl', 'hammer-curl'],
  triceps: ['rope-pushdown', 'cable-oh-triceps', 'bar-pushdown'],
  quads: ['back-squat', 'leg-press', 'front-squat', 'leg-extension'],
  hams: ['rdl', 'seated-leg-curl', 'smith-hip-thrust', 'single-leg-curl'],
  calves: ['smith-calf-raise'],
}

describe('Worked examples from Update 4', () => {
  it('1. week 1, Monday', () => {
    expect(rows('A', 1)).toEqual([
      ['bench-press', 3, 6, 8, 160], ['pull-up', 3, 6, 8, 0], ['incline-db-press', 3, 10, 12, 50], ['db-row', 3, 10, 12, 65],
      ['cable-lateral', 3, 12, 15, 10], ['ez-curl', 3, 10, 12, 60], ['rope-pushdown', 3, 10, 12, 50],
    ])
    expect(day('A', 1).some(i => LEGS.includes(i.exerciseId))).toBe(false)
  })
  it('2. week 1, Wednesday', () => {
    expect(rows('B', 1)).toEqual([
      ['back-squat', 3, 6, 8, 225], ['rdl', 3, 8, 10, 135], ['leg-press', 3, 10, 12, 265], ['seated-leg-curl', 3, 10, 12, 90], ['smith-calf-raise', 4, 12, 15, 90],
      ['db-lateral', 3, 15, 20, 15], ['reverse-fly', 3, 15, 20, 60], ['cable-oh-triceps', 3, 10, 12, 40], ['incline-curl', 3, 10, 12, 25], ['bird-dog', 2, 10, 10, null],
    ])
  })
  it('3. week 1, Friday', () => {
    expect(rows('C', 1)).toEqual([
      ['overhead-press', 3, 6, 8, 80], ['front-squat', 3, 6, 8, 155], ['low-row', 3, 6, 8, 120], ['db-bench', 3, 8, 12, 60], ['lat-pulldown', 3, 10, 12, 120],
      ['smith-hip-thrust', 3, 8, 12, 185], ['leg-extension', 2, 12, 15, 100], ['single-leg-curl', 2, 12, 15, 40], ['hammer-curl', 2, 10, 12, 30], ['bar-pushdown', 2, 10, 12, 60],
    ])
  })
  it('4. week 6, Monday: a fourth set', () => {
    expect(sets('A', 6)).toEqual({ U1: 3, U2: 3, U3: 4, U4: 4, U5: 4, U6: 4, U7: 4 })
    expect(day('A', 6)[0].scheme).toMatchObject({ lo: 8, hi: 10 })
    expect(sets('A', 38).U3).toBe(4)
    expect(sets('A', 9).U3).toBe(3)
  })
  it('5. week 6, Wednesday: no extra sets', () => expect(sets('B', 6)).toEqual(sets('B', 1)))
  it('6. week 15, Wednesday: one set fewer', () => {
    expect(sets('B', 15)).toEqual({ L1: 3, L2: 2, L3: 2, L4: 2, L5: 3, L6: 2, L7: 2, L8: 2, L9: 2, L10: 2 })
    expect(day('B', 15)[0].scheme).toMatchObject({ lo: 4, hi: 6 })
  })
  it('7. week 13, Friday: deload', () => {
    const c = day('C', 13)
    for (const i of c.slice(0, 3)) { expect(i.scheme).toMatchObject({ sets: 2, lo: 5, hi: 5 }); expect(i.target.why).toContain('80%') }
    for (const i of c.slice(3)) expect(i.scheme.sets).toBe(2)
  })
  it('8. week 51: two sessions', () => {
    expect(dayPlan('A', 51, ctx()).name).toBe('Holiday 1')
    expect(rows('A', 51).map(r => r.slice(0, 4))).toEqual([['bench-press', 3, 5, 5], ['back-squat', 3, 5, 5], ['pull-up', 3, 5, 5]])
    expect(rows('B', 51).map(r => r.slice(0, 4))).toEqual([['overhead-press', 3, 5, 5], ['front-squat', 3, 5, 5], ['low-row', 3, 5, 5]])
    expect(day('A', 51)[0].scheme.rir).toEqual([2, 2])
    expect(isOptional('C', 51, ctx())).toBe(true)
    expect([isOptional('A', 51, ctx()), isOptional('B', 51, ctx())]).toEqual([false, false])
  })
  it('9. history carries over', () => {
    const old = did('A1', 1, 275, [6, 6, 6], { rir: 2 }) // a Monday, three full-body days
    const c = ctx([old])
    expect(recordsFor('back-squat', c.sessions)).toHaveLength(1)
    const wed = day('B', 2, [old])[0]
    expect(wed).toMatchObject({ slot: { id: 'L1' }, exerciseId: 'back-squat' })
    expect(wed.level!.level).toBeCloseTo(levelOf('back-squat', c).level)
    expect(wed.level!.level).toBeGreaterThan(330)
    expect(wed.target.last).toMatchObject({ date: old.id, weight: 275 })
  })
  it('10. weekly sets', () => {
    const week = (['A', 'B', 'C'] as const).flatMap(k => day(k, 1))
    const total = Object.fromEntries(Object.entries(MUSCLES).map(([m, ids]) => [m, week.filter(i => ids.includes(i.exerciseId)).reduce((a, i) => a + i.scheme.sets, 0)]))
    expect(total).toEqual({ chest: 9, back: 15, shoulders: 9, biceps: 8, triceps: 8, quads: 11, hams: 11, calves: 4 })
  })
})

describe('Switching layouts', () => {
  it('starts right away for someone with no workouts', () => {
    expect(layoutStart([])).toBeNull()
    expect(dayPlan('A', 1, ctx()).name).toBe('Upper')
  })
  it('finishes a week that was started in the old layout, then switches on Monday', () => {
    const c = ctx([did('A1', 3, 225, [8, 8, 8])])
    expect([dayPlan('B', 3, c).name, dayPlan('C', 3, c).name, dayPlan('A', 4, c).name]).toEqual(['Full body B', 'Full body C', 'Upper'])
    expect(planDay('B', 3, dateOf(3, 'B', START), c)[0].slot.id).toBe('B1')
    expect(dayPlan('A', 1, c)).toBe(OLD_DAYS.A) // weeks before it were on the old layout too
  })
  it('stays on the new layout from then on', () => {
    const c = ctx([did('A1', 3, 225, [8, 8, 8]), did('U1', 4, 160, [8, 8, 8]), did('U1', 5, 160, [8, 8, 8])])
    expect([4, 5, 6].map(w => dayPlan('C', w, c).name)).toEqual(['Full body', 'Full body', 'Full body'])
  })
  it('keeps old names in history', () => {
    expect(planOf(did('A1', 3, 225, [8])).name).toBe('Full body A')
    expect(planOf(did('U1', 3, 225, [8])).name).toBe('Upper')
    expect(planOf(session('A', 51, { name: 'Holiday 1' })).minutes).toBe(40)
  })
  it('moves every old slot to one with the same exercise first', () => {
    for (const [from, to] of Object.entries(MOVED)) expect(SLOTS[to].options[0], from).toBe(SLOTS[from].options[0])
    expect(Object.keys(MOVED)).toHaveLength(27)
    expect(new Set(Object.values(MOVED)).size).toBe(27)
  })
  it('remembers pain from the old slot', () => {
    const hurt = did('A2', 1, 80, [5], { pain: true })
    expect(painful('F1', [hurt]).has('overhead-press')).toBe(true)
    expect(pickExercise(SLOTS.F1, ctx([hurt])).exerciseId).toBe('seated-db-press')
  })
  it('works out next time with the new sets and reps', () => {
    expect(nowSlot('C6').id).toBe('F7')
    expect(nowSlot('C10').id).toBe('C10')
    expect(summarize(did('C6', 1, 100, [15, 15, 15]), ctx())[0].scheme.sets).toBe(2)
  })
})

describe('Holiday weeks', () => {
  it('lists accessories as extras until they are done', () => {
    const s = session('A', 51, { name: 'Holiday 1' })
    const all = extrasFor(s, ctx([s]))
    expect(all).toHaveLength(5 + 9 + 7)
    expect(all.some(x => x.scheme === 'phase')).toBe(false)
    const done = did('U3', 51, 60, [10, 10])
    expect(extrasFor(s, ctx([s, done])).map(x => x.id)).not.toContain('U3')
    expect(extrasFor(session('A', 50), ctx())).toEqual([])
    for (const w of HOLIDAY_WEEKS) expect(dayPlan('C', w, ctx()).slots.every(x => exercise(x.options[0]) && x.scheme !== 'phase')).toBe(true)
  })
})

describe('Thursday by bike', () => {
  const bike = (by: 'fall' | 'me', year = START): Partial<Settings> => ({ thursday: { mode: 'bike', by, year } })
  const thu = (week: number, s: Partial<Settings> = {}) => runOn('thu', week, ctx([], s), dateOf(week, 'thu', START))!
  it('is a run unless someone chooses otherwise', () => expect(thu(37).label).toBe('2.5 mi easy'))
  it('lasts for the fall when chosen in the fall', () => {
    expect([35, 36, 47, 48].map(w => !!thu(w, bike('fall')).bike)).toEqual([false, true, true, false])
    expect(!!thu(40, bike('fall', '2026-01-05')).bike).toBe(false)
  })
  it('stays when chosen in Settings, and only touches Thursday', () => {
    expect([1, 20, 48, 51].map(w => !!thu(w, bike('me')).bike)).toEqual([true, true, true, true])
    expect(thu(51, bike('me')).optional).toBe(true)
    expect(runOn('tue', 40, ctx([], bike('me')), START)!.type).toBe('interval')
    expect(day('thu', 40, [], bike('me')).map(i => i.slot.id)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5'])
  })
  it('asks once, when the fall starts', () => {
    expect([35, 36, 40].map(w => askAboutBike(w, ctx()))).toEqual([false, true, false])
    expect(askAboutBike(36, ctx([], { fallAsked: START }))).toBe(false)
    expect(askAboutBike(36, ctx([], bike('me')))).toBe(false)
    expect(thursdayMode(40, ctx([], bike('fall')))).toBe('bike')
  })
  it('counts as a session once the minutes are in', () => {
    expect(runDone(run({ plan: thu(40, bike('me')), miles: null, seconds: null, cross: { machine: 'bike', minutes: 25 } }))).toBe(true)
  })
})

describe('Legs before a run', () => {
  it('warns on a Monday, and names intervals only when they are planned', () => {
    expect(legsBeforeRun('B', slotDate('U1', 15), ctx())).toBe('intervals')
    expect(legsBeforeRun('B', slotDate('U1', 1), ctx())).toBe('run')
    expect(legsBeforeRun('A', slotDate('U1', 9), ctx())).toBeNull()
    expect(legsBeforeRun('B', slotDate('L1', 9), ctx())).toBeNull()
    expect(legsBeforeRun('B', slotDate('U1', 51), ctx())).toBeNull()
  })
})

describe('How to do it', () => {
  it('covers every exercise, short enough for a phone', () => {
    expect(Object.keys(HOWTO).sort()).toEqual(Object.keys(EXERCISES).sort())
    for (const [id, x] of Object.entries(HOWTO)) {
      expect(x.use.length, id).toBeLessThan(90)
      expect(x.what.length, id).toBeLessThan(110)
      expect(x.steps.length, id).toBeGreaterThanOrEqual(2)
      expect(x.steps.length, id).toBeLessThanOrEqual(4)
      for (const t of [x.what, ...x.steps]) expect(t, id).toMatch(/^[A-Z].*\.$/)
      if (EXERCISES[id].per) expect(x.steps.join(' '), id).toMatch(/other/)
    }
  })
})
