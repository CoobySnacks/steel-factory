import type { ISODate, Move, Scheme, SetLog } from '../types'
import type { Exercise } from '../data/exercises'
import { diffDays, shortDate } from './calendar'
import { foundWeight } from './find'
import { sessionMax } from './levels'

/** One exercise on one past day, as logged. */
export interface LiftRecord {
  date: ISODate
  scheme: Scheme
  sets: SetLog[]
  bodyWeight: number
  pain?: boolean
  /** What the app asked for. */
  target?: number | null
  /** When it was started, to order things on the same day. */
  at?: number
  /** Done before the program year began. */
  practice?: boolean
  /** Logged since strength levels exist. */
  tracked?: boolean
}

export interface Target {
  /** lb on the bar / per hand / added. null = body weight only. */
  weight: number | null
  move: Move
  why: string
  /** The last normal session, for "beat 8, 7, 6". */
  last: { date: ISODate; weight: number | null; reps: number[] } | null
}

export const roundDown = (x: number, to: number) => Math.floor((x + 1e-6) / to) * to
export const roundDown5 = (x: number) => roundDown(x, 5)
export const e1rm = (weight: number, reps: number) => weight * (1 + reps / 30)
export const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
export const lb = (n: number) => `${num(n)} lb`
const joinReps = (reps: number[]) => reps.join(', ')

interface DoneSet { weight: number | null; reps: number; rir?: number }
export const doneSets = (sets: SetLog[]): DoneSet[] =>
  sets.filter(s => s.done && s.reps != null).map(s => ({ weight: s.weight, reps: s.reps!, rir: s.rir }))

/** Best estimated max in one record. ★ lifts count reps left. Elsewhere, sets over 12 reps don't count. */
export function bestE1rm(rec: LiftRecord, ex: Exercise): number | null {
  if (ex.load === 'none' || rec.scheme.unit !== 'reps') return null
  if (rec.scheme.main) return sessionMax(rec, ex)
  const extra = ex.load === 'added' ? rec.bodyWeight : 0
  const vals = doneSets(rec.sets)
    .filter(s => s.reps > 0 && s.reps <= 12 && s.weight != null && s.weight + extra > 0)
    .map(s => e1rm(s.weight! + extra, s.reps))
  return vals.length ? Math.max(...vals) : null
}

/** The weight a session was really done at: the heaviest weight that stayed in the rep range. */
export function workingWeight(sets: DoneSet[], lo: number): number | null {
  const first = sets[0]
  if (!first || first.weight == null) return null
  if (first.reps < lo) return first.weight
  return Math.max(...sets.filter(s => s.reps >= lo).map(s => s.weight ?? 0))
}

interface Judged { next: number | null; move: Move; why: string; worked: number | null; strikes: number; lo: number; clean: number }

// ---------- light lifts, where one step is a big jump ----------

/** The next weight is more than 10% heavier: two extra reps on every set come first. */
const bigJump = (from: number, step: number) => from > 0 && step / from > 0.1 + 1e-9
/** Over 15% (10 to 15 lb on a lateral raise), fewer reps than the range are fine right after it. */
const hugeJump = (from: number, step: number) => from > 0 && step / from > 0.15
const floorAfterJump = (lo: number) => Math.ceil(lo * 0.6)
const light = (scheme: Scheme, ex: Exercise) => !scheme.main && ex.progresses && ex.load === 'weight' && scheme.unit === 'reps'

/** Fewest first-set reps that still count as holding this weight. */
const lowest = (weight: number | null, scheme: Scheme, ex: Exercise, step: number) =>
  weight != null && light(scheme, ex) && hugeJump(weight - step, step) ? floorAfterJump(scheme.lo) : scheme.lo

/** Reps needed on every set before going up. */
export const repsToGoUp = (weight: number, scheme: Scheme, ex: Exercise, step: number) => scheme.hi + (light(scheme, ex) && bigJump(weight, step) ? 2 : 0)

