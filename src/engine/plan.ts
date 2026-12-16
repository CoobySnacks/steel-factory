import type { DayKind, Entry, ISODate, Profile, Scheme, Session, Settings, StackSwitch } from '../types'
import { exercise, type Exercise } from '../data/exercises'
import { STACKS } from '../data/equipment'
import { DAYS, LIFT_DAYS, REST, RUN_DAYS, SLOTS, type Slot } from '../data/sessions'
import { HOLIDAY_WEEKS, REP_MAX_WEEKS } from '../data/program'
import { addDays, blockOf, clampWeek, DAY_KINDS, phaseOf, weekStart } from './calendar'
import { bestE1rm, lb, num, roundDown5, targetFor, type LiftRecord, type Limit, type Target } from './progression'

/** Everything the engine needs. All of it comes from this phone. */
export interface Ctx {
  profile: Profile
  settings: Settings
  sessions: Session[]
  /** Latest weigh-in, or the onboarding number. */
  bodyWeight: number
}

export const byTime = (a: Session, b: Session) => a.performedOn.localeCompare(b.performedOn) || a.startedAt - b.startedAt

// ---------- what the program asks for ----------

export function schemeFor(slot: Slot, ex: Exercise, week: number): Scheme {
  const phase = phaseOf(week)
  const deload = !!phase.deload
  const cut = blockOf(week).id === 'spring'
  if (slot.scheme === 'phase') {
    return {
      main: true, sets: phase.sets, lo: phase.lo, hi: phase.hi, rir: phase.rir, unit: 'reps', deload, cut,
      amrap: REP_MAX_WEEKS.includes(week), fastWindow: !deload && week - phase.from < 2,
    }
  }
  const s = slot.scheme
  const onLiftDay = /^[ABC]\d/.test(slot.id)
  let { sets, rir } = s
  if (onLiftDay && deload) { sets = Math.min(sets, 2); rir = rir && [3, 4] }
  else if (onLiftDay && cut && sets === 3) sets = 2
  const u = ex.unit
  return {
    main: false, sets, lo: u?.lo ?? s.lo, hi: u?.hi ?? s.hi, rir: u ? null : rir, unit: u?.unit ?? s.unit ?? 'reps',
    deload: deload && onLiftDay, cut, amrap: false, fastWindow: false,
  }
}

// ---------- which exercise ----------

export const hasGear = (ex: Exercise, owned: string[]) => ex.needs.length === 0 || ex.needs.some(all => all.every(id => owned.includes(id)))

/** Friday's leg curl shares its machine with its only swap, so a gym without one gets these instead. */
const NO_LEG_CURL = ['single-leg-rdl', 'split-squat', 'db-rdl', 'rdl']

/** Options for a slot. With no pull-up bar, Monday becomes a pulldown, so Friday's switches grip. */
export function slotOptions(slot: Slot, owned: string[]): string[] {
  if (slot.id === 'C3' && !owned.includes('pullup')) return slot.options.map(o => (o === 'lat-pulldown' ? 'lat-pulldown-neutral' : o))
  if (slot.id === 'C7' && !owned.includes('legcombo')) return [...slot.options, ...NO_LEG_CURL]
  return slot.options
}

/** Exercises that hurt last time in this slot and have not been done there pain-free since. */
export function painful(slotId: string, sessions: Session[]): Set<string> {
  const out = new Set<string>()
  for (const s of [...sessions].sort(byTime)) {
    for (const e of s.entries) {
      if (e.slotId !== slotId) continue
      const group = [e.exerciseId, ...(exercise(e.exerciseId).alsoHurts ?? [])]
      if (e.pain) group.forEach(x => out.add(x))
      else if (e.sets.some(x => x.done)) group.forEach(x => out.delete(x))
    }
  }
  return out
}

export interface Pick { exerciseId: string; missingGear: boolean; avoided: string | null }

