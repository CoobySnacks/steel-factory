import type { BodyFatLog, ISODate, Session, WaistLog, WeighIn } from '../types'
import { exercise, MAIN_LIFTS } from '../data/exercises'
import { DAYS } from '../data/sessions'
import { diffDays, mondayOf, weekday } from './calendar'
import { recordsFor } from './plan'
import { bestE1rm, doneSets } from './progression'
import { fiveKs, runLog } from './runs'
import { avg7, poundsIn } from './stats'

/** The recap opens on December 15 and stays on the home screen through January. */
export const OPENS = '12-15'
const ENOUGH_WORKOUTS = 10

const worked = (s: Session) => !!s.finishedAt && (s.entries.some(e => e.sets.some(x => x.done)) || !!s.run?.miles || !!s.run?.rounds || !!s.run?.cross?.minutes)
const inYear = (sessions: Session[], year: number) => sessions.filter(s => s.performedOn.slice(0, 4) === String(year) && worked(s))

export const hasRecap = (year: number, today: ISODate, sessions: Session[]) => today >= `${year}-${OPENS}` && inYear(sessions, year).length >= ENOUGH_WORKOUTS

/** Which calendar year's recap to feature on the home screen today, if any. */
export function featuredYear(today: ISODate, sessions: Session[]): number | null {
  const y = +today.slice(0, 4), md = today.slice(5)
  const year = md >= OPENS ? y : md <= '01-31' ? y - 1 : null
  return year != null && hasRecap(year, today, sessions) ? year : null
}

/** Every year with a recap that is open, newest first. */
export const recapYears = (today: ISODate, sessions: Session[]) =>
  [...new Set(sessions.map(s => +s.performedOn.slice(0, 4)))].sort((a, b) => b - a).filter(y => hasRecap(y, today, sessions))

const localDay = (ms: number): ISODate => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Minutes for one workout. Filled in later, or left open for hours: use what the plan says it takes. */
export function minutesOf(s: Session): number {
  const clock = s.finishedAt ? (s.finishedAt - s.startedAt) / 60_000 : 0
  if (localDay(s.startedAt) === s.performedOn && clock >= 10 && clock <= 180) return clock
  const run = s.run?.cross ? s.run.cross.minutes ?? 0 : (s.run?.seconds ?? 0) / 60
  return s.entries.some(e => e.sets.some(x => x.done)) ? DAYS[s.kind].minutes ?? run : run
}

const THINGS: { one: string; many: string; lb: number }[] = [
  { one: 'grand piano', many: 'grand pianos', lb: 1_000 },
  { one: 'pickup truck', many: 'pickup trucks', lb: 5_000 },
  { one: 'African elephant', many: 'African elephants', lb: 12_000 },
  { one: 'school bus', many: 'school buses', lb: 25_000 },
  { one: 'empty Boeing 737', many: 'empty Boeing 737s', lb: 91_000 },
  { one: 'Statue of Liberty', many: 'Statues of Liberty', lb: 450_000 },
]
/** The biggest thing the total is worth at least two of. */
export function compare(pounds: number): string | null {
  const t = [...THINGS].reverse().find(x => pounds >= x.lb * 2) ?? THINGS.find(x => pounds >= x.lb)
  if (!t) return null
  const n = Math.round((pounds / t.lb) * 10) / 10
  return n === 1 ? `one ${t.one}` : `${n >= 10 ? Math.round(n) : n} ${t.many}`
}

export interface Peak { value: number; date: ISODate }
export interface Span { first: Peak; last: Peak; low: Peak; high: Peak }
const best = <T>(x: T[], f: (t: T) => number): T | null => (x.length ? x.reduce((a, b) => (f(b) > f(a) ? b : a)) : null)
const span = (p: Peak[]): Span | null => {
  if (!p.length) return null
  const s = [...p].sort((a, b) => a.date.localeCompare(b.date))
  return { first: s[0], last: s[s.length - 1], low: best(s, x => -x.value)!, high: best(s, x => x.value)! }
}

export interface LiftYear { id: string; first: Peak; best: Peak; gain: number }
export interface Recap {
  year: number
  workouts: number
  pounds: number
  sets: number
  reps: number
  minutes: number
  longest: { minutes: number; date: ISODate; name: string } | null
  biggestDay: Peak | null
  lifts: LiftYear[]
  heaviest: { id: string; weight: number; reps: number; date: ISODate } | null
  favorite: { id: string; sets: number } | null
  miles: number
  longestRun: Peak | null
  best5k: Peak | null
  first5k: Peak | null
  weight: Span | null
  waist: Span | null
  fat: Span | null
  streak: number
  weeksTrained: number
  topDay: { weekday: number; count: number } | null
  title: { name: string; line: string }
}
export interface RecapData { sessions: Session[]; weighins: WeighIn[]; waist: WaistLog[]; bodyFat: BodyFatLog[] }