/** Accessories: what one normal session does to the next weight. */
export function judge(rec: LiftRecord, ex: Exercise, step: number, before: Judged | null): Judged {
  const { scheme } = rec
  const all = doneSets(rec.sets), weighed = all.filter(s => s.weight != null)
  const sets = weighed.length ? weighed : all // a set saved without its weight says nothing about the weight
  const reps = sets.map(s => s.reps)
  const lo = lowest(sets[0].weight, scheme, ex, step)
  const worked = workingWeight(sets, lo)
  const base = { worked, strikes: 0, lo: scheme.lo, clean: 0 }
  const atWeight = sets.filter(s => worked == null || (s.weight ?? 0) >= worked)
  const every = (n: number) => atWeight.length >= scheme.sets && atWeight.every(s => s.reps >= n)
  const top = worked == null ? scheme.hi : repsToGoUp(worked, scheme, ex, step)
  const allTop = every(top)
  const missed = () => (before && before.worked === worked && before.lo === scheme.lo ? before.strikes : 0) + 1

  if (!ex.progresses) {
    const unit = scheme.unit === 'sec' ? 'seconds' : scheme.unit === 'yd' ? 'yards' : scheme.unit
    if (worked == null) return { ...base, next: null, move: 'bodyweight', why: allTop && ex.harder ? `Every set hit ${scheme.hi} last time. ${ex.harder}` : `Last time: ${joinReps(reps)} ${unit}.` }
    if (!ex.steady) return { ...base, next: worked, move: 'hold', why: 'Same as last time. Go up when it feels easy.' }
    if (allTop) {
      const clean = (before?.worked === worked ? before.clean : 0) + 1
      return clean >= ex.steady
        ? { ...base, clean, next: worked + step, move: 'up', why: `Up ${lb(step)}. ${ex.steady} clean sessions in a row.` }
        : { ...base, clean, next: worked, move: 'same', why: `Same weight. ${clean} of ${ex.steady} clean sessions before it goes up.` }
    }
    const strikes = sets[0].reps < scheme.lo ? missed() : 0
    return strikes >= 2
      ? { ...base, next: Math.max(step, worked - step), move: 'down', why: `Down ${lb(step)}. Two sessions in a row under ${scheme.lo} ${unit}.` }
      : { ...base, strikes, next: worked, move: 'same', why: `Same weight. Get every set to ${scheme.hi} ${unit}.` }
  }
  if (worked == null) {
    return { ...base, next: null, move: 'bodyweight', why: allTop ? `Every set hit ${scheme.hi} last time. Add a rep or slow them down.` : `Beat ${joinReps(reps)}.` }
  }
  if (allTop) {
    const double = (sets[sets.length - 1].rir ?? 0) >= 3 && !bigJump(worked, step)
    return double
      ? { ...base, next: worked + 2 * step, move: 'up2', why: `Up ${lb(2 * step)}, two steps. Every set hit ${top} with 3 or more left.` }
      : { ...base, next: worked + step, move: 'up', why: `Up ${lb(step)}. Every set hit ${top} last time.${light(scheme, ex) && hugeJump(worked, step) ? ` It is a big jump, so ${floorAfterJump(scheme.lo)} reps is fine to start.` : ''}` }
  }
  if (top > scheme.hi && every(scheme.hi)) return { ...base, next: worked, move: 'same', why: `Get ${top} on every set, then move to ${lb(worked + step)}.` }
  if (every(scheme.lo) && rec.target != null && worked > rec.target) return { ...base, next: worked, move: 'same', why: `${lb(worked)} is your working weight now. Beat ${joinReps(reps)}.` }
  // Heavier than asked, and it did not hold for every set: back to what was asked.
  if (rec.target && worked > rec.target && sets.some(s => s.reps < lo)) return { ...base, worked: rec.target, next: rec.target, move: 'down', why: `Back to ${lb(rec.target)}. Not every set reached ${lo} at ${lb(worked)}.` }
  if (sets[0].reps >= lo) return { ...base, next: worked, move: 'same', why: `Same weight. Beat ${joinReps(reps)}.` }

  const strikes = missed()
  if (strikes < 2) return { ...base, next: worked, strikes, move: 'same', why: `Same weight once more. Get ${lo} on the first set.` }
  if (ex.noPlates && worked === 0) return { ...base, next: 0, move: 'same', why: `No plates. Build back to ${scheme.lo} on the first set.` }
  if (ex.load === 'added' && worked === 0) return { ...base, next: 0, move: 'same', why: `Body weight only. Build back to ${scheme.lo} on the first set.` }
  const pct = scheme.cut ? 5 : 10
  const dropped = roundDown5(worked * (1 - pct / 100))
  return {
    ...base, next: ex.load === 'added' ? dropped : Math.max(ex.noPlates ? 0 : 5, dropped), move: 'down',
    why: `Down ${pct}%. Two sessions in a row under ${lo} at ${lb(worked)}.`,
  }
}

/** New rep range: the weight that fits it, from an estimated max. */
export function weightForRange(max: number, lo: number, rir: [number, number] | null, ex: Exercise, bodyWeight: number): number {
  const total = max / (1 + (lo + (rir ? rir[1] : 0)) / 30)
  return ex.load === 'added' ? Math.max(0, roundDown5(total - bodyWeight)) : Math.max(ex.noPlates ? 0 : 5, roundDown5(total))
}

export interface Limit { at: number; why: string }

export interface TargetInput {
  ex: Exercise
  scheme: Scheme
  date: ISODate
  /** Oldest first. */
  records: LiftRecord[]
  estimate: number | null
  step: number
  bodyWeight: number
  /** A ceiling, such as the Romanian deadlift cap or the top of a weight stack. */
  cap?: Limit
  /** Looking at a future week: days not yet lived are not time away. */
  preview?: boolean
  /** A working weight typed in by hand. It holds until the next session. */
  edit?: { weight: number; date: ISODate; at: number }
}

