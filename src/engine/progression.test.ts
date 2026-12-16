import { describe, expect, it, test } from 'vitest'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { e1rm, targetFor, weightForRange } from './progression'
import { estimateFor, schemeFor, summarize } from './plan'
import { platesText, warmUps } from './plates'
import { ctx, did, next } from './testkit'

describe('Starting weights', () => {
  const expected: [string, string, number][] = [
    ['A1', 'back-squat', 225], ['C1', 'front-squat', 155], ['B1', 'bench-press', 160], ['A2', 'overhead-press', 80],
    ['B2', 'low-row', 120], ['A3', 'pull-up', 0], ['A4', 'seated-leg-curl', 90], ['C7', 'single-leg-curl', 40],
    ['C6', 'leg-extension', 100], ['B4', 'leg-press', 265], ['C10', 'calf-press', 180], ['A7', 'smith-calf-raise', 90],
    ['B3', 'rdl', 135], ['C4', 'smith-hip-thrust', 185], ['C4', 'hip-thrust', 185], ['A5', 'incline-db-press', 50], ['C2', 'db-bench', 60],
    ['C5', 'db-row', 65], ['A8', 'ez-curl', 60], ['B6', 'reverse-fly', 60], ['C9', 'bar-pushdown', 60],
    ['A9', 'rope-pushdown', 50], ['B7', 'cable-oh-triceps', 40], ['C8', 'hammer-curl', 30], ['B8', 'incline-curl', 25],
    ['B5', 'db-lateral', 15], ['A6', 'cable-lateral', 10], ['C3', 'lat-pulldown', 120], ['T1', 'cable-crunch', 80],
    ['H2', 'carry', 70], ['T3', 'pallof', 20], ['H4', 'dead-bug-ball', 10],
  ]
  test.each(expected)('slot %s, %s starts at %i lb for the example lifter', (slot, ex, w) => {
    expect(estimateFor(exercise(ex), SLOTS[slot], ctx())).toBe(w)
  })
  it('labels the first weight as an estimate', () => {
    const t = next('B1', 1, [])
    expect(t.move).toBe('estimate')
    expect(t.why).toContain('leaves about 2 in the tank')
  })
  it('starts a stand-in at 80% of the exercise it replaces', () => {
    expect(estimateFor(exercise('smith-squat'), SLOTS.A1, ctx())).toBe(180)
  })
  it('uses the current weight of the replaced exercise, not its first estimate', () => {
    expect(estimateFor(exercise('smith-squat'), SLOTS.A1, ctx([did('A1', 1, 255, [8, 8, 8])]))).toBe(200)
  })
  it('splits a barbell weight between two dumbbells', () => {
    expect(estimateFor(exercise('seated-db-press'), SLOTS.A2, ctx())).toBe(30) // 80% of 80 = 64 total
  })
  it('never starts a goblet squat heavier than 50 lb', () => {
    expect(estimateFor(exercise('goblet-squat'), SLOTS.C1, ctx())).toBe(50)
  })
  it('replaces the estimate with what was logged', () => {
    expect(next('B1', 2, [did('B1', 1, 145, [7, 7, 6])]).weight).toBe(145)
  })
})

