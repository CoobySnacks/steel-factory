import type { DayKind, ISODate, Maxes, Profile, Settings } from '../types'
import { exercise } from '../data/exercises'
import { SLOTS } from '../data/sessions'
import { addDays, dayName } from './calendar'
import { doneSets } from './progression'
import { CAREFUL, dateOf, estimateFor, finding, FOLLOWS, isUnknown, levelOf, numberFor, planDay, PULLUPS, recordsFor, unknownWeight, type Ctx, type PlannedItem } from './plan'
import { placeholderMaxes } from './weeks'

/** Setup and the Profile page: what was typed, whether it can be right, and what it does to the program. */

export type LiftKey = keyof Maxes
export const LIFTS: { id: LiftKey; name: string; tooBig: number }[] = [
  { id: 'squat', name: 'Back squat', tooBig: 2.75 }, { id: 'bench', name: 'Bench press', tooBig: 2 }, { id: 'press', name: 'Overhead press', tooBig: 1.25 },
]

// ---------- one lift ----------

/** What is typed for a lift. "max" = the most for one rep, "set" = a recent heavy set. Empty = I don't know. */
export interface LiftDraft { how: 'set' | 'max'; weight: number | null; reps: number | null }
export const NO_LIFT: LiftDraft = { how: 'set', weight: null, reps: null }
export const isEmpty = (d: LiftDraft) => d.weight == null && (d.how === 'max' || d.reps == null)

/** max = weight × (1 + reps ÷ 30) */
export const setToMax = (weight: number, reps: number) => weight * (1 + reps / 30)

export function liftError(d: LiftDraft): string | null {
  if (isEmpty(d)) return null
  if (d.weight == null) return 'Add the weight, or tap I don’t know.'
  if (d.weight <= 0) return 'The weight has to be more than zero.'
  if (d.how === 'max') return null
  if (d.reps == null) return 'Add the reps, or tap I don’t know.'
  return d.reps < 1 || d.reps > 10 || d.reps % 1 ? 'Reps have to be from 1 to 10. Pick a heavier set if you did more.' : null
}
/** The max a correct draft stands for. null = unknown. */
export const draftMax = (d: LiftDraft): number | null => (isEmpty(d) || liftError(d) ? null : d.how === 'max' ? d.weight! : setToMax(d.weight!, d.reps!))

/** Unusually high for this body weight: ask once more, never block. */
export const tooBig = (k: LiftKey, max: number, bodyWeight: number) => max > LIFTS.find(l => l.id === k)!.tooBig * bodyWeight

export const weightError = (n: number | null) => (n == null ? 'Add your body weight.' : n < 70 || n > 500 ? 'Body weight has to be from 70 to 500 lb.' : null)
export const fatError = (n: number | null) => (n != null && (n < 3 || n > 60) ? 'Body fat has to be from 3 to 60%.' : null)

// ---------- the whole setup ----------

export interface Draft {
  name: string
  bodyWeight: number | null
  bodyFat: number | null
  lifts: Record<LiftKey, LiftDraft>
  pullups: number | null
  runs: 'yes' | 'no' | 'unknown'
}
export const NEW_DRAFT: Draft = { name: '', bodyWeight: null, bodyFat: null, lifts: { squat: NO_LIFT, bench: NO_LIFT, press: NO_LIFT }, pullups: null, runs: 'unknown' }

/** What is wrong, by field. Empty = ready to go on. */
export function draftErrors(d: Draft): Partial<Record<LiftKey | 'name' | 'bodyWeight' | 'bodyFat', string>> {
  const all = { name: d.name.trim() ? null : 'Add your name.', bodyWeight: weightError(d.bodyWeight), bodyFat: fatError(d.bodyFat), squat: liftError(d.lifts.squat), bench: liftError(d.lifts.bench), press: liftError(d.lifts.press) }
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v))
}