export function pickExercise(slot: Slot, ctx: Ctx): Pick {
  const options = slotOptions(slot, ctx.settings.equipment)
  const usable = options.filter(o => hasGear(exercise(o), ctx.settings.equipment))
  if (!usable.length) return { exerciseId: options[0], missingGear: true, avoided: null }
  const hurt = painful(slot.id, ctx.sessions)
  const hurts = (o: string) => hurt.has(o) || (hurt.has(exercise(o).single ?? '') && stackMaxFor(exercise(o), ctx.settings) != null)
  const choice = usable.find(o => !hurts(o)) ?? usable[0]
  return { exerciseId: choice, missingGear: false, avoided: choice === usable[0] ? null : usable[0] }
}

/** Where Swap and the pain button go: the next usable option, wrapping round. */
export function nextOption(slot: Slot, current: string, owned: string[], skip: Set<string> = new Set()): string | null {
  const options = slotOptions(slot, owned)
  const i = options.indexOf(current)
  const order = [...options.slice(i + 1), ...options.slice(0, Math.max(0, i))]
  return order.find(o => hasGear(exercise(o), owned) && !skip.has(o)) ?? null
}

// ---------- weights ----------

export const stepFor = (ex: Exercise, settings: Settings) => settings.steps[ex.id] ?? ex.step

/** The machine whose weight stack this exercise uses, if it uses one. */
export const stackOf = (ex: Exercise) => STACKS.find(id => ex.needs.some(all => all.includes(id)))
export const stackMaxFor = (ex: Exercise, settings: Settings): number | undefined => settings.stackMax[stackOf(ex) ?? '']

export function limitFor(ex: Exercise, settings: Settings): Limit | undefined {
  if (ex.capped) {
    const at = ex.perHand ? roundDown5(settings.rdlCap / 2) : settings.rdlCap
    return { at, why: `Held at your ${lb(at)} cap. Slow the lowering instead.` }
  }
  const stack = stackMaxFor(ex, settings)
  if (stack) return { at: stack, why: `Held at ${lb(stack)}, the top of the stack. Add reps or slow the lowering.` }
  if (ex.max) return { at: ex.max, why: `Held at ${lb(ex.max)}, the heaviest one. Slow each rep down instead.` }
}

export function recordsFor(exerciseId: string, sessions: Session[]): LiftRecord[] {
  return [...sessions].sort(byTime).flatMap(s =>
    s.entries.filter(e => e.exerciseId === exerciseId)
      .map(e => ({ date: s.performedOn, scheme: e.scheme, sets: e.sets, bodyWeight: s.bodyWeight, pain: e.pain })))
}

/** Best estimated max ever logged, or since a date. */
export function bestE1(exerciseId: string, sessions: Session[], from?: ISODate): number | null {
  const ex = exercise(exerciseId)
  const v = recordsFor(exerciseId, sessions).filter(r => !from || r.date >= from).flatMap(r => bestE1rm(r, ex) ?? [])
  return v.length ? Math.max(...v) : null
}

function formulaWeight(ex: Exercise, ctx: Ctx): number | null {
  if (ex.load === 'added') return 0
  if (ex.load === 'none' || !ex.start) return null
  if ('fixed' in ex.start) return ex.start.fixed
  const base = ex.start.of === 'bodyWeight' ? ctx.profile.bodyWeight : ctx.profile.maxes[ex.start.of]
  return Math.max(5, roundDown5(base * ex.start.k))
}

/**
 * Starting weight. Listed exercises use their formula. A stand-in starts at 80% of what the
 * exercise it replaces is at right now, converted between "both hands" and "per hand".
 */
export function estimateFor(ex: Exercise, slot: Slot, ctx: Ctx): number | null {
  if (ex.load === 'none') return null
  const own = formulaWeight(ex, ctx)
  if (own != null) return own
  const replaced = slot.options.map(exercise).find(o => o.id !== ex.id && o.load === 'weight' && o.start)
  if (!replaced) return 5
  const worked = recordsFor(replaced.id, ctx.sessions)
    .filter(r => !r.scheme.deload)
    .map(r => r.sets.flatMap(s => (s.done && s.weight != null ? [s.weight] : [])))
    .filter(ws => ws.length)
  const current = worked.length ? Math.max(...worked[worked.length - 1]) : formulaWeight(replaced, ctx)!
  const total = current * (replaced.perHand ? 2 : 1) * 0.8
  const w = Math.max(5, roundDown5(ex.perHand ? total / 2 : total))
  return ex.startMax ? Math.min(ex.startMax, w) : w
}

