import { describe, expect, it } from 'vitest'
import type { Session, Settings, SetLog } from '../types'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { addDays } from './calendar'
import { levelOn, setMax, suggestNext, weightAt } from './levels'
import { estimateFor, levelOf, planDay, resolveSlot, schemeFor, summarize, weekMode } from './plan'
import { ctx, did, next, slotDate, START } from './testkit'

/** Level set by hand before week 9, so an example can start from a known number. */
const from = (lift: string, level: number): Partial<Settings> => ({ levelEdits: [{ lift, level, date: addDays(START, 49), at: 0 }] })
const bench225 = from('bench-press', 225)
const plan = (slot: string, week: number, sessions: Session[], s: Partial<Settings> = {}) =>
  resolveSlot(SLOTS[slot], SLOTS[slot].options[0], week, slotDate(slot, week), ctx(sessions, s))
const level = (id: string, sessions: Session[], s: Partial<Settings> = {}) => levelOf(id, ctx(sessions, s)).level
const bench = (week: number, weight: number, reps: number[], rir?: number) => did('U1', week, weight, reps, { rir })

describe('Worked examples from Update 2', () => {
  it.each([
    ['back-squat', 'L1', 292.95, 225], ['bench-press', 'U1', 209.25, 160], ['overhead-press', 'F1', 106.95, 80],
    ['front-squat', 'F2', 201.6, 155], ['low-row', 'F3', 157.5, 120], ['pull-up', 'U2', 224.9, 0],
  ])('1. %s starts at its level and week-1 target', (id, slot, lvl, target) => {
    expect(level(id, [])).toBeCloseTo(lvl)
    expect(plan(slot, 1, []).target.weight).toBe(target)
  })
  it('2. works out the target from a level', () => expect(plan('U1', 9, [], bench225).target.weight).toBe(185))
  it('3. my bench example: 215 × 5 and 4+', () => {
    const log = [bench(9, 215, [5], 4)]
    expect(setMax(215, 5, 4)).toBeCloseTo(272.3, 1)
    expect(level('bench-press', log, bench225)).toBeCloseTo(270)
    const p = plan('U1', 10, log, bench225)
    expect(p.target.weight).toBe(225)
    expect(p.scheme.plus).toBe(true)
  })
  it('4. the same lift with an honest rating', () => {
    const log = [bench(9, 215, [5], 2)]
    expect(level('bench-press', log, bench225)).toBeCloseTo(265.2, 1)
    expect(plan('U1', 10, log, bench225).target.weight).toBe(220)
  })
  it('5. later phases follow', () => {
    const at = (week: number) => weightAt(270, schemeFor(SLOTS.U1, exercise('bench-press'), week), exercise('bench-press'), 173)
    expect([at(37), at(25), at(45)]).toEqual([200, 215, 235])
  })
  it.each([
    [6, 'a normal week', [5, 5, 5], 228.2, 190], [7, 'the top of the range', [6, 6, 6], 234.3, 195], [8, 'exactly as prescribed', [4, 4, 4], 225, 185],
  ])('%i. %s', (_n, _t, reps, lvl, target) => {
    const log = [bench(9, 185, reps, 2)]
    expect(level('bench-press', log, bench225)).toBeCloseTo(lvl, 1)
    const t = plan('U1', 10, log, bench225).target
    expect(t.weight).toBe(target)
    if (target === 185) expect(t.why).toContain('Beat 4, 4, 4.')
  })
  it('9. two misses', () => {
    const a = bench(9, 185, [3, 3, 2], 0), b = bench(10, 185, [3, 3, 3], 0)
    expect(level('bench-press', [a], bench225)).toBe(225)
    expect(plan('U1', 10, [a], bench225).target).toMatchObject({ weight: 185, why: expect.stringContaining('Off day. Same weight next time.') })
    expect(level('bench-press', [a, b], bench225)).toBeCloseTo(203.5)
    expect(plan('U1', 11, [a, b], bench225).target.weight).toBe(165)
  })
  const during = (reps: number, rir: number) => {
    const sets: SetLog[] = [{ weight: 185, reps, done: true, rir }, { weight: 185, reps: null, done: false }]
    return suggestNext(sets, 0, schemeFor(SLOTS.U1, exercise('bench-press'), 9), exercise('bench-press'), 173)
  }
  it('10. an easy set', () => expect(during(5, 4)).toEqual({ weight: 195, easy: true }))
  it('11. a very easy set', () => expect(during(6, 3)).toEqual({ weight: 200, easy: true }))
  it('12. a missed set', () => expect(during(3, 0)).toEqual({ weight: 165, easy: false }))
  it('13. a small difference, no prompt', () => expect(during(5, 2)).toBeNull())
  it('14. pull-ups', () => {
    const log = [did('U2', 1, 0, [10], { rir: 1 })]
    expect(level('pull-up', log)).toBeCloseTo(236.4, 1)
    expect(plan('U2', 2, log).target.weight).toBe(5)
  })
  it('15. adopt what I lifted', () => {
    expect(next('U3', 2, [did('U3', 1, 60, [10, 10, 10], { target: 50 })])).toMatchObject({ weight: 60, why: expect.stringContaining('60 lb is your working weight now') })
  })
  it('16. two steps when it is easy', () => {
    expect(next('U3', 2, [did('U3', 1, 60, [12, 12, 12], { rir: 3 })]).weight).toBe(70)
    expect(next('U3', 2, [did('U3', 1, 60, [12, 12, 12], { rir: 1 })]).weight).toBe(65)
  })
  it('17. reps before a big jump', () => {
    expect(next('L6', 2, [did('L6', 1, 15, [20, 20, 20])])).toMatchObject({ weight: 15, why: 'Get 22 on every set, then move to 20 lb.' })
    expect(next('L6', 2, [did('L6', 1, 15, [22, 22, 22])]).weight).toBe(20)
  })
})