/** What to load on everything without a ★, and why. Recalculated from the log every time. */
export function targetFor({ ex, scheme, date, records, estimate, step, bodyWeight, cap, preview, edit }: TargetInput): Target {
  const logged = records.filter(r => doneSets(r.sets).length > 0)
  const normal = logged.filter(r => !r.scheme.deload && !r.pain)
  const floor = (w: number) => Math.max(ex.load === 'added' || ex.noPlates ? 0 : 5, w)
  const capIt = (t: Target): Target =>
    cap != null && t.weight != null && t.weight > cap.at ? { ...t, weight: cap.at, move: 'hold', why: cap.why } : t

  const newest = normal[normal.length - 1]
  if (edit && (!newest || edit.date > newest.date || (edit.date === newest.date && edit.at >= (newest.at ?? 0)))) {
    return capIt({ weight: edit.weight, move: 'same', why: `Set by you on ${shortDate(edit.date)}.`, last: newest ? { date: newest.date, weight: edit.weight, reps: doneSets(newest.sets).map(x => x.reps) } : null })
  }

  // First time: an estimate. Deloads and painful sessions don't replace it.
  if (!normal.length) {
    if (ex.load === 'none') return { weight: null, move: 'bodyweight', why: scheme.unit === 'rounds' ? 'Go hard on every round.' : 'Body weight. Stop while your form is still clean.', last: null }
    const est = estimate ?? 0
    return capIt({
      weight: est,
      move: 'estimate', why: ex.progresses ? `Estimate. Change it so the last set leaves ${scheme.rir ? (scheme.rir[0] === scheme.rir[1] ? scheme.rir[0] : `${scheme.rir[0]}–${scheme.rir[1]}`) : 'about 2'} reps.` : 'Estimate. Change it so every set stays clean and steady.', last: null,
    })
  }

  // Discovery hands over a weight. Everything after it follows the normal rules.
  let from = normal.length
  while (from > 0 && !normal[from - 1].scheme.find) from--
  let state: Judged | null = null
  if (from > 0) {
    const f = foundWeight(normal.slice(0, from), ex, step, cap?.at)
    const w = f.weight ?? f.from
    state = { next: w, worked: w, move: 'same', why: f.weight != null ? 'The weight you found. Fill the rep range from here.' : 'Where your search stopped last time.', strikes: 0, lo: scheme.lo, clean: 0 }
  }
  for (const r of normal.slice(from)) state = judge(r, ex, step, state)
  const s = state!
  const lastRec = normal[normal.length - 1]
  const last = { date: lastRec.date, weight: s.worked, reps: doneSets(lastRec.sets).map(x => x.reps) }
  if (s.next == null || s.worked == null) return { weight: null, move: 'bodyweight', why: s.why, last }

  if (scheme.deload) return capIt({ weight: s.worked, move: 'deload', why: scheme.maintain ? 'Maintenance week: usual weight, two sets, stop 3–4 reps short.' : 'Deload: usual weight, stop 3–4 reps short.', last })

  let t: Target = { weight: s.next, move: s.move, why: s.why, last }

  if (ex.progresses && (lastRec.scheme.lo !== scheme.lo || lastRec.scheme.hi !== scheme.hi)) {
    const withMax = normal.flatMap(r => { const max = bestE1rm(r, ex); return max == null ? [] : [{ date: r.date, max }] })
    const recent = withMax.filter(r => diffDays(date, r.date) <= 21)
    const latest = withMax[withMax.length - 1]
    // Nothing in three weeks: use the newest three-week stretch there is (the time-away rule then trims it).
    const pool = recent.length ? recent : latest ? withMax.filter(r => diffDays(latest.date, r.date) <= 21) : []
    // Only sets over 12 reps so far: same formula on the last session.
    const max = pool.length ? Math.max(...pool.map(r => r.max)) : e1rm(s.worked + (ex.load === 'added' ? bodyWeight : 0), Math.max(...last.reps))
    t = { weight: weightForRange(max, scheme.lo, scheme.rir, ex, bodyWeight), move: 'range', why: `New rep range. Set from your ${Math.round(max)} lb estimated max.`, last }
  }

  // Practice before the year is never time away.
  const newestDone = logged[logged.length - 1], away = newestDone.practice ? 0 : diffDays(date, newestDone.date)
  if (!preview && away >= 10 && ex.progresses) {
    const pct = away >= 21 ? 80 : 90
    t = { ...t, weight: floor(roundDown5(t.weight! * (pct / 100))), move: 'away', why: `${away} days since you last did this. Starting at ${pct}%.` }
  }
  return capIt(t)
}
