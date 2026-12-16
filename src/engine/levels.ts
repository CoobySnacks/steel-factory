import type { ISODate, Scheme, SetLog } from '../types'
import type { Exercise } from '../data/exercises'
import { diffDays, shortDate } from './calendar'
import { doneSets, lb, roundDown, type LiftRecord, type Limit, type Target } from './progression'

/**
 * Strength levels for the ★ lifts. A level is the running estimate of a one-rep max. It is never
 * stored: it is worked out by replaying the log in date order, so a corrected old set corrects
 * everything after it.
 */

/** Ratings far from failure are the least reliable, so 4+ counts as 3. */
export const MAX_CREDIT = 3
/** Sets longer than this never change a level. */
export const MAX_REPS = 10
/** One session can raise a level by this much at most. */
const MAX_RAISE = 1.2
/** A bigger raise than this gets checked with a plus set. */
const CONFIRM = 1.1
const EPS = 1e-6

/** e1RM = weight × (1 + (reps + credit) ÷ 30) */
export const setMax = (weight: number, reps: number, left: number) => weight * (1 + (reps + Math.min(left, MAX_CREDIT)) / 30)

/** What the level is divided by to get the weight: bottom of the range plus the upper reps left. */
export const divisor = (s: Scheme) => 1 + (s.lo + (s.rir?.[1] ?? 0)) / 30
const extra = (ex: Exercise, bodyWeight: number) => (ex.load === 'added' ? bodyWeight : 0)
const plain = (total: number, ex: Exercise, bodyWeight: number, round: number) =>
  ex.load === 'added' ? Math.max(0, roundDown(total - bodyWeight, round)) : Math.max(ex.noPlates ? 0 : round, roundDown(total, round))

/** round down to 5 lb ( level ÷ (1 + (bottom of range + upper reps left) ÷ 30) ) */
export const weightAt = (level: number, scheme: Scheme, ex: Exercise, bodyWeight: number, round = 5) => plain(level / divisor(scheme), ex, bodyWeight, round)

/** Reps left for each finished set: the rating, or what a missing rating is taken to mean. */
export function repsLeft(sets: SetLog[], scheme: Scheme): number[] {
  const done = doneSets(sets)
  const inRange = done.every(s => s.reps >= scheme.lo)
  return done.map((s, i) => {
    if (s.rir != null) return s.rir
    if (!inRange) return 0
    // An unrated plus set was taken to one short of failure: that is what the card asks for.
    if ((scheme.plus || scheme.amrap) && i === done.length - 1 && done.length >= scheme.sets) return 1
    return scheme.rir?.[1] ?? 0
  })
}

/** A session's result for a lift: the best estimate among its finished sets of 10 reps or fewer. */
export function sessionMax(r: Pick<LiftRecord, 'sets' | 'scheme' | 'bodyWeight'>, ex: Exercise): number | null {
  if (ex.load === 'none' || r.scheme.unit !== 'reps') return null
  const left = repsLeft(r.sets, r.scheme), add = extra(ex, r.bodyWeight)
  const v = doneSets(r.sets).flatMap((s, i) => {
    const w = (s.weight ?? (ex.load === 'added' ? 0 : NaN)) + add
    return s.reps > 0 && s.reps <= MAX_REPS && w > 0 ? [setMax(w, s.reps, left[i])] : []
  })
  return v.length ? Math.max(...v) : null
}

export interface LevelEdit { level: number; date: ISODate; at: number }
export interface LevelPoint {
  date: ISODate
  from: number
  level: number
  what: 'up' | 'down' | 'miss' | 'same' | 'edit' | 'find'
}
export interface Level {
  level: number
  /** Every session and edit, in order. */
  history: LevelPoint[]
  /** The next session ends with as many clean reps as possible, to check a jump. */
  plus: boolean
  misses: number
  /** A weight handled well is never taken back, for this range or an easier one. */
  hold: { weight: number; div: number; /** Every set hit the top of the range: at least one step more. */ up?: number } | null
  /** After one miss: the same weight once more. */
  repeat: { weight: number; div: number } | null
  last: { date: ISODate; weight: number | null; reps: number[]; scheme: Scheme } | null
  /** Last day the lift was done at all, deloads included. Practice before the year is never time away. */
  lastDay: ISODate | null
}