describe('After a normal session', () => {
  it('goes up one step when every set hits the top of the range', () => {
    const t = next('B1', 4, [did('B1', 3, 160, [8, 8, 8])])
    expect(t).toMatchObject({ weight: 165, move: 'up', why: 'Up 5 lb. Every set hit 8 last time.' })
  })
  it('uses the 10 lb step for squats', () => expect(next('A1', 4, [did('A1', 3, 225, [8, 8, 8])]).weight).toBe(235))
  it('uses a custom step from Settings', () => {
    expect(next('A1', 4, [did('A1', 3, 225, [8, 8, 8])], { settings: { steps: { 'back-squat': 5 } } }).weight).toBe(230)
  })
  it('goes up two steps on a main lift early in a phase when every set beats the top by 2', () => {
    expect(next('B1', 2, [did('B1', 1, 160, [10, 10, 11])])).toMatchObject({ weight: 170, move: 'up2' })
  })
  it('gives only one step for the same result after the first two weeks of a phase', () => {
    expect(next('B1', 4, [did('B1', 3, 160, [10, 10, 11])]).weight).toBe(165)
  })
  it('gives only one step on accessories, however many reps were done', () => {
    expect(next('A8', 2, [did('A8', 1, 60, [14, 14, 14])]).weight).toBe(65)
  })
  it('keeps the weight and shows the reps to beat when some sets fall short of the top', () => {
    expect(next('B1', 4, [did('B1', 3, 160, [8, 7, 6])])).toMatchObject({ weight: 160, move: 'same', why: 'Same weight. Beat 8, 7, 6.' })
  })
  it('gives the same weight once more after one session under the range', () => {
    expect(next('B1', 4, [did('B1', 3, 160, [5, 5, 4])])).toMatchObject({ weight: 160, move: 'same' })
  })
  it('drops 10% after two sessions in a row under the range', () => {
    expect(next('B1', 4, [did('B1', 2, 160, [5, 5, 4]), did('B1', 3, 160, [5, 4, 4])])).toMatchObject({ weight: 140, move: 'down' })
  })
  it('drops only 5% during the Spring cut', () => {
    expect(next('B1', 18, [did('B1', 16, 200, [3, 3, 3]), did('B1', 17, 200, [3, 3, 3])]).weight).toBe(190)
  })
  it('starts counting misses again after a good session', () => {
    expect(next('B1', 4, [did('B1', 1, 160, [5, 5, 5]), did('B1', 2, 160, [7, 6, 6]), did('B1', 3, 160, [5, 5, 5])]).weight).toBe(160)
  })
  it('never raises the weight when a set was skipped', () => {
    expect(next('B1', 4, [did('B1', 3, 160, [8, 8, null])]).weight).toBe(160)
  })
  it('never counts skipped sets as a miss', () => {
    expect(next('B1', 4, [did('B1', 2, 160, [null, null, null]), did('B1', 3, 160, [null, null, null])])).toMatchObject({ weight: 160, move: 'estimate' })
  })
  it('keeps the weight when the later sets were done lighter', () => {
    expect(next('B1', 4, [did('B1', 3, [160, 150, 150], [8, 8, 8])]).weight).toBe(160)
  })
  it('follows the weight the person chose, not the suggestion', () => {
    expect(next('B1', 4, [did('B1', 3, 175, [8, 8, 8])]).weight).toBe(180)
  })
  it('never suggests more than the Romanian deadlift cap', () => {
    expect(next('B3', 4, [did('B3', 3, 225, [10, 10, 10])])).toMatchObject({ weight: 225, move: 'hold' })
  })
  it('splits the cap between two dumbbells', () => {
    expect(next('B3', 4, [did('B3', 3, 110, [10, 10, 10], { ex: 'db-rdl' })], { ex: 'db-rdl' }).weight).toBe(110)
  })
  it('keeps the same weight on carries after one clean session', () => {
    expect(next('H2', 4, [did('H2', 3, 70, [40, 40, 40, 40])])).toMatchObject({ weight: 70, move: 'same' })
  })
  it('never counts a painful session as a miss', () => {
    expect(next('B1', 4, [did('B1', 2, 160, [5, 5, 5]), did('B1', 3, 160, [3], { pain: true })])).toMatchObject({ weight: 160, move: 'same' })
  })
})

describe('Estimated max', () => {
  it('is weight × (1 + reps ÷ 30)', () => expect(e1rm(180, 5)).toBeCloseTo(210))
  it('ignores sets of more than 12 reps', () => {
    const s = did('C6', 1, 100, [15, 15, 15])
    expect(summarize(s, ctx())[0].newMax).toBeNull()
  })
  it('counts body weight on pull-ups', () => {
    const r = summarize(did('A3', 1, 0, [10, 8, 8]), ctx())[0]
    expect(r.newMax).toBeCloseTo(173 * (1 + 10 / 30))
  })
})

