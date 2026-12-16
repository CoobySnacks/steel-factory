import { HOLIDAY_WEEKS } from '../data/program'
import type { DayKind, ISODate, Profile, RunLog, RunPlan, Session, Settings } from '../types'
import { INTERVALS, runsForWeek } from '../data/runs'
import { addDays, blockOf, weekday, weekOf } from './calendar'
import { byTime, type Ctx } from './plan'

/** Logged anything real: miles, interval rounds, or cross-training minutes. */
export const runDone = (r: RunLog | null | undefined): boolean =>
  !!r && (r.cross ? (r.cross.minutes ?? 0) > 0 : (r.miles ?? 0) > 0 || (r.rounds ?? 0) > 0 || (!!r.plan.minutes && (r.seconds ?? 0) > 0))

const runsDoneInWeek = (week: number, start: ISODate, sessions: Session[]) =>
  sessions.filter(s => s.programStart === start && s.week === week && runDone(s.run)).length

/**
 * Which week of the run plan to follow. In the Winter build only, a finished week with fewer than
 * two runs is repeated. Week 13 is always the deload and 5K check. Lifting never shifts.
 */
export function runWeekFor(week: number, start: ISODate, sessions: Session[], today: ISODate): number {
  if (week < 2 || week > 12) return Math.max(1, week)
  const current = weekOf(today, start)
  let planWeek = 1
  for (let w = 1; w < week; w++) if (w >= current || runsDoneInWeek(w, start, sessions) >= 2) planWeek++
  return planWeek
}

const BIKE: RunPlan = { type: 'easy', miles: null, bike: true, label: '25–30 min easy bike' }

const FIND_RUN: RunPlan = { type: 'easy', miles: null, minutes: 20, label: '20 min easy' }
/** Miles an experienced runner covers in 20 easy minutes. The plan's distances are written for that. */
const REFERENCE = 1.7
/** Used when someone new has not logged a single discovery run. */
const NO_RUNS = 0.75

/** How much of the plan's distances someone new runs, from what they covered in 20 minutes. */
export function runScale(sessions: Session[]): number {
  const covered = sessions.flatMap(({ run: r }) => (r?.plan.minutes && !r.cross && r.miles && r.seconds ? [(r.miles / r.seconds) * 1200] : []))
  if (!covered.length) return NO_RUNS
  return Math.min(1.25, Math.max(0.5, covered.reduce((a, b) => a + b, 0) / covered.length / REFERENCE))
}

const quarter = (x: number) => Math.max(0.25, Math.round(x * 4) / 4)
/** Distances follow the scale. Intervals keep their times, and a 5K is always 3.1 miles. */
export function scaleRun(p: RunPlan, k: number): RunPlan {
  if (p.miles == null || p.type === '5k' || k === 1) return p
  const miles = quarter(p.miles * k), max = p.milesMax && quarter(p.milesMax * k)
  const { milesMax: _, ...rest } = p
  return { ...rest, miles, ...(max && max > miles ? { milesMax: max } : {}), label: `${miles}${max && max > miles ? `–${max}` : ''} mi${p.type === 'easy' ? ' easy' : ''}` }
}

/** newcomer = someone who can't run 1.5 miles yet, or doesn't know. */
export function runFor(kind: DayKind, week: number, start: ISODate, sessions: Session[], today: ISODate, newcomer = false, bike = false): RunPlan | null {
  if (kind !== 'tue' && kind !== 'thu' && kind !== 'sat') return null
  if (bike && kind === 'thu') return runsForWeek(week).thu.optional ? { ...BIKE, optional: true } : BIKE
  if (newcomer && week <= 2) return FIND_RUN
  const plan = runsForWeek(blockOf(week).id === 'winter' ? runWeekFor(week, start, sessions, today) : week)[kind]
  return newcomer ? scaleRun(plan, runScale(sessions)) : plan
}

const mph = (r: RunLog) => (r.miles && r.seconds ? r.miles / (r.seconds / 3600) : null)
const r1 = (x: number) => Math.round(x * 10) / 10

export interface Speeds { easy: [number, number]; fast: [number, number]; hard: [number, number]; measured: boolean }

/** Four-minute rounds are run a little slower than an all-out mile. */
const HARD_SHARE = 0.94

/**
 * Easy = median of the last four easy runs, as a treadmill speed. Fast and hard are built on it.
 * A fastest mile, if there is one, is the ceiling. Running a faster mile raises it.
 */