/** The profile and pull-up setting a finished setup makes. */
export function fromDraft(d: Draft, startDate: ISODate): { profile: Profile; pullups: boolean } {
  const low = placeholderMaxes(d.bodyWeight!), maxes = { ...low }, sets: Profile['sets'] = {}, unknown: LiftKey[] = []
  for (const { id } of LIFTS) {
    const lift = d.lifts[id], max = draftMax(lift)
    if (max == null) { unknown.push(id); continue }
    maxes[id] = max
    if (lift.how === 'set') sets[id] = { weight: lift.weight!, reps: lift.reps! }
  }
  return {
    profile: {
      name: d.name.trim(), bodyWeight: d.bodyWeight!, startDate, maxes, sets, pullups: d.pullups,
      ...(unknown.length ? { discovery: { unknown } } : {}), ...(d.runs === 'yes' ? {} : { newRunner: true }),
    },
    pullups: (d.pullups ?? 0) >= PULLUPS,
  }
}

export interface FirstLift { id: string; name: string; item: PlannedItem; day: string; date: ISODate }
/** When a day of the week comes up first. Days of week 1 that were over before the sign-up come up in week 2. */
export function firstTime(kind: DayKind, ctx: Ctx, today: ISODate): { week: number; date: ISODate } {
  const date = dateOf(1, kind, ctx.profile.startDate)
  return date < today ? { week: 2, date: addDays(date, 7) } : { week: 1, date }
}
/** The first seven days' main lifts in order, for the last setup step, and how many other exercises there are of each sort. */
export function firstWeek(ctx: Ctx, today: ISODate): { main: FirstLift[]; known: number; toFind: number } {
  const all = (['A', 'B', 'C', 'tue', 'thu'] as const).flatMap(k => {
    const { week, date } = firstTime(k, ctx, today)
    return planDay(k, week, date, ctx, true).filter(i => !i.missingGear && exercise(i.exerciseId).load !== 'none').map(item => ({ id: item.exerciseId, name: exercise(item.exerciseId).name, item, day: dayName(date), date }))
  }).sort((a, b) => a.date.localeCompare(b.date))
  const others = all.filter(x => !x.item.scheme.main), found = (x: FirstLift) => !x.item.scheme.find
  return { main: all.filter(x => x.item.scheme.main), known: others.filter(found).length, toFind: others.filter(x => !found(x)).length }
}

// ---------- the Profile page ----------

/** Has the training said anything about this lift yet? Then its level is shown instead of what was typed. */
export const trained = (id: string, ctx: Ctx) => {
  const logged = recordsFor(id, ctx.sessions).filter(r => r.scheme.main && !r.pain && doneSets(r.sets).length)
  return logged.length > 0 && !unknownWeight(id, ctx)
}

export interface ShownLift { max: number | null; from: 'training' | 'typed' | 'unknown'; set?: { weight: number; reps: number } }
export function shownLift(k: LiftKey, ctx: Ctx): ShownLift {
  const id = FOLLOWS[k], { profile } = ctx
  if (trained(id, ctx)) return { max: levelOf(id, ctx).level, from: 'training' }
  if (profile.discovery?.unknown.includes(k) && unknownWeight(id, ctx)) return { max: null, from: 'unknown' }
  const edited = ctx.settings.levelEdits?.some(e => e.lift === id)
  return edited ? { max: levelOf(id, ctx).level / CAREFUL, from: 'typed' } : { max: profile.maxes[k], from: 'typed', set: profile.sets?.[k] }
}

export interface Change { profile: Profile; settings: Partial<Settings> }

/**
 * A number typed on the Profile page. A trained lift gets that number as its level from today on. An
 * untrained one starts from it as if it had been typed at setup, and stops looking for its weight.
 */