export interface ReplayInput {
  ex: Exercise
  /** This lift's ★ entries, oldest first. */
  records: LiftRecord[]
  edits: LevelEdit[]
  /** Starting level when nothing was logged before levels existed. */
  seed: number
}

const awayDays = (last: ISODate | null, date: ISODate) => (last ? diffDays(date, last) : 0)

export function replay({ ex, records, edits, seed }: ReplayInput): Level {
  const logged = records.filter(r => doneSets(r.sets).length > 0)
  const cut = logged.findIndex(r => r.tracked || r.scheme.find)
  const firstEdit = [...edits].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)[0]
  const before = (r: LiftRecord, e: LevelEdit) => r.date < e.date || (r.date === e.date && (r.at ?? 0) <= e.at)
  // Sessions logged before levels existed: the best of their last three weeks is the starting point.
  const old = logged.slice(0, cut < 0 ? logged.length : cut).filter(r => !firstEdit || before(r, firstEdit))
  const rest = logged.slice(old.length)

  const s: Level = { level: seed, history: [], plus: false, misses: 0, hold: null, repeat: null, last: null, lastDay: null }
  const missed: (number | null)[] = []
  const note = (r: LiftRecord) => {
    const done = doneSets(r.sets)
    s.last = { date: r.date, weight: Math.max(...done.map(x => x.weight ?? 0)), reps: done.map(x => x.reps), scheme: r.scheme }
  }
  if (old.length) {
    const normal = old.filter(r => !r.scheme.deload && !r.pain)
    const newest = normal[normal.length - 1]
    if (newest) {
      const v = normal.filter(r => diffDays(newest.date, r.date) <= 21).flatMap(r => sessionMax(r, ex) ?? [])
      if (v.length) s.level = Math.max(...v)
      s.history.push({ date: newest.date, from: s.level, level: s.level, what: 'same' })
      note(newest)
    }
    s.lastDay = old[old.length - 1].practice ? null : old[old.length - 1].date
  }

  const session = (r: LiftRecord) => {
    const back = awayDays(s.lastDay, r.date) >= 10
    s.lastDay = r.practice ? null : r.date
    if (back && r.scheme.deload) s.plus = true // a deload was the first session back, so the next one checks the level
    if (r.scheme.deload || r.pain) return
    if (r.scheme.find) {
      // Discovery measures instead of adding: the best set sets the level, however far that is from before.
      const max = sessionMax({ ...r, sets: r.sets.map(x => (x.reps != null && x.reps > MAX_REPS ? { ...x, reps: MAX_REPS } : x)) }, ex) ?? 5 // no plates at all: the lightest there is
      if (!doneSets(r.sets).length) return
      const from = s.level
      s.level = s.history[s.history.length - 1]?.what === 'find' ? Math.max(s.level, max) : max
      Object.assign(s, { plus: false, misses: 0, hold: null, repeat: null })
      missed.length = 0
      s.history.push({ date: r.date, from: s.history.length ? from : s.level, level: s.level, what: 'find' })
      return note(r)
    }
    const done = doneSets(r.sets), left = repsLeft(r.sets, r.scheme), max = sessionMax(r, ex)
    const from = s.level, div = divisor(r.scheme), lastLeft = left[left.length - 1]
    const inRange = done.every(x => x.reps >= r.scheme.lo)
    const stronger = max != null && max > s.level + EPS
    let what: LevelPoint['what'] = 'same', jump = false
    s.repeat = null
    if (stronger) {
      s.level = Math.min(max, s.level * MAX_RAISE)
      jump = s.level > from * CONFIRM + EPS
      missed.length = 0
      what = 'up'
    } else if (done[0].reps < r.scheme.lo) {
      missed.push(max)
      what = 'miss'
      if (missed.length >= 2) {
        const v = missed.flatMap(m => m ?? [])
        s.level = v.length ? Math.max(...v) : s.level * 0.9
        missed.length = 0
        s.hold = null
        what = 'down'
      } else if (r.target != null) s.repeat = { weight: r.target, div }
    } else missed.length = 0
    s.misses = missed.length
    if (what !== 'miss') s.hold = inRange && lastLeft >= (r.scheme.rir?.[0] ?? 0) ? { weight: Math.max(...done.map(x => x.weight ?? 0)), div } : null
    const same = done.every(x => x.weight === done[0].weight), top = r.scheme.hi
    if (s.hold && same && !r.scheme.maintain && done.length >= r.scheme.sets && done.every(x => x.reps >= top)) s.hold.up = top
    // A jump, an open-ended "4+", or a return from time away gets measured next time.
    s.plus = jump || done[done.length - 1].rir === 4 || back
    s.history.push({ date: r.date, from, level: s.level, what })
    note(r)
  }
  const edit = (e: LevelEdit) => {
    s.history.push({ date: e.date, from: s.level, level: e.level, what: 'edit' })
    Object.assign(s, { level: e.level, plus: false, misses: 0, hold: null, repeat: null })
    missed.length = 0
  }

  const queue = [...edits].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
  for (const r of rest) {
    while (queue.length && !before(r, queue[0])) edit(queue.shift()!)
    session(r)
  }
  queue.forEach(edit)
  return s
}