export function speeds(sessions: Session[], mileSec?: number | null): Speeds {
  const runs = [...sessions].sort(byTime).flatMap(s => (s.run && !s.run.cross ? [s.run] : []))
  const last = runs.filter(r => r.plan.type === 'easy').flatMap(r => mph(r) ?? []).slice(-4).sort((a, b) => a - b)
  const n = last.length
  const median = n % 2 ? last[(n - 1) / 2] : n ? (last[n / 2 - 1] + last[n / 2]) / 2 : null
  const easy: [number, number] = median ? [r1(median), r1(median)] : [5, 5.5]
  let adj = 0 // stays between 1.0 under and 0.5 over, so hard never passes fast
  for (const r of runs) {
    const def = r.plan.interval ? INTERVALS[r.plan.interval] : null
    if (def?.effort !== 'hard' || r.rounds == null) continue
    if (r.rounds < def.rounds) adj = Math.max(-1, adj - 0.2)
    else if (r.feel === 'easy' || r.feel === 'okay') adj = Math.min(0.5, adj + 0.1)
  }
  const mile = mileSec ? Math.max(3600 / mileSec, ...runs.flatMap(r => ((r.miles ?? 0) >= 1 ? mph(r) ?? [] : []))) : Infinity
  const plus = (x: number, top: number): [number, number] => [r1(Math.min(easy[0] + x, top)), r1(Math.min(easy[1] + x, top))]
  return { easy, fast: plus(2, mile), hard: plus(1.5 + adj, mile * HARD_SHARE), measured: n > 0 }
}

export const mphText = ([a, b]: [number, number]) => (a === b ? `${a.toFixed(1)} mph` : `${a.toFixed(1)}–${b.toFixed(1)} mph`)

export const timeText = (sec: number) => {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}
export const paceText = (speed: number) => `${timeText(3600 / speed)} per mile`

export interface LoggedRun { date: ISODate; run: RunLog; sessionId: ISODate }
export const runLog = (sessions: Session[]): LoggedRun[] =>
  [...sessions].sort(byTime).filter(s => runDone(s.run)).map(s => ({ date: s.performedOn, run: s.run!, sessionId: s.id }))

/** 5K efforts with a time. A run a little over or under is scaled to 3.1 miles. */
export const fiveKs = (sessions: Session[]) =>
  runLog(sessions)
    .filter(({ run: r }) => r.plan.type === '5k' && !r.cross && r.seconds && (r.miles ?? 0) >= 3)
    .map(({ date, run: r }) => ({ date, seconds: (r.seconds! / r.miles!) * 3.1 }))

export function weeklyMiles(sessions: Session[], start: ISODate) {
  const m = new Map<number, number>()
  for (const { date, run } of runLog(sessions)) {
    const w = weekOf(date, start)
    if (w >= 1 && w <= 52 && run.miles && !run.cross) m.set(w, (m.get(w) ?? 0) + run.miles)
  }
  return [...m].map(([week, value]) => ({ week, value })).sort((a, b) => a.week - b.week)
}

// ---------- Thursday: run or bike ----------

/** A switch made for the fall ends with the fall. One made in Settings stays. */
export function thursdayMode(week: number, { profile, settings }: { profile: Profile; settings: Settings }): 'run' | 'bike' {
  const t = settings.thursday
  if (!t) return 'run'
  if (t.by === 'fall') return t.year === profile.startDate && week >= 1 && blockOf(week).id === 'fall' ? t.mode : 'run'
  return t.mode
}

/** Asked once, when the Fall build starts. */
export const askAboutBike = (week: number, ctx: Ctx) =>
  week >= 36 && week <= 39 && ctx.settings.fallAsked !== ctx.profile.startDate && thursdayMode(week, ctx) === 'run'

/** The run for a day, with everything this person has chosen. */
export const runOn = (kind: DayKind, week: number, ctx: Ctx, today: ISODate) =>
  runFor(kind, week, ctx.profile.startDate, ctx.sessions, today, !!ctx.profile.newRunner, thursdayMode(week, ctx) === 'bike')

/** Squats and deadlifts the day before a run that needs fresh legs. */
export function legsBeforeRun(kind: DayKind, date: ISODate, ctx: Ctx): 'intervals' | 'run' | null {
  if (kind !== 'B' && kind !== 'C') return null
  if (HOLIDAY_WEEKS.includes(weekOf(date, ctx.profile.startDate))) return null // both holiday lifts have squats
  const day = addDays(date, 1), start = ctx.profile.startDate, week = weekOf(day, start)
  if (weekday(day) !== 1) return null
  return runOn('tue', week, ctx, date)?.type === 'interval' ? 'intervals' : 'run'
}