export function typeLift(k: LiftKey, max: number, set: { weight: number; reps: number } | undefined, ctx: Ctx, date: ISODate, at: number): Change {
  const id = FOLLOWS[k], { profile, settings } = ctx
  const { [k]: _, ...sets } = profile.sets ?? {}
  const unknown = profile.discovery?.unknown.filter(x => x !== k) ?? []
  const next: Profile = { ...profile, sets: set ? { ...sets, [k]: set } : sets }
  if (unknown.length) next.discovery = { ...profile.discovery, unknown }
  else delete next.discovery
  const levelEdits = [...(settings.levelEdits ?? [])], weightEdits = [...(settings.weightEdits ?? [])]
  if (trained(id, ctx)) return { profile: next, settings: { levelEdits: [...levelEdits, { lift: id, level: max, date, at }] } }

  next.maxes = { ...profile.maxes, [k]: max }
  const logged = (x: string) => recordsFor(x, ctx.sessions).some(r => doneSets(r.sets).length)
  if (logged(id) || levelEdits.some(e => e.lift === id)) levelEdits.push({ lift: id, level: max * CAREFUL, date, at })
  // What follows this lift and was still being looked for: a search that stopped halfway gives way to the estimate.
  const after: Ctx = { ...ctx, profile: next, settings: { ...settings, levelEdits } }
  const halfway = new Map(ctx.sessions.flatMap(s => s.entries).filter(e => e.scheme.find).map(e => [e.exerciseId, e]))
  for (const [x, entry] of halfway) {
    if (x === id || !isUnknown(x, profile) || isUnknown(x, next) || !logged(x) || !unknownWeight(x, ctx)) continue
    if (entry.scheme.main) levelEdits.push({ lift: x, level: levelOf(x, { ...after, sessions: ctx.sessions.filter(s => !s.entries.some(e => e.exerciseId === x)) }).level, date, at })
    else { const weight = estimateFor(exercise(x), SLOTS[entry.slotId], after); if (weight != null) weightEdits.push({ id: x, weight, date, at }) }
  }
  return { profile: next, settings: { levelEdits, weightEdits } }
}

/** Back to "I don't know", for a lift that has not been trained. */
export function forgetLift(k: LiftKey, ctx: Ctx): Change {
  const { [k]: _, ...sets } = ctx.profile.sets ?? {}
  const unknown = [...new Set([...(ctx.profile.discovery?.unknown ?? []), k])]
  return {
    profile: { ...ctx.profile, sets, maxes: { ...ctx.profile.maxes, [k]: placeholderMaxes(ctx.profile.bodyWeight)[k] }, discovery: { ...ctx.profile.discovery, unknown } },
    settings: { levelEdits: ctx.settings.levelEdits?.filter(e => e.lift !== FOLLOWS[k]) },
  }
}

/** Pull-ups in a row that a level stands for. */
export const pullupsAt = (level: number, bodyWeight: number) => Math.max(0, Math.round(30 * (level / bodyWeight - 1)))
export function typePullups(n: number | null, ctx: Ctx, date: ISODate, at: number): Change {
  const settings: Partial<Settings> = { pullups: (n ?? 0) >= PULLUPS }
  if (n != null && n >= PULLUPS && (trained('pull-up', ctx) || ctx.settings.levelEdits?.some(e => e.lift === 'pull-up'))) {
    settings.levelEdits = [...(ctx.settings.levelEdits ?? []), { lift: 'pull-up', level: ctx.bodyWeight * (1 + Math.min(n, 12) / 30), date, at }]
    return { profile: ctx.profile, settings } // its past sessions keep the starting point they had
  }
  return { profile: { ...ctx.profile, pullups: n }, settings }
}

// ---------- labels ----------

/** What a day card says about weights that are not known yet. */
export function findLabel(items: PlannedItem[], week: number): { full: boolean; text: string | null } {
  const weighted = items.filter(i => !i.missingGear && exercise(i.exerciseId).load !== 'none')
  const ramp = weighted.filter(i => i.scheme.find === 'ramp').length, check = weighted.filter(i => i.scheme.find === 'confirm').length
  const n = ramp || check
  return {
    full: week <= 2 && weighted.length > 0 && ramp + check === weighted.length,
    text: n ? `${n} ${n === 1 ? 'weight' : 'weights'} to ${ramp ? 'find' : 'check'} today` : null,
  }
}
export { finding, isUnknown, numberFor }
