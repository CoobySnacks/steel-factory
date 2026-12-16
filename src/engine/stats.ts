import type { ISODate, Maxes, Profile, Session, WeighIn } from '../types'
import { exercise, MAIN_LIFTS } from '../data/exercises'
import { LIFT_DAYS } from '../data/sessions'
import { addDays, blockOf, diffDays, weekOf, weekStart } from './calendar'
import { bestE1, levelOf, recordsFor, type Ctx } from './plan'
import { bestE1rm } from './progression'

const ENTERED: Record<string, keyof Maxes> = { 'back-squat': 'squat', 'bench-press': 'bench', 'overhead-press': 'press' }

/** The number on an exercise card: best of the last three weeks, else the latest, else the onboarding max. */
export function currentMax(exerciseId: string, sessions: Session[], profile: Profile, today: ISODate): { value: number; entered: boolean } | null {
  const recent = bestE1(exerciseId, sessions, addDays(today, -21))
  if (recent != null) return { value: recent, entered: false }
  const ex = exercise(exerciseId)
  const all = recordsFor(exerciseId, sessions).flatMap(r => bestE1rm(r, ex) ?? [])
  if (all.length) return { value: all[all.length - 1], entered: false }
  const k = ENTERED[exerciseId]
  return k ? { value: profile.maxes[k], entered: true } : null
}

export interface WeekPoint { week: number; value: number }

/** Best estimated max per program week. Rep-max sets can be left out for like-for-like comparisons. */
export function weeklyE1(exerciseId: string, sessions: Session[], start: ISODate, opts: { skipAmrap?: boolean } = {}): WeekPoint[] {
  const ex = exercise(exerciseId)
  const best = new Map<number, number>()
  for (const r of recordsFor(exerciseId, sessions)) {
    if (r.scheme.deload) continue
    const v = bestE1rm(opts.skipAmrap && r.scheme.amrap ? { ...r, sets: r.sets.slice(0, -1) } : r, ex)
    const w = weekOf(r.date, start)
    if (v != null && w >= 1 && w <= 52) best.set(w, Math.max(best.get(w) ?? 0, v))
  }
  return [...best].map(([week, value]) => ({ week, value })).sort((a, b) => a.week - b.week)
}

/** A ★ lift's strength level at the end of each week it changed or was trained. */
export function weeklyLevel(exerciseId: string, ctx: Ctx): WeekPoint[] {
  const out = new Map<number, number>()
  for (const p of levelOf(exerciseId, ctx).history) {
    const w = weekOf(p.date, ctx.profile.startDate)
    if (w >= 1 && w <= 52) out.set(w, p.level)
  }
  return [...out].map(([week, value]) => ({ week, value })).sort((a, b) => a.week - b.week)
}

/** Squat + bench + overhead press levels. Starts once all three have been logged, then carries each lift forward. */
export function combinedLevel(ctx: Ctx): WeekPoint[] {
  const lifts = Object.keys(ENTERED).map(id => new Map(weeklyLevel(id, ctx).map(p => [p.week, p.value])))
  const weeks = [...new Set(lifts.flatMap(l => [...l.keys()]))].sort((a, b) => a - b)
  const latest: (number | null)[] = lifts.map(() => null)
  return weeks.flatMap(week => {
    lifts.forEach((l, i) => { latest[i] = l.get(week) ?? latest[i] })
    return latest.every(v => v != null) ? [{ week, value: latest.reduce<number>((a, v) => a + v!, 0) }] : []
  })
}

/** Average of the weigh-ins in the 7 days ending on a date. Needs at least two. */
export function avg7(weighins: WeighIn[], date: ISODate, min = 2): number | null {
  const v = weighins.filter(w => { const d = diffDays(date, w.date); return d >= 0 && d < 7 }).map(w => w.weight)
  return v.length >= min ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/** Spring cut: main lifts whose estimated max fell more than 5% over three weeks. */
export function fallingLifts(sessions: Session[], start: ISODate, week: number): string[] {
  if (week < 1 || week > 52 || blockOf(week).id !== 'spring') return []
  return MAIN_LIFTS.filter(id => {
    const pts = weeklyE1(id, sessions, start, { skipAmrap: true }).reverse()
    const now = pts.find(p => p.week <= week && p.week >= week - 1)
    const then = now && pts.find(p => p.week <= now.week - 3 && p.week >= now.week - 5)
    return !!now && !!then && now.value < then.value * 0.95
  })
}

/**
 * Main lifts that can be compared with three to five weeks ago, and how many of them have not gone up.
 * Used in the strength-focused blocks, where a flat body weight is fine as long as the lifts climb.
 */
export function stalledLifts(sessions: Session[], start: ISODate, week: number): { compared: number; stalled: number } {
  const pairs = MAIN_LIFTS.flatMap(id => {
    const pts = weeklyE1(id, sessions, start, { skipAmrap: true })
    const best = (from: number, to: number) => Math.max(0, ...pts.filter(p => p.week >= from && p.week <= to).map(p => p.value))
    const now = best(week - 1, week), then = best(week - 5, week - 3)
    return now && then ? [now <= then * 1.005] : []
  })
  return { compared: pairs.length, stalled: pairs.filter(Boolean).length }
}

/** Pounds moved in a workout: both hands, both sides, and body weight on pull-ups. */
export const poundsIn = (s: Session) => s.entries.reduce((sum, e) => {
  const ex = exercise(e.exerciseId)
  if (ex.load === 'none' || e.scheme.unit !== 'reps') return sum
  const times = (ex.perHand ? 2 : 1) * (ex.per ? 2 : 1), extra = ex.load === 'added' ? s.bodyWeight : 0
  return sum + e.sets.reduce((a, q) => a + (q.done ? ((q.weight ?? 0) + extra) * (q.reps ?? 0) * times : 0), 0)
}, 0)

export interface YearSummary {
  lifts: number
  runs: number
  miles: number
  sets: number
  pounds: number
  maxes: { id: string; first: number; best: number }[]
}

export function yearSummary(sessions: Session[], start: ISODate): YearSummary {
  const end = weekStart(53, start)
  const s = sessions.filter(x => (x.performedOn >= start || (x.real && x.programStart === start)) && x.performedOn < end && x.finishedAt)
  const sets = s.flatMap(x => x.entries.flatMap(e => e.sets.filter(q => q.done)))
  return {
    lifts: s.filter(x => LIFT_DAYS.includes(x.kind)).length,
    runs: s.filter(x => !x.run?.cross && (x.run?.miles ?? 0) > 0).length,
    miles: s.reduce((a, x) => a + (x.run?.cross ? 0 : x.run?.miles ?? 0), 0),
    sets: sets.length,
    pounds: s.reduce((a, x) => a + poundsIn(x), 0),
    maxes: MAIN_LIFTS.flatMap(id => {
      const p = weeklyE1(id, sessions, start)
      return p.length ? [{ id, first: p[0].value, best: Math.max(...p.map(x => x.value)) }] : []
    }),
  }
}
