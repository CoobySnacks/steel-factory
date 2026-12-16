import { describe, expect, it, test } from 'vitest'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { e1rm, weightForRange } from './progression'
import { estimateFor, schemeFor, summarize, targetForSlot } from './plan'
import { platesText, warmUps } from './plates'
import { ctx, did, next, slotDate } from './testkit'

describe('Starting weights', () => {
  const expected: [string, string, number][] = [
    ['L1', 'back-squat', 225], ['F2', 'front-squat', 155], ['U1', 'bench-press', 160], ['F1', 'overhead-press', 80],
    ['F3', 'low-row', 120], ['U2', 'pull-up', 0], ['L4', 'seated-leg-curl', 90], ['F8', 'single-leg-curl', 40],
    ['F7', 'leg-extension', 100], ['L3', 'leg-press', 265], ['C10', 'calf-press', 180], ['L5', 'smith-calf-raise', 90],
    ['L2', 'rdl', 135], ['F6', 'smith-hip-thrust', 185], ['F6', 'hip-thrust', 185], ['U3', 'incline-db-press', 50], ['F4', 'db-bench', 60],
    ['U4', 'db-row', 65], ['U6', 'ez-curl', 60], ['L7', 'reverse-fly', 60], ['F10', 'bar-pushdown', 60],
    ['U7', 'rope-pushdown', 50], ['L8', 'cable-oh-triceps', 40], ['F9', 'hammer-curl', 30], ['L9', 'incline-curl', 25],
    ['L6', 'db-lateral', 15], ['U5', 'cable-lateral', 10], ['F5', 'lat-pulldown', 120], ['T1', 'cable-crunch', 80],
    ['H2', 'carry', 70], ['T3', 'pallof', 20], ['H4', 'dead-bug-ball', 10],
  ]
  test.each(expected)('slot %s, %s starts at %i lb for the example lifter', (slot, ex, w) => {
    expect(estimateFor(exercise(ex), SLOTS[slot], ctx())).toBe(w)
  })
  it('labels the first weight as an estimate', () => {
    const t = next('U1', 1, [])
    expect(t.move).toBe('estimate')
    expect(t.why).toContain('from your setup numbers')
    expect(next('U6', 1, []).why).toContain('leaves 1–2 reps')
  })
  it('starts a stand-in at 80% of the exercise it replaces', () => {
    expect(estimateFor(exercise('smith-squat'), SLOTS.L1, ctx())).toBe(180)
  })
  it('uses the current weight of the replaced exercise, not its first estimate', () => {
    expect(estimateFor(exercise('smith-squat'), SLOTS.L1, ctx([did('L1', 1, 255, [8, 8, 8])]))).toBe(210)
  })
  it('splits a barbell weight between two dumbbells', () => {
    expect(estimateFor(exercise('seated-db-press'), SLOTS.F1, ctx())).toBe(30) // 80% of 80 = 64 total
  })
  it('never starts a goblet squat heavier than 50 lb', () => {
    expect(estimateFor(exercise('goblet-squat'), SLOTS.F2, ctx())).toBe(50)
  })
  it('replaces the estimate with what was logged', () => {
    expect(next('U6', 2, [did('U6', 1, 50, [11, 11, 10])]).weight).toBe(50)
  })
})

