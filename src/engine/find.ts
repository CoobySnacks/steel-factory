import type { Scheme, SetLog } from '../types'
import type { Exercise } from '../data/exercises'
import type { LiftRecord } from './progression'
import { lb, roundDown } from './progression'

/**
 * Discovery: how someone without numbers finds a weight. One set at a time, each one rated,
 * until a weight leaves 2 or 3 reps in reserve.
 */

/** Longest ramp in one session. */
export const RAMP_SETS = 5
/** Sets done at the weight once it is found. */
export const WORK_SETS = 2

const least = (ex: Exercise) => (ex.load === 'added' || ex.noPlates ? 0 : Math.min(5, ex.step))

/** Light first-touch weight, from body weight. */
export function firstTouch(ex: Exercise, bodyWeight: number): number | null {
  if (ex.load === 'none') return null
  if (ex.load === 'added' || ex.noPlates) return 0
  const w = roundDown((ex.first?.k ?? 0) * bodyWeight, 5)
  return Math.max(ex.first?.min ?? 5, w)
}

/** 4+ left: 20% more, to the nearest 5 lb, and always at least one step. */
export const heavier = (w: number, step: number) => Math.max(w + step, Math.round((w * 1.2) / 5 + 1e-9) * 5)
/** 1 left: 5% less. 0 left or short: 10% less. Rounded down to 5 lb. */
export const lighter = (w: number, left: number, ex: Exercise) => Math.max(least(ex), roundDown(w * (left === 1 ? 0.95 : 0.9), 5))

export type Verdict = 'light' | 'found' | 'close' | 'heavy'
export function verdict(reps: number, lo: number, left: number | undefined): Verdict | null {
  if (reps < lo) return 'heavy'
  if (left == null) return null
  return left >= 4 ? 'light' : left >= 2 ? 'found' : left === 1 ? 'close' : 'heavy'
}

export interface Ramp {
  /** rate = waiting for an answer. stop = enough for today. */
  status: 'find' | 'rate' | 'found' | 'stop'
  /** Weight for the next set. */
  weight: number | null
  /** Sets done at the found weight. */
  working: number
  text: string
}

/** Where a ramp stands after the sets done so far. */
export function ramp(sets: SetLog[], scheme: Scheme, ex: Exercise, step = ex.step, limit = Infinity): Ramp {
  let light: number | null = null, weight: number | null = null, text = 'Start light. You can always go up.'
  let found: number | null = null, working = 0, n = 0
  for (const s of sets) {
    if (!s.done || s.reps == null) continue
    if (found != null) { working++; continue }
    n++
    const w = s.weight ?? 0
    const v = verdict(s.reps, scheme.lo, s.rir)
    if (v == null) return { status: 'rate', weight: w, working, text: 'How did that feel? Your answer sets the next weight.' }
    if (v === 'light') {
      const up = Math.min(limit, heavier(w, step))
      if (up <= w) { found = w; text = `${lb(w)} is the most there is here, so stay and add reps.`; continue }
      light = Math.max(light ?? 0, w)
      weight = up
      text = `Too light. Go to ${lb(up)}.`
    } else if (v === 'found') {
      found = w
      text = 'Found it. Do your remaining sets here.'
    } else {
      const down = lighter(w, s.reps < scheme.lo ? 0 : s.rir ?? 0, ex)
      if (down >= w) { found = w; text = 'This is the lightest there is, so stay here and build up the reps.' }
      // Already known to be too light: there is nothing in between, so the lighter one wins.
      else if (light != null && down <= light) { found = light; text = `Between the two, ${lb(light)} is your weight. Do your remaining sets here.` }
      else { weight = down; text = v === 'close' ? `A little heavy. Drop to ${lb(down)}.` : `Too heavy. Drop to ${lb(down)}.` }
    }
  }
  if (found != null) return { status: 'found', weight: found, working, text }
  if (n >= RAMP_SETS) return { status: 'stop', weight, working, text: 'That is enough for today. You carry on from here next time.' }
  return { status: 'find', weight, working, text }
}

const blank = (weight: number | null): SetLog => ({ weight, reps: null, done: false })
/** The set list after an answer: what is done, then what comes next. */
export function rampSets(sets: SetLog[], scheme: Scheme, ex: Exercise, step = ex.step, limit = Infinity): SetLog[] {
  const done = sets.filter(s => s.done)
  if (!done.length) return sets.slice(0, 1)
  const r = ramp(done, scheme, ex, step, limit)
  if (r.status === 'find') return [...done, blank(r.weight)]
  if (r.status === 'found') return [...done, ...Array.from({ length: Math.max(0, WORK_SETS - r.working) }, () => blank(r.weight))]
  return done
}

/** What the last set of a confirming session says about the weight. null = not rated and nothing missed. */
export function adjust(sets: SetLog[], i: number, scheme: Scheme, ex: Exercise, step = ex.step, limit = Infinity): { weight: number; verdict: Verdict } | null {
  const s = sets[i]
  if (!s?.done || s.reps == null) return null
  const v = verdict(s.reps, scheme.lo, s.rir), w = s.weight ?? 0
  if (v == null || v === 'found' || (v === 'light' && w >= limit)) return null
  return { weight: v === 'light' ? Math.min(limit, heavier(w, step)) : lighter(w, s.reps < scheme.lo ? 0 : s.rir ?? 0, ex), verdict: v }
}

export interface Found {
  /** The weight found so far, and adjusted by later discovery sessions. */
  weight: number | null
  /** Where the next ramp starts when nothing is found yet. */
  from: number | null
}

/** Everything the discovery sessions of one exercise say together. */
export function foundWeight(records: LiftRecord[], ex: Exercise, step = ex.step, limit = Infinity): Found {
  const out: Found = { weight: null, from: null }
  for (const r of records) {
    const done = r.sets.filter(s => s.done && s.reps != null)
    if (!r.scheme.find || r.pain || !done.length) continue
    if (r.scheme.find === 'ramp') {
      const x = ramp(done, r.scheme, ex, step, limit)
      if (x.status === 'found') out.weight = x.weight
      else if (out.weight == null) out.from = done[done.length - 1].weight
    } else out.weight = adjust(done, done.length - 1, r.scheme, ex, step, limit)?.weight ?? Math.max(...done.map(s => s.weight ?? 0))
  }
  return out
}