describe('Strength levels', () => {
  it('reads a missing rating as the planned effort, or 0 after a short set', () => {
    expect(level('bench-press', [bench(9, 185, [6, 6, 6])], bench225)).toBeCloseTo(185 * (1 + 8 / 30))
    expect(level('bench-press', [bench(9, 205, [5, 5, 3])], bench225)).toBeCloseTo(205 * (1 + 5 / 30))
  })
  it('ignores sets of more than 10 reps', () => expect(level('bench-press', [bench(5, 200, [12, 12, 11], 4)])).toBeCloseTo(209.25))
  it('is rebuilt when an old session is corrected or deleted', () => {
    const later = bench(10, 190, [5, 5, 5], 2)
    expect(level('bench-press', [bench(9, 215, [5], 4), later], bench225)).toBeCloseTo(270)
    expect(level('bench-press', [bench(9, 115, [5], 4), later], bench225)).toBeCloseTo(190 * (1 + 7 / 30))
    expect(level('bench-press', [later], bench225)).toBeCloseTo(190 * (1 + 7 / 30))
  })
  it('starts from the best of the last three weeks for a log made before levels existed', () => {
    const old = [did('U1', 1, 230, [8, 8, 8], { old: true }), did('U1', 6, 170, [8, 8, 8], { old: true }), did('U1', 8, 165, [8, 8, 8], { old: true })]
    expect(level('bench-press', old)).toBeCloseTo(170 * (1 + 10 / 30))
    expect(level('bench-press', [...old, bench(9, 215, [5], 2)])).toBeCloseTo(215 * (1 + 7 / 30))
  })
  it('never takes back a weight that was handled well', () => {
    const log = [bench(9, 190, [4, 4, 4], 1)] // 190 × 1.167 = 221.7, under the level
    expect(plan('U1', 10, log, bench225).target.weight).toBe(190)
    expect(plan('U1', 37, log, bench225).target.weight).toBeLessThan(190) // but more reps still means less weight
  })
  it('counts a heavier weight that beats the level as stronger, even under the range', () => {
    expect(level('bench-press', [bench(9, 225, [3], 0)], bench225)).toBeCloseTo(247.5)
  })
  it('needs two misses in a row', () => {
    const log = [bench(9, 185, [3, 3, 3], 0), bench(10, 185, [4, 4, 4], 1), bench(11, 185, [3, 3, 3], 0)]
    expect(level('bench-press', log, bench225)).toBe(225)
  })
  it('never changes a level in a deload or after pain', () => {
    expect(level('bench-press', [bench(13, 300, [5, 5], 4), did('U1', 14, 300, [5], { pain: true })])).toBeCloseTo(209.25)
    expect(plan('U1', 13, [], bench225)).toMatchObject({ target: { weight: 145 }, scheme: { sets: 2, lo: 5, deload: true } }) // 80% of 185 = 148
  })
  it('comes back lighter after time away and checks on the second session', () => {
    const log = [bench(9, 185, [4, 4, 4], 2)]
    expect(plan('U1', 11, log, bench225)).toMatchObject({ target: { weight: 165, move: 'away' }, scheme: { lo: 4 } })
    expect(plan('U1', 12, log, bench225).target.weight).toBe(145)
    const back = [...log, bench(40, 165, [4, 4, 4], 2)]
    expect(plan('U1', 41, back, bench225)).toMatchObject({ target: { weight: 185 }, scheme: { plus: true } })
  })
  it('lets a level be set by hand, and replays it in order', () => {
    const edit = { levelEdits: [{ lift: 'bench-press', level: 240, date: slotDate('U1', 3), at: 99 }] }
    expect(plan('U1', 9, [], edit).target.weight).toBe(200)
    expect(level('bench-press', [bench(2, 300, [8], 3)], edit)).toBe(240)
    expect(level('bench-press', [bench(4, 210, [8], 2)], edit)).toBeCloseTo(280)
  })
  it('keeps the machine limit for low rows', () => {
    const r = plan('F3', 9, [], { ...from('low-row', 400), stackMax: { lowrow: 200 } })
    expect(r).toMatchObject({ exerciseId: 'low-row-single', target: { weight: 165 } })
  })
  it('starts July’s first-time exercises from July’s strength', () => {
    const strong = ctx([], { levelEdits: [{ lift: 'bench-press', level: 270, date: START, at: 0 }, { lift: 'back-squat', level: 372, date: START, at: 0 }] })
    expect(estimateFor(exercise('db-bench'), SLOTS.F4, strong)).toBe(80) // 270 ÷ 0.93 × 0.28
    expect(estimateFor(exercise('leg-press'), SLOTS.L3, strong)).toBe(340)
    expect(levelOf('front-squat', strong).level).toBeCloseTo(256)
  })
  it('says where the number comes from', () => {
    const why = plan('U1', 10, [bench(9, 215, [5], 4)], bench225).target.why
    expect(why).toBe('Level 270 lb (up from 225 on Mar 1). 4–6 reps with 1–2 left = 225 lb.')
  })
  it('remembers the level on past days', () => {
    const l = levelOf('bench-press', ctx([bench(9, 215, [5], 4)], bench225))
    expect(levelOn(l, slotDate('U1', 8))).toBe(225)
    expect(levelOn(l, slotDate('U1', 10))).toBeCloseTo(270)
  })
  it('sums up a jump after the workout', () => {
    const s = bench(9, 215, [5], 4)
    expect(summarize(s, ctx([], bench225))[0]).toMatchObject({ change: 'up', weight: 225, level: { from: 225, plus: true, dropped: false } })
    expect(summarize(s, ctx([], bench225))[0].level!.to).toBeCloseTo(270)
  })
})

describe('Adjusting a deload', () => {
  const monday = (week: number) => addDays(START, (week - 1) * 7)
  it('turns a normal week into a deload', () => {
    const c = ctx([], { ...bench225, weeks: { [monday(10)]: 'deload' } })
    expect([weekMode(9, c), weekMode(10, c), weekMode(13, c)]).toEqual(['normal', 'deload', 'deload'])
    const day = planDay('A', 10, slotDate('U1', 10), c)
    expect(day[0]).toMatchObject({ scheme: { sets: 2, lo: 5, hi: 5, deload: true }, target: { weight: 145 } })
    expect(day.find(i => i.slot.id === 'U3')!.scheme.sets).toBe(2)
  })
  it('turns a scheduled deload into a maintenance week', () => {
    const s = { ...bench225, weeks: { [monday(13)]: 'maintain' as const } }
    const r = plan('U1', 13, [bench(12, 205, [5, 5, 4, 4], 1)], s)
    expect(r).toMatchObject({ scheme: { sets: 2, lo: 4, hi: 6, deload: false, amrap: false, maintain: true }, target: { weight: 205, why: expect.stringContaining('205 lb × 5, 5') } })
    expect(r.scheme.plus).toBeUndefined()
  })
})