/** Everything in the end-of-year recap, from this phone's log only. */
export function recap(year: number, { sessions, weighins, waist, bodyFat }: RecapData): Recap {
  const s = inYear(sessions, year).sort((a, b) => a.performedOn.localeCompare(b.performedOn))
  const mine = <T extends { date: ISODate }>(x: T[]) => x.filter(r => r.date.slice(0, 4) === String(year))

  const done = s.flatMap(x => x.entries.flatMap(e => doneSets(e.sets).map(q => ({ ...q, id: e.exerciseId, unit: e.scheme.unit, date: x.performedOn }))))
  const daily = s.map(x => ({ value: poundsIn(x), date: x.performedOn }))
  const timed = s.map(x => ({ minutes: minutesOf(x), date: x.performedOn, name: DAYS[x.kind].name }))
  const pounds = daily.reduce((a, d) => a + d.value, 0)

  const lifts = MAIN_LIFTS.flatMap((id): LiftYear[] => {
    const maxes = recordsFor(id, s).filter(r => !r.scheme.deload).flatMap(r => { const v = bestE1rm(r, exercise(id)); return v == null ? [] : [{ value: v, date: r.date }] })
    const sp = span(maxes)
    return sp ? [{ id, first: sp.first, best: sp.high, gain: sp.high.value - sp.first.value }] : []
  })
  const heaviest = best(done.filter(q => exercise(q.id).barbell && q.weight != null && q.reps > 0), q => q.weight! + q.reps / 1000)
  const counts = new Map<string, number>()
  for (const q of done) if (exercise(q.id).load !== 'none' && exercise(q.id).progresses) counts.set(q.id, (counts.get(q.id) ?? 0) + 1)
  const favorite = best([...counts], c => c[1])

  const runs = runLog(s).filter(r => !r.run.cross)
  const miles = runs.reduce((a, r) => a + (r.run.miles ?? 0), 0)
  const farthest = best(runs, r => r.run.miles ?? 0)
  const ks = span(fiveKs(s).map(k => ({ value: k.seconds, date: k.date })))

  // Body weight uses 7-day averages, so one salty dinner is never anyone's peak.
  const averages = mine(weighins).flatMap(w => { const v = avg7(weighins, w.date, 3); return v == null ? [] : [{ value: v, date: w.date }] })

  const weeks = [...new Set(s.map(x => mondayOf(x.performedOn)))].sort()
  let streak = 0, run = 0
  weeks.forEach((w, i) => { run = i && diffDays(w, weeks[i - 1]) === 7 ? run + 1 : 1; streak = Math.max(streak, run) })
  const byDay = Array.from({ length: 7 }, (_, d) => ({ weekday: d, count: s.filter(x => weekday(x.performedOn) === d).length }))

  return {
    year, workouts: s.length, pounds, sets: done.length, reps: done.filter(q => q.unit === 'reps').reduce((a, q) => a + q.reps, 0),
    minutes: timed.reduce((a, t) => a + t.minutes, 0), longest: best(timed, t => t.minutes),
    biggestDay: best(daily.filter(d => d.value > 0), d => d.value), lifts,
    heaviest: heaviest && { id: heaviest.id, weight: heaviest.weight!, reps: heaviest.reps, date: heaviest.date },
    favorite: favorite && { id: favorite[0], sets: favorite[1] },
    miles, longestRun: farthest?.run.miles ? { value: farthest.run.miles, date: farthest.date } : null,
    best5k: ks?.low ?? null, first5k: ks?.first ?? null,
    weight: span(averages),
    waist: span(mine(waist).map(w => ({ value: w.inches, date: w.date }))),
    fat: span(mine(bodyFat).map(w => ({ value: w.percent, date: w.date }))),
    streak, weeksTrained: weeks.length, topDay: best(byDay.filter(d => d.count), d => d.count),
    title: titleFor(pounds, streak, miles, best(lifts, l => l.gain / l.first.value), s.length),
  }
}

function titleFor(pounds: number, streak: number, miles: number, top: LiftYear | null, workouts: number) {
  if (streak >= 40) return { name: 'The Eternal Flame', line: `${streak} weeks in a row. The furnace never went out.` }
  const pct = top ? Math.round((top.gain / top.first.value) * 100) : 0
  if (top && pct >= 20) return { name: 'The Blast Furnace', line: `Your ${exercise(top.id).name.toLowerCase()} max climbed ${pct}%.` }
  if (miles >= 400) return { name: 'The Iron Horse', line: `${Math.round(miles)} miles, and you lifted too.` }
  if (pounds >= 1_000_000) return { name: 'The Million-Pound Mill', line: 'Seven figures of iron moved.' }
  return { name: 'The Apprentice Smith', line: `${workouts} workouts in the books. The metal is warm.` }
}