describe('Accessories after a normal session', () => {
  it('go up one step when every set hits the top of the range', () => {
    expect(next('U6', 4, [did('U6', 3, 60, [12, 12, 12])])).toMatchObject({ weight: 65, move: 'up', why: 'Up 5 lb. Every set hit 12 last time.' })
  })
  it('use a custom step from Settings', () => {
    expect(next('L3', 4, [did('L3', 3, 300, [12, 12, 12])]).weight).toBe(310)
    expect(next('L3', 4, [did('L3', 3, 300, [12, 12, 12])], { settings: { steps: { 'leg-press': 5 } } }).weight).toBe(305)
  })
  it('go up one step without a rating, however many reps were done', () => {
    expect(next('U6', 2, [did('U6', 1, 60, [14, 14, 14])]).weight).toBe(65)
  })
  it('keep the weight and show the reps to beat when some sets fall short of the top', () => {
    expect(next('U6', 4, [did('U6', 3, 60, [12, 11, 10])])).toMatchObject({ weight: 60, move: 'same', why: 'Same weight. Beat 12, 11, 10.' })
  })
  it('give the same weight once more after one session under the range', () => {
    expect(next('U6', 4, [did('U6', 3, 60, [9, 8, 8])])).toMatchObject({ weight: 60, move: 'same' })
  })
  it('drop 10% after two sessions in a row under the range', () => {
    expect(next('U6', 4, [did('U6', 2, 60, [9, 8, 8]), did('U6', 3, 60, [9, 9, 8])])).toMatchObject({ weight: 50, move: 'down' })
  })
  it('drop only 5% during the Spring cut', () => {
    expect(next('L3', 18, [did('L3', 16, 300, [8, 8]), did('L3', 17, 300, [8, 8])]).weight).toBe(285)
  })
  it('start counting misses again after a good session', () => {
    expect(next('U6', 4, [did('U6', 1, 60, [9, 9, 9]), did('U6', 2, 60, [11, 10, 10]), did('U6', 3, 60, [9, 9, 9])]).weight).toBe(60)
  })
  it('never go up when a set was skipped', () => expect(next('U6', 4, [did('U6', 3, 60, [12, 12, null])]).weight).toBe(60))
  it('never count skipped sets as a miss', () => {
    expect(next('U6', 4, [did('U6', 2, 70, [null, null, null]), did('U6', 3, 70, [null, null, null])])).toMatchObject({ weight: 60, move: 'estimate' })
  })
  it('keep the weight when the later sets were done lighter', () => expect(next('U6', 4, [did('U6', 3, [60, 50, 50], [12, 12, 12])]).weight).toBe(60))
  it('never pass the Romanian deadlift cap', () => {
    expect(next('L2', 4, [did('L2', 3, 225, [10, 10, 10])])).toMatchObject({ weight: 225, move: 'hold' })
  })
  it('split the cap between two dumbbells', () => {
    expect(next('L2', 4, [did('L2', 3, 110, [10, 10, 10], { ex: 'db-rdl' })], { ex: 'db-rdl' }).weight).toBe(110)
  })
  it('keep the same weight on carries after one clean session', () => {
    expect(next('H2', 4, [did('H2', 3, 70, [40, 40, 40, 40])])).toMatchObject({ weight: 70, move: 'same' })
  })
  it('never count a painful session as a miss', () => {
    expect(next('U6', 4, [did('U6', 2, 60, [9, 9, 9]), did('U6', 3, 60, [3], { pain: true })])).toMatchObject({ weight: 60, move: 'same' })
  })
  it('keep their usual weight for two sets in a deload', () => {
    expect(next('U6', 13, [did('U6', 12, 70, [12, 12, 12])])).toMatchObject({ weight: 70, move: 'deload' })
    expect(schemeFor(SLOTS.U6, exercise('ez-curl'), 13).sets).toBe(2)
  })
  it('start lighter after time away', () => {
    expect(next('U6', 3, [did('U6', 1, 60, [11, 11, 10])])).toMatchObject({ weight: 50, move: 'away' })
    expect(next('U6', 4, [did('U6', 1, 60, [11, 11, 10])])).toMatchObject({ weight: 45, move: 'away' })
  })
  it('do not treat looking ahead to future weeks as time away', () => {
    const log = [did('U6', 1, 60, [11, 11, 10])]
    expect(targetForSlot(SLOTS.U6, 'ez-curl', 4, slotDate('U6', 4), ctx(log), true).target.weight).toBe(60)
    expect(targetForSlot(SLOTS.U1, 'bench-press', 4, slotDate('U1', 4), ctx([did('U1', 1, 160, [8, 7, 6])]), true).target.move).not.toBe('away')
  })
})

describe('Estimated max', () => {
  it('is weight × (1 + reps ÷ 30)', () => expect(e1rm(180, 5)).toBeCloseTo(210))
  it('works out the weight for another rep range', () => expect(weightForRange(225, 4, [1, 2], exercise('bench-press'), 173)).toBe(185))
})

describe('After a workout', () => {
  it('reports up, same and down with the new weight', () => {
    expect(summarize(did('U6', 2, 60, [12, 12, 12]), ctx())[0]).toMatchObject({ change: 'up', weight: 65 })
    expect(summarize(did('U6', 2, 60, [12, 11, 11]), ctx())[0]).toMatchObject({ change: 'same', weight: 60 })
    expect(summarize(did('U6', 3, 60, [9, 9, 9]), ctx([did('U6', 2, 60, [9, 9, 9])]))[0]).toMatchObject({ change: 'down', weight: 50 })
  })
  it('takes the rep-max check as one rep short of failure', () => {
    expect(summarize(did('U1', 12, 185, [6, 6, 6, 9]), ctx())[0].level!.to).toBeCloseTo(185 * (1 + 10 / 30))
  })
})

describe('Plates and warm-ups', () => {
  it('lists plates for each side of the bar', () => {
    expect(platesText(225)).toBe('45 + 45 per side')
    expect(platesText(160)).toBe('45 + 10 + 2.5 per side')
    expect(platesText(45)).toBe('Empty bar')
  })
  it('warms up at 40% × 8, 60% × 5 and 80% × 2', () => {
    expect(warmUps(225, true)).toEqual([{ weight: 90, reps: 8 }, { weight: 135, reps: 5 }, { weight: 180, reps: 2 }])
  })
  it('never warms up lighter than the empty bar', () => expect(warmUps(80, true)[0].weight).toBe(45))
})