describe('New rep range', () => {
  it('turns a 225 lb estimated max into 185 lb for sets of 4–6', () => {
    expect(weightForRange(225, 4, [1, 2], exercise('bench-press'), 173)).toBe(185)
  })
  it('recalculates the weight when a main lift enters a new phase', () => {
    // 160 × 8 = 202.7 estimated. Size is 8–10 at 2 in the tank: 202.7 ÷ 1.333 = 152
    expect(next('B1', 5, [did('B1', 4, 160, [8, 8, 8])])).toMatchObject({ weight: 150, move: 'range' })
  })
  it('uses the best estimated max of the last three weeks', () => {
    expect(next('B1', 9, [did('B1', 6, 185, [8, 8, 8]), did('B1', 7, 150, [8, 8, 8]), did('B1', 8, 150, [8, 8, 8])]).weight).toBe(195)
  })
  it('works out pull-up load after taking off body weight', () => {
    // (173 + 25) × 1.2 = 237.6, ÷ 1.2 = 198, − 173 = 25
    expect(weightForRange(237.6, 4, [1, 2], exercise('pull-up'), 173)).toBe(25)
  })
  it('keeps the working weight when the rep range comes back the same after a deload', () => {
    const log = [did('B1', 28, 190, [7, 7, 7]), did('B1', 29, 150, [5, 5])]
    expect(next('B1', 30, log)).toMatchObject({ weight: 195, move: 'up' })
  })
})

describe('Deload weeks', () => {
  it('sets main lifts to 80% of the last working weight', () => {
    expect(next('B1', 13, [did('B1', 12, 200, [5, 5, 5, 5])])).toMatchObject({ weight: 160, move: 'deload', why: 'Deload: 80% of last week.' })
  })
  it('keeps accessories at their usual weight for two sets', () => {
    expect(next('A8', 13, [did('A8', 12, 70, [12, 12, 12])])).toMatchObject({ weight: 70, move: 'deload' })
    expect(schemeFor(SLOTS.A8, exercise('ez-curl'), 13).sets).toBe(2)
  })
  it('ignores whatever is logged in a deload', () => {
    expect(next('B1', 14, [did('B1', 12, 200, [6, 6, 6, 6]), did('B1', 13, 100, [5, 5])]).weight).toBe(205)
  })
})

describe('Time away', () => {
  it('starts at 90% after 10 days', () => {
    expect(next('B1', 3, [did('B1', 2, 160, [8, 7, 6])], { date: '2027-01-23' })).toMatchObject({ weight: 140, move: 'away' })
  })
  it('starts at 80% after 21 days', () => {
    expect(next('B1', 4, [did('B1', 1, 160, [8, 7, 6])])).toMatchObject({ weight: 125, move: 'away' })
  })
  it('does not treat looking ahead to future weeks as time away', () => {
    const log = [did('B1', 1, 160, [8, 7, 6])]
    const t = targetFor({
      ex: exercise('bench-press'), scheme: schemeFor(SLOTS.B1, exercise('bench-press'), 4), date: '2027-01-27', preview: true,
      records: log.map(s => ({ date: s.performedOn, scheme: s.entries[0].scheme, sets: s.entries[0].sets, bodyWeight: 173 })), estimate: 160, step: 5, bodyWeight: 173,
    })
    expect(t.weight).toBe(160)
  })
})

describe('After a workout', () => {
  it('reports up, same and down with the new weight', () => {
    expect(summarize(did('B1', 2, 160, [8, 8, 8]), ctx())[0]).toMatchObject({ change: 'up', weight: 165 })
    expect(summarize(did('B1', 2, 160, [8, 7, 7]), ctx())[0]).toMatchObject({ change: 'same', weight: 160 })
    expect(summarize(did('B1', 3, 160, [5, 5, 5]), ctx([did('B1', 2, 160, [5, 5, 5])]))[0]).toMatchObject({ change: 'down', weight: 140 })
  })
  it('shows the new estimated max after a rep-max check', () => {
    expect(summarize(did('B1', 12, 185, [6, 6, 6, 9]), ctx())[0].newMax).toBeCloseTo(240.5)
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
