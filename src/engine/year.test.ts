import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import type { DayKind, Session, WaistLog, WeighIn } from '../types'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { addDays, weekStart } from './calendar'
import { dateOf, dayPlan, estimateFor, newEntry, planDay } from './plan'
import { e1rm } from './progression'
import { runFor } from './runs'
import { ctx, START } from './testkit'

/** A made-up lifter who trains the whole year and slowly gets stronger. */
function simulate(rates: boolean) {
  const sessions: Session[] = []
  const weighins: WeighIn[] = [], waist: WaistLog[] = []
  const trace: Record<string, { week: number; weight: number | null; why: string }[]> = {}
  for (let week = 1; week <= 52; week++) {
    const bw = week <= 13 ? 173 + week * 0.4 : week <= 23 ? 178 - (week - 13) * 0.65 : 171.7
    for (let d = 0; d < 7; d++) weighins.push({ date: addDays(weekStart(week, START), d), weight: Math.round((bw + Math.sin(week * 7 + d * 2.3) * 0.6) * 10) / 10 })
    waist.push({ date: dateOf(week, 'sun', START), inches: 32.5 + (week <= 13 ? week * 0.02 : -0.3) })
    for (const kind of ['A', 'tue', 'B', 'thu', 'C', 'sat'] as DayKind[]) {
      const id = dateOf(week, kind, START)
      const c = { ...ctx(sessions), bodyWeight: bw }
      const entries = planDay(kind, week, id, c).map(i => newEntry(i.slot.id, i.exerciseId, i.scheme, i.target, i.stack, i.level))
      for (const e of entries) {
        const ex = exercise(e.exerciseId)
        ;(trace[e.slotId] ??= []).push({ week, weight: e.target, why: e.why })
        const start = estimateFor(ex, SLOTS[e.slotId], ctx()) ?? 0
        const extra = ex.load === 'added' ? bw : 0
        // True strength: a bit above the starting estimate, plus 15% over the year.
        const top = e1rm(ex.load === 'added' ? 173 : start, 12) * (1 + 0.15 * (week / 52))
        e.sets.forEach((s, i) => {
          const can = ex.load === 'none' || e.scheme.unit !== 'reps' ? e.scheme.hi : Math.floor((top / ((s.weight ?? 0) + extra) - 1) * 30 + 1e-6) - 1 - Math.floor(i / 2)
          const last = i === e.sets.length - 1, amrap = (e.scheme.amrap || e.scheme.plus) && last
          s.reps = Math.max(0, amrap ? can : Math.min(can, e.scheme.hi))
          s.done = true
          if (rates && last && e.scheme.unit === 'reps') s.rir = Math.min(4, Math.max(0, can + 1 - s.reps))
        })
      }
      const plan = runFor(kind, week, START, sessions, id)
      const mph = plan?.type === 'interval' ? 5.8 : 5.3 + week * 0.012
      const miles = plan ? plan.miles ?? 4 : 0
      sessions.push({
        id, kind, name: dayPlan(kind, week, c).name, week, programStart: START, performedOn: id, startedAt: new Date(`${id}T06:00:00`).getTime(), finishedAt: new Date(`${id}T06:00:00`).getTime() + (kind === 'sat' ? 45 : 62 + (week % 9)) * 60_000, bodyWeight: bw, entries,
        run: plan ? { plan, miles, seconds: Math.round((miles / (plan.type === '5k' ? mph + 1 : mph)) * 3600), where: 'treadmill', feel: 'okay', rounds: plan.interval ? Number(plan.interval[0]) : null, cross: null } : null,
      })
    }
  }
  return { sessions, weighins, waist, trace }
}

describe.each([['rating every lift', true], ['never rating', false]])('A whole simulated year, %s', (_t, rates) => {
  const { sessions, weighins, waist, trace } = simulate(rates)
  const loads = (slot: string) => trace[slot].filter(t => t.weight != null) as { week: number; weight: number; why: string }[]

  it('prescribes every session of all 52 weeks', () => expect(sessions).toHaveLength(52 * 6))

  it('never jumps a main lift by more than a quarter from one week to the next', () => {
    for (const slot of ['L1', 'F1', 'U1', 'F3', 'F2']) {
      const l = loads(slot)
      for (let i = 1; i < l.length; i++) {
        const ratio = l[i].weight / l[i - 1].weight
        const deload = l[i].why.startsWith('Deload') || l[i - 1].why.startsWith('Deload')
        expect(ratio, `${slot} week ${l[i].week}: ${l[i - 1].weight} to ${l[i].weight}`).toBeLessThan(deload ? 1.45 : 1.25)
        expect(ratio, `${slot} week ${l[i].week}: ${l[i - 1].weight} to ${l[i].weight}`).toBeGreaterThan(deload ? 0.7 : 0.75)
      }
    }
  })
  it('ends the year heavier than it started on every main lift', () => {
    for (const slot of ['L1', 'F1', 'U1', 'F3', 'F2']) { const l = loads(slot); expect(l[50].weight).toBeGreaterThan(l[0].weight) }
  })
  it('keeps the Romanian deadlift under its cap all year', () => {
    for (const t of loads('L2')) expect(t.weight).toBeLessThanOrEqual(225)
  })

  it('does not bounce light lifts up and down', () => {
    for (const slot of ['U5', 'L6', 'L9', 'F9']) {
      const l = loads(slot).filter(t => !t.why.startsWith('Deload'))
      let drops = 0
      for (let i = 1; i < l.length; i++) if (l[i].weight < l[i - 1].weight) drops++
      expect(drops, `${slot}: ${l.map(t => t.weight).join(' ')}`).toBeLessThanOrEqual(2)
    }
  })

  // Developer aid: SIM_OUT=file.json writes the year as a backup, for looking at the charts.
  it.runIf(process.env.SIM_OUT && rates === !process.env.SIM_UNRATED)('writes the simulated year to a file', () => {
    for (const s of ['L1', 'U1', 'U2', 'L2', 'U6', 'L6']) console.log(s, trace[s].map(t => `${t.week}:${t.weight}`).join(' '))
    const c = ctx()
    writeFileSync(process.env.SIM_OUT!, JSON.stringify({
      app: 'steel-factory', version: 1, exportedAt: '', data: {
        profile: [{ ...c.profile, name: 'Simulated', id: 1 }], settings: [{ ...c.settings, id: 1 }],
        sessions: sessions.filter(s => s.week <= Number(process.env.SIM_WEEKS ?? 52)), weighins: weighins.filter(w => w.date < weekStart(Number(process.env.SIM_WEEKS ?? 52) + 1, START)),
        waist: waist.filter(w => w.date < weekStart(Number(process.env.SIM_WEEKS ?? 52) + 1, START)), protein: [], adjustments: [], kv: [],
        bodyFat: waist.filter((_, i) => i % 4 === 0).map((w, i) => ({ date: w.date, percent: Math.round((17 - Math.sin(i / 3) * 2.5) * 10) / 10 })),
      },
    }))
  })
})