export function targetForSlot(slot: Slot, exerciseId: string, week: number, date: ISODate, ctx: Ctx, preview = false): { scheme: Scheme; target: Target } {
  const ex = exercise(exerciseId)
  const scheme = schemeFor(slot, ex, clampWeek(week))
  const sessions = ctx.sessions.filter(s => s.performedOn <= date)
  return {
    scheme,
    target: targetFor({
      ex, scheme, date, preview, records: recordsFor(ex.id, sessions), estimate: estimateFor(ex, slot, { ...ctx, sessions }),
      step: stepFor(ex, ctx.settings), bodyWeight: ctx.bodyWeight, cap: limitFor(ex, ctx.settings), start: ctx.profile.startDate,
    }),
  }
}

export interface Resolved { exerciseId: string; scheme: Scheme; target: Target; stack?: StackSwitch }

/**
 * The exercise and weight to really do. When the target passes the machine's weight stack, the
 * one-sided version takes over at half the weight and progresses from its own log after that.
 */
export function resolveSlot(slot: Slot, exerciseId: string, week: number, date: ISODate, ctx: Ctx, preview = false): Resolved {
  const ex = exercise(exerciseId)
  const plain = targetForSlot(slot, exerciseId, week, date, ctx, preview)
  const max = stackMaxFor(ex, ctx.settings)
  if (!ex.single || !max) return { exerciseId, ...plain }

  const latest = [...ctx.sessions].filter(s => s.performedOn <= date).sort(byTime).flatMap(s => s.entries)
    .filter(e => e.slotId === slot.id && (e.exerciseId === ex.id || e.stack?.from === ex.id) && e.sets.some(x => x.done)).pop()
  const stays = !!latest?.stack && latest.stack.max >= max // until the machine's limit is raised
  const wanted = targetForSlot(slot, exerciseId, week, date, { ...ctx, settings: { ...ctx.settings, stackMax: {} } }, preview).target.weight ?? 0
  if (!stays && wanted <= max) return { exerciseId, ...plain }

  const one = targetForSlot(slot, ex.single, week, date, ctx, preview)
  const stack = { from: ex.id, max }
  const known = recordsFor(ex.single, ctx.sessions).some(r => r.date <= date && !r.pain && !r.scheme.deload && r.sets.some(s => s.done))
  if (known) return { exerciseId: ex.single, ...one, stack }
  const why = `${lb(wanted)} is past the ${num(max)} lb stack, so it is one ${exercise(ex.single).per === 'leg' ? 'leg' : 'arm'} at a time at half the weight.`
  return { exerciseId: ex.single, scheme: one.scheme, target: { weight: Math.max(5, roundDown5(wanted / 2)), move: 'stack', why, last: null }, stack }
}

// ---------- a whole workout ----------

export interface PlannedItem extends Pick, Resolved { slot: Slot }

export function planDay(kind: DayKind, week: number, date: ISODate, ctx: Ctx, preview = false): PlannedItem[] {
  return DAYS[kind].slots.map(slot => {
    const pick = pickExercise(slot, ctx)
    return { slot, ...pick, ...resolveSlot(slot, pick.exerciseId, week, date, ctx, preview) }
  })
}

export const newEntry = (slotId: string, exerciseId: string, scheme: Scheme, target: Target, stack?: StackSwitch): Entry => ({
  id: `${slotId}:${exerciseId}`, slotId, exerciseId, scheme, target: target.weight, move: target.move, why: target.why,
  sets: Array.from({ length: scheme.sets }, () => ({ weight: target.weight, reps: null, done: false })),
  ...(stack ? { stack } : {}),
})

/** Paired exercises sit together. */
export function groupPairs<T>(items: T[], slotOf: (t: T) => Slot): T[][] {
  const out: T[][] = []
  for (const it of items) {
    const group = out[out.length - 1]
    const first = group && slotOf(group[0])
    if (first && (slotOf(it).id === first.id || slotOf(it).pair === first.id)) group.push(it)
    else out.push([it])
  }
  return out
}