/** The newest real change, for "up from 225 on Mar 3". */
export const lastChange = (l: Level) => [...l.history].reverse().find(p => Math.round(p.level) !== Math.round(p.from)) ?? null
/** The level on a past day. */
export function levelOn(l: Level, date: ISODate): number | null {
  const past = l.history.filter(p => p.date <= date)
  return past.length ? past[past.length - 1].level : l.history[0]?.from ?? null
}

const repsText = (s: Scheme) => (s.lo === s.hi ? String(s.lo) : `${s.lo}–${s.hi}`)
export const leftText = (s: Scheme) => (s.rir ? (s.rir[0] === s.rir[1] ? String(s.rir[0]) : `${s.rir[0]}–${s.rir[1]}`) : null)
const loadText = (w: number, ex: Exercise) => (ex.load === 'added' ? (w ? `${lb(w)} added` : 'body weight') : lb(w))

/** "Level 270 lb (up from 225 on Mar 3)." */
export function levelText(l: Level): string {
  const c = lastChange(l)
  const now = `Level ${Math.round(l.level)} lb`
  if (!c) return l.history.some(p => p.what === 'find') ? `${now}, from the weight you found.` : l.history.length ? `${now}.` : `${now}, from your setup numbers.`
  if (c.what === 'find') return `${now}, from the weight you found.`
  return c.what === 'edit' ? `${now} (set by you on ${shortDate(c.date)}).` : `${now} (${c.level > c.from ? 'up' : 'down'} from ${Math.round(c.from)} on ${shortDate(c.date)}).`
}

export interface LevelTargetInput {
  ex: Exercise
  /** What today asks for. */
  scheme: Scheme
  /** The range the working weight comes from: the same, except in a deload. */
  normal: Scheme
  level: Level
  date: ISODate
  bodyWeight: number
  round: number
  cap?: Limit
  preview?: boolean
}

