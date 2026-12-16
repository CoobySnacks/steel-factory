import type { ISODate } from '../types'
import { HOLIDAY_WEEKS } from '../data/program'
import { DAYS, LIFT_DAYS } from '../data/sessions'
import { exercise, namesOf } from '../data/exercises'
import { addDays, blockOf, phaseOf, weekOf, weekStart } from './calendar'
import { foundWeight } from './find'
import { doneSets } from './progression'
import { byTime, isUnknown, levelOf, limitFor, pickExercise, recordsFor, stepFor, unknownWeight, weekMode, type Ctx } from './plan'
import type { LevelPoint } from './levels'

/** Every ★ exercise that was done in this span of days, with what happened to its level. */
function starPoints(ctx: Ctx, from: ISODate, to: ISODate): { id: string; points: LevelPoint[] }[] {
  const ids = new Set(ctx.sessions.filter(s => s.performedOn >= from && s.performedOn <= to).flatMap(s => s.entries.filter(e => e.scheme.main).map(e => e.exerciseId)))
  return [...ids].map(id => ({ id, points: levelOf(id, ctx).history.filter(p => p.date >= from && p.date <= to) }))
}
const painDays = (ctx: Ctx, from: ISODate, to: ISODate) => ctx.sessions.filter(s => s.performedOn >= from && s.performedOn <= to && s.entries.some(e => e.pain)).length

export interface WeekOffer { kind: 'early' | 'scheduled'; week: number; monday: ISODate; reason: string }

/**
 * Early deload: offered on the Sunday after a rough week, and still there until the next week's first lift.
 * Scheduled deload: a choice of a maintenance week, when the lifts are still climbing.
 */
export function weekOffer(ctx: Ctx, today: ISODate): WeekOffer | null {
  const start = ctx.profile.startDate, week = weekOf(today, start)
  const open = (w: number) => {
    const monday = weekStart(w, start)
    return w >= 1 && w <= 52 && !ctx.settings.weeks?.[monday] && !ctx.sessions.some(s => s.programStart === start && s.week === w && LIFT_DAYS.includes(s.kind))
  }
  if (week >= 1 && week <= 52 && phaseOf(week).deload && open(week)) {
    const from = weekStart(week - 2, start), to = addDays(weekStart(week, start), -1)
    const up = starPoints(ctx, from, to).filter(l => l.points.some(p => p.what === 'up')).length
    if (up >= 4 && !painDays(ctx, from, to)) return { kind: 'scheduled', week, monday: weekStart(week, start), reason: `${up} of your main lifts went up in the last two weeks and nothing hurt.` }
  }
  const sunday = today === addDays(weekStart(week, start), 6)
  for (const w of sunday ? [week + 1, week] : [week]) {
    if (w < 2 || !open(w) || phaseOf(w).deload || HOLIDAY_WEEKS.includes(w) || weekMode(w - 1, ctx) !== 'normal') continue
    const from = weekStart(w - 1, start), to = addDays(from, 6)
    const missed = starPoints(ctx, from, to).filter(l => l.points.some(p => p.what === 'miss' || p.what === 'down'))
    const pain = painDays(ctx, from, to)
    const when = w === week ? 'last week' : 'this week'
    if (missed.length >= 2) return { kind: 'early', week: w, monday: weekStart(w, start), reason: `${namesOf(missed.map(l => l.id))} fell short ${when}.` }
    if (pain >= 2) return { kind: 'early', week: w, monday: weekStart(w, start), reason: `You stopped for pain in ${pain} workouts ${when}.` }
  }
  return null
}

/** Spring cut: ★ lifts that came down after two misses in a row, in the last week. */
export function droppedLifts(ctx: Ctx, today: ISODate): string[] {
  const week = weekOf(today, ctx.profile.startDate)
  if (week < 1 || week > 52 || blockOf(week).id !== 'spring') return []
  return starPoints(ctx, addDays(today, -6), today).filter(l => l.points.some(p => p.what === 'down')).map(l => l.id)
}

// ---------- graduating from discovery ----------

/** Time for the baseline report: week 2 is over, or every lifting day has been done twice. */
export function readyToStart(ctx: Ctx, today: ISODate): boolean {
  const { discovery, startDate } = ctx.profile
  if (!discovery?.unknown.length || discovery.done) return false
  if (weekOf(today, startDate) >= 3) return baseline(ctx).some(r => r.weight != null) // nothing found yet means nothing to show
  return LIFT_DAYS.every(k => ctx.sessions.filter(s => s.programStart === startDate && s.kind === k && s.finishedAt && s.week >= 1 && s.week <= 2).length >= 2)
}

export interface BaselineRow { id: string; name: string; main: boolean; weight: number | null; level: number | null }

/** Every exercise of the normal week that had to be found, with what discovery found. null = still looking. */
export function baseline(ctx: Ctx): BaselineRow[] {
  const seen = new Set<string>()
  return (['A', 'B', 'C', 'tue', 'thu'] as const).flatMap(k => DAYS[k].slots).flatMap(slot => {
    const pick = pickExercise(slot, ctx), ex = exercise(pick.exerciseId)
    if (pick.missingGear || ex.load === 'none' || seen.has(ex.id) || !isUnknown(ex.id, ctx.profile)) return []
    seen.add(ex.id)
    const main = slot.scheme === 'phase'
    if (unknownWeight(ex.id, ctx)) return [{ id: ex.id, name: ex.name, main, weight: null, level: null }]
    const records = recordsFor(ex.id, [...ctx.sessions].sort(byTime)).filter(r => doneSets(r.sets).length)
    const edit = ctx.settings.weightEdits?.filter(e => e.id === ex.id).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).pop()
    const last = records[records.length - 1]
    const weight = edit?.weight ?? foundWeight(records, ex, stepFor(ex, ctx.settings), limitFor(ex, ctx.settings)?.at).weight ?? (last ? Math.max(...doneSets(last.sets).map(s => s.weight ?? 0)) : null)
    return [{ id: ex.id, name: ex.name, main, weight, level: main ? levelOf(ex.id, ctx).level : null }]
  })
}

/** For a lift answered with "I don't know". These stand in until it is found, and are kept low on purpose. */
export const placeholderMaxes = (bodyWeight: number) => {
  const r = (k: number, min: number) => Math.round(Math.max(min, k * bodyWeight) * 1.4)
  return { squat: r(0.35, 45), bench: r(0.3, 45), press: r(0, 45) }
}