/** Seconds to rest after a set: 45 s on the way to the partner exercise, a full rest once the round is done. */
export function restAfter(entry: Entry, entries: Entry[]): number {
  if (entry.scheme.main) return REST.main
  const pair = SLOTS[entry.slotId]?.pair
  const partner = pair ? entries.find(e => e.slotId === pair && !e.pain) : undefined
  if (partner?.sets.some(s => !s.done)) {
    const done = (e: Entry) => e.sets.filter(s => s.done).length
    if (done(partner) < done(entry)) return REST.pair
  }
  return REST.other
}

// ---------- after a workout ----------

export interface NextTime {
  entry: Entry
  /** Usually the same exercise. The one-sided version once a weight stack runs out. */
  exerciseId: string
  name: string
  change: 'up' | 'same' | 'down'
  weight: number | null
  why: string
  newMax: number | null
  firstMax: boolean
}

/** What happens next time for everything in a session, using only the log up to and including it. */
export function summarize(session: Session, ctx: Ctx): NextTime[] {
  const upTo = ctx.sessions.filter(s => s.id !== session.id && byTime(s, session) < 0)
  const withThis = [...upTo, session]
  return session.entries.filter(e => e.pain || e.sets.some(s => s.done)).map(entry => {
    const done = entry.sets.flatMap(s => (s.done && s.weight != null ? [s.weight] : []))
    const used = done.length ? Math.max(...done) : entry.target
    const { target, exerciseId } = resolveSlot(SLOTS[entry.slotId], entry.stack?.from ?? entry.exerciseId, session.week + 1, addDays(session.performedOn, 7), { ...ctx, sessions: withThis })
    const weight = target.weight
    const change = exerciseId !== entry.exerciseId ? 'up' : weight == null || used == null || weight === used ? 'same' : weight > used ? 'up' : 'down'
    const before = bestE1(entry.exerciseId, upTo)
    const now = bestE1(entry.exerciseId, withThis)
    return {
      entry, exerciseId, name: exercise(exerciseId).name, change, weight,
      why: entry.pain ? 'Stopped for pain. The swap comes up first next time, and this never counts as a miss.' : target.why,
      newMax: entry.scheme.main && now != null && (before == null || now > before + 0.05) ? now : null,
      firstMax: before == null,
    }
  })
}

// ---------- the week ----------

export const dateOf = (week: number, kind: DayKind, start: ISODate) => addDays(weekStart(week, start), DAY_KINDS.indexOf(kind))
export const sessionOn = (id: ISODate, sessions: Session[]) => sessions.find(s => s.id === id)
const finished = (week: number, kind: DayKind, ctx: Ctx) => !!sessionOn(dateOf(week, kind, ctx.profile.startDate), ctx.sessions)?.finishedAt

/** The earliest lift this week whose day has passed and which is not finished. */
export function skippedLift(week: number, today: ISODate, ctx: Ctx): DayKind | null {
  if (week < 1 || week > 52 || HOLIDAY_WEEKS.includes(week)) return null
  return LIFT_DAYS.find(k => dateOf(week, k, ctx.profile.startDate) < today && !finished(week, k, ctx)) ?? null
}

/** A lift that should come before this one in the same week (A → B → C). */
export function liftBefore(kind: DayKind, week: number, ctx: Ctx): DayKind | null {
  if (week < 1 || HOLIDAY_WEEKS.includes(week)) return null
  return LIFT_DAYS.slice(0, Math.max(0, LIFT_DAYS.indexOf(kind))).find(k => !finished(week, k, ctx)) ?? null
}

/** Holiday weeks: two lifts and one run are the whole job, so the rest is extra. */
export function isOptional(kind: DayKind, week: number, ctx: Ctx): boolean {
  if (!HOLIDAY_WEEKS.includes(week) || kind === 'sun') return false
  const others = (ks: DayKind[]) => ks.filter(k => k !== kind && finished(week, k, ctx)).length
  return LIFT_DAYS.includes(kind) ? others(LIFT_DAYS) >= 2 : kind === 'thu' || others(RUN_DAYS) >= 1
}