/** Today's weight for a ★ lift, and whether the last set is a plus set. */
export function levelTarget({ ex, scheme, normal, level, date, bodyWeight, round, cap, preview }: LevelTargetInput): { target: Target; plus: boolean } {
  const last = level.last && { date: level.last.date, weight: level.last.weight, reps: level.last.reps }
  const used = level.last?.weight ?? null
  const div = divisor(normal)
  const base = weightAt(level.level, normal, ex, bodyWeight, round)
  // Rounding down can hide progress: all sets at the top of the range always earn the next step.
  const least = level.hold ? level.hold.weight + (level.hold.up ? round : 0) : 0
  const held = level.hold && div <= level.hold.div + EPS && least > base ? least : null
  const repeat = level.repeat && Math.abs(level.repeat.div - div) < EPS ? level.repeat.weight : null
  const full = repeat ?? held ?? base
  const point = level.history[level.history.length - 1]
  const capped = (t: Target): Target => (cap && t.weight != null && t.weight > cap.at ? { ...t, weight: cap.at, move: 'hold', why: cap.why } : t)
  const part = (pct: number) => plain(((full + extra(ex, bodyWeight)) * pct) / 100, ex, bodyWeight, round)
  // Pull-ups: 80% of the added load, because body weight can't be turned down.
  const share = (pct: number) => (ex.load === 'added' ? Math.max(0, roundDown((full * pct) / 100, round)) : part(pct))
  const about = levelText(level)

  if (scheme.maintain) {
    const w = used ?? full
    return { plus: false, target: capped({ weight: w, move: 'hold', last, why: last ? `Maintenance week: last time’s weight and reps, ${loadText(w, ex)} × ${last.reps.slice(0, 2).join(', ')}. Your level stays at ${Math.round(level.level)} lb.` : `Maintenance week. ${about}` }) }
  }
  if (scheme.deload) return { plus: false, target: capped({ weight: share(80), move: 'deload', last, why: `Deload: 80% of ${loadText(full, ex)}. Your level stays at ${Math.round(level.level)} lb.` }) }

  const away = preview ? 0 : awayDays(level.lastDay, date)
  if (away >= 10) {
    const pct = away >= 21 ? 80 : 90
    return { plus: false, target: capped({ weight: share(pct), move: 'away', last, why: `${away} days since you last did this. Starting at ${pct}%. Your level stays at ${Math.round(level.level)} lb.` }) }
  }

  const sums = `${about} ${repsText(scheme)} reps with ${leftText(scheme)} left = ${loadText(base, ex)}.`
  const note = level.misses === 1 && level.last && Math.abs(divisor(level.last.scheme) - div) < EPS ? 'Off day. Same weight next time.'
    : point?.what === 'down' && level.misses === 0 && last?.date === point.date ? 'Two sessions in a row fell short, so the level came down.'
    : held != null && level.hold!.up ? `Up ${lb(round)} to ${loadText(held, ex)}: every set hit ${level.hold!.up}.`
    : held != null ? `Held at ${loadText(held, ex)}, because you handled it well.`
    : last && used === full && last.reps.length && level.last!.scheme.lo === scheme.lo ? `Same weight. Beat ${last.reps.join(', ')}.`
    : used != null && used > full && level.last!.scheme.lo === scheme.lo ? `Last time’s ${loadText(used, ex)} was more than this level.` : ''
  const move: Target['move'] = !last ? 'estimate' : level.last!.scheme.lo !== scheme.lo || level.last!.scheme.hi !== scheme.hi ? 'range'
    : used == null || full === used ? 'same' : full > used ? 'up' : 'down'
  return { plus: level.plus, target: capped({ weight: full, move, last, why: [sums, note].filter(Boolean).join(' ') }) }
}

/** Mid-workout: a better weight for the next set. null = leave the bar alone. */
export function suggestNext(sets: SetLog[], i: number, scheme: Scheme, ex: Exercise, bodyWeight: number, round = 5, limit = Infinity): { weight: number; easy: boolean } | null {
  const s = sets[i]
  if (!scheme.main || scheme.deload || scheme.maintain || ex.load === 'none' || !s?.done || s.reps == null || !sets.slice(i + 1).some(x => !x.done)) return null
  const short = s.reps < scheme.lo
  if (s.rir == null && !short) return null
  const add = extra(ex, bodyWeight), now = (s.weight ?? 0) + add
  if (now <= 0) return null
  const ideal = setMax(now, Math.min(s.reps, MAX_REPS), s.rir ?? 0) / divisor(scheme)
  const total = Math.min(now * 1.1, Math.max(now * 0.9, ideal))
  const weight = Math.min(limit, plain(total, ex, bodyWeight, round))
  if (short) return weight < (s.weight ?? 0) ? { weight, easy: false } : null
  return weight + add >= now * 1.05 - EPS ? { weight, easy: true } : null
}
