import type { DayKind, Entry, ISODate, Maxes, Profile, Scheme, Session, Settings, StackSwitch } from '../types'
import { exercise, EXERCISES, type Exercise } from '../data/exercises'
import { STACKS } from '../data/equipment'
import { DAYS, EXTRAS, HOLIDAY_DAYS, LIFT_DAYS, REST, RUN_DAYS, SLOTS, type DayPlan, type Slot } from '../data/sessions'
import { nowId, nowSlot, OLD_DAYS } from '../data/oldLayout'
import { DELOAD_WEEKS, HOLIDAY_WEEKS, REP_MAX_WEEKS } from '../data/program'
import { addDays, blockOf, clampWeek, DAY_KINDS, isPractice, mondayOf, phaseOf, weekStart } from './calendar'
import { firstTouch, foundWeight } from './find'
import { levelTarget, replay, type Level } from './levels'
import { bestE1rm, doneSets, lb, num, roundDown5, targetFor, type LiftRecord, type Limit, type Target } from './progression'

/** Everything the engine needs. All of it comes from this phone. */
export interface Ctx {
  profile: Profile
  settings: Settings
  sessions: Session[]
  /** Latest weigh-in, or the onboarding number. */
  bodyWeight: number
  /** Workouts the person chose to skip, by day. The app stops asking for them. They can still be done. */
  skipped?: ISODate[]
}

export const byTime = (a: Session, b: Session) => a.performedOn.localeCompare(b.performedOn) || a.startedAt - b.startedAt

// ---------- which layout ----------

/** The first Monday on the Upper / Lower / Full body layout: right after the last week with a workout in the old one. */
export function layoutStart(sessions: Session[]): ISODate | null {
  let last = ''
  for (const s of sessions) if (!s.name && s.id > last) last = s.id
  return last ? addDays(mondayOf(last), 7) : null
}

/** What a day of the week holds in a given week. */
export function dayPlan(kind: DayKind, week: number, ctx: { profile: Profile; sessions: Session[] }): DayPlan {
  if (kind !== 'A' && kind !== 'B' && kind !== 'C') return DAYS[kind]
  const from = layoutStart(ctx.sessions)
  if (from && weekStart(week, ctx.profile.startDate) < from) return OLD_DAYS[kind]
  return HOLIDAY_WEEKS.includes(week) ? HOLIDAY_DAYS[kind] : DAYS[kind]
}
export const weekIsOld = (week: number, ctx: { profile: Profile; sessions: Session[] }) => dayPlan('A', week, ctx) === OLD_DAYS.A

/** A Thursday by bike, under its own name. */
export const BIKE_DAY: DayPlan = { ...DAYS.thu, name: 'Easy bike, ropes + core', tag: 'Bike + core' }

/** The plan a logged workout was made from. */
export const planOf = (s: Session): DayPlan => {
  if (s.run?.plan.bike) return BIKE_DAY
  if (s.kind !== 'A' && s.kind !== 'B' && s.kind !== 'C') return DAYS[s.kind]
  if (!s.name) return OLD_DAYS[s.kind]
  return Object.values(HOLIDAY_DAYS).find(d => d.name === s.name) ?? DAYS[s.kind]
}

/** The first ★ lift of the day, and the first one for the legs when the day opens with a press. */
export const warmsUp = (slotId: string) => ['U1', 'L1', 'F1', 'F2', 'A1', 'B1', 'C1'].includes(slotId)

// ---------- what the program asks for ----------

export type WeekMode = 'normal' | 'deload' | 'maintain'
const DELOAD = phaseOf(DELOAD_WEEKS[0])

/** Normal, deload or maintenance: the calendar's answer, unless the person chose otherwise. */
export function weekMode(week: number, ctx: { profile: Profile; settings: Settings }): WeekMode {
  const choice = ctx.settings.weeks?.[weekStart(week, ctx.profile.startDate)]
  if (phaseOf(clampWeek(week)).deload) return choice === 'maintain' ? 'maintain' : 'deload'
  return choice === 'deload' ? 'deload' : 'normal'
}

/** The phase a week's working weights belong to. A deload borrows the one before it. */
const workPhase = (week: number) => (phaseOf(week).deload ? phaseOf(week - 1) : phaseOf(week))

export function schemeFor(slot: Slot, ex: Exercise, week: number, mode: WeekMode = phaseOf(week).deload ? 'deload' : 'normal'): Scheme {
  const deload = mode !== 'normal'
  const cut = blockOf(week).id === 'spring'
  if (slot.scheme === 'phase') {
    const phase = mode === 'deload' ? DELOAD : workPhase(week)
    return {
      main: true, sets: mode === 'maintain' ? 2 : phase.sets, lo: phase.lo, hi: phase.hi, rir: phase.rir, unit: 'reps', deload: mode === 'deload', cut,
      amrap: !deload && REP_MAX_WEEKS.includes(week), fastWindow: !deload && week - phase.from < 2, ...(mode === 'maintain' ? { maintain: true } : {}),
    }
  }
  const s = slot.scheme
  const onLiftDay = /^[ABCULF]\d/.test(slot.id)
  let { sets, rir } = s
  if (onLiftDay && deload) { sets = Math.min(sets, 2); rir = rir && [3, 4] }
  else if (onLiftDay && cut) sets = Math.max(2, sets - 1)
  else if (slot.bonus && phaseOf(week).name === 'Size') sets++
  const u = ex.unit
  return {
    main: false, sets, lo: u?.lo ?? s.lo, hi: u?.hi ?? s.hi, rir: u ? null : rir, unit: u?.unit ?? s.unit ?? 'reps',
    deload: deload && onLiftDay, cut, amrap: false, fastWindow: false, ...(mode === 'maintain' && onLiftDay ? { maintain: true } : {}),
  }
}

// ---------- which exercise ----------

export const hasGear = (ex: Exercise, owned: string[]) => ex.needs.length === 0 || ex.needs.some(all => all.every(id => owned.includes(id)))

/** Friday's leg curl shares its machine with its only swap, so a gym without one gets these instead. */
const NO_LEG_CURL = ['single-leg-rdl', 'split-squat', 'db-rdl', 'rdl']

/** Options for a slot. With no pull-up bar, Monday becomes a pulldown, so Friday's switches grip. */
export function slotOptions(slot: Slot, owned: string[], pullups = true): string[] {
  if ((slot.id === 'A3' || slot.id === 'U2') && !pullups) return [...slot.options.filter(o => o !== 'pull-up'), 'pull-up']
  if ((slot.id === 'C3' || slot.id === 'F5') && (!pullups || !owned.includes('pullup'))) return slot.options.map(o => (o === 'lat-pulldown' ? 'lat-pulldown-neutral' : o))
  if ((slot.id === 'C7' || slot.id === 'F8') && !owned.includes('legcombo')) return [...slot.options, ...NO_LEG_CURL]
  return slot.options
}

/** Exercises that hurt last time in this slot and have not been done there pain-free since. */
export function painful(slotId: string, sessions: Session[]): Set<string> {
  const out = new Set<string>()
  for (const s of [...sessions].sort(byTime)) {
    for (const e of s.entries) {
      if (nowId(e.slotId) !== nowId(slotId)) continue
      const group = [e.exerciseId, ...(exercise(e.exerciseId).alsoHurts ?? [])]
      if (e.pain) group.forEach(x => out.add(x))
      else if (e.sets.some(x => x.done)) group.forEach(x => out.delete(x))
    }
  }
  return out
}

/** Slots that move on when pull-ups are still out of reach. Friday's pulldown then switches grip. */
const noPullUps = (settings: Settings) => settings.pullups === false || !settings.equipment.includes('pullup')

export interface Pick { exerciseId: string; missingGear: boolean; avoided: string | null; /** Hurt last time, and there is nothing to swap it for. */ hurt?: boolean }

/** taken = exercises already in the same workout, so a small gym never does one twice. */
export function pickExercise(slot: Slot, ctx: Ctx, taken: string[] = []): Pick {
  const options = slotOptions(slot, ctx.settings.equipment, !noPullUps(ctx.settings))
  const usable = options.filter(o => hasGear(exercise(o), ctx.settings.equipment) && !taken.includes(o))
  if (!usable.length) return { exerciseId: options[0], missingGear: true, avoided: null }
  const hurt = painful(slot.id, ctx.sessions)
  const hurts = (o: string) => hurt.has(o) || (hurt.has(exercise(o).single ?? '') && stackMaxFor(exercise(o), ctx.settings) != null)
  const choice = usable.find(o => !hurts(o)) ?? usable[0]
  return { exerciseId: choice, missingGear: false, avoided: choice === usable[0] ? null : usable[0], ...(hurts(choice) ? { hurt: true } : {}) }
}

/** Where Swap and the pain button go: the next usable option, wrapping round. */
export function nextOption(slot: Slot, current: string, owned: string[], skip: Set<string> = new Set(), pullups = true): string | null {
  const options = slotOptions(slot, owned, pullups)
  const i = options.indexOf(current)
  const order = [...options.slice(i + 1), ...options.slice(0, Math.max(0, i))]
  return order.find(o => hasGear(exercise(o), owned) && !skip.has(o)) ?? null
}

// ---------- weights ----------

export const stepFor = (ex: Exercise, settings: Settings) => settings.steps[ex.id] ?? ex.step

/** Main lift weights are rounded down to 5 lb, unless the person's gym needs something else. */
export const roundFor = (ex: Exercise, settings: Settings) => settings.steps[ex.id] ?? 5

/** The machine whose weight stack this exercise uses, if it uses one. */
export const stackOf = (ex: Exercise) => STACKS.find(id => ex.needs.some(all => all.includes(id)))
export const stackMaxFor = (ex: Exercise, settings: Settings): number | undefined => settings.stackMax[stackOf(ex) ?? '']

/** The heaviest there is: see the equipment list. */
const DUMBBELLS = 120, KETTLEBELL_PAIRS = 45

export function limitFor(ex: Exercise, settings: Settings): Limit | undefined {
  const limits: Limit[] = []
  if (ex.capped) {
    const at = ex.perHand ? roundDown5(settings.rdlCap / 2) : settings.rdlCap
    limits.push({ at, why: `Held at your ${lb(at)} cap. Slow the lowering instead.` })
  }
  const stack = stackMaxFor(ex, settings)
  if (stack) limits.push({ at: stack, why: `Held at ${lb(stack)}, the top of the stack. Add reps or slow the lowering.` })
  const has = (id: string) => settings.equipment.includes(id), uses = (id: string) => ex.needs.some(all => all.includes(id))
  const heaviest = ex.max ?? (ex.load !== 'weight' ? null : uses('dumbbells') && (has('dumbbells') || !uses('kettlebells')) ? DUMBBELLS : uses('kettlebells') && ex.perHand ? KETTLEBELL_PAIRS : null)
  if (heaviest) limits.push({ at: heaviest, why: `Held at ${lb(heaviest)}, the heaviest ${ex.perHand ? 'pair' : 'one'}. Slow each rep down instead.` })
  return limits.sort((a, b) => a.at - b.at)[0]
}

const sorted = new WeakMap<Session[], Session[]>()
/** Oldest first. Remembered per list, because every weight on a screen asks for it. */
function inOrder(sessions: Session[]): Session[] {
  let v = sorted.get(sessions)
  if (v?.length !== sessions.length) sorted.set(sessions, v = [...sessions].sort(byTime))
  return v!
}

export function recordsFor(exerciseId: string, sessions: Session[]): LiftRecord[] {
  return inOrder(sessions).flatMap(s =>
    s.entries.filter(e => e.exerciseId === exerciseId)
      .map(e => ({ date: s.performedOn, scheme: e.scheme, sets: e.sets, bodyWeight: s.bodyWeight, pain: e.pain, target: e.target, at: s.startedAt, practice: isPractice(s), tracked: e.level != null || !!e.scheme.find })))
}

// ---------- strength levels ----------

/** A level starts a little under the number typed at setup. */
export const CAREFUL = 0.93
/** Pull-ups in a row it takes for Monday to use them. */
export const PULLUPS = 5
/** "÷ 0.93" in the other direction: which lift each setup number now follows. */
export const FOLLOWS: Record<keyof Maxes, string> = { squat: 'back-squat', bench: 'bench-press', press: 'overhead-press' }
/** Foundation, the phase first-time weights are written for: 6–8 reps with 3 left. */
const FIRST = 1 + (6 + 3) / 30

/** Squat, bench or press right now, on the scale of the setup numbers. */
const strength = (k: keyof Maxes, ctx: Ctx) => levelOf(FOLLOWS[k], ctx).level / CAREFUL

function seedLevel(id: string, ctx: Ctx): number {
  switch (id) {
    case 'back-squat': return ctx.profile.maxes.squat * CAREFUL
    case 'bench-press': return ctx.profile.maxes.bench * CAREFUL
    case 'overhead-press': return ctx.profile.maxes.press * CAREFUL
    case 'front-squat': return strength('squat', ctx) * 0.64
    case 'low-row': return strength('bench', ctx) * 0.7
    case 'pull-up': {
      const n = ctx.profile.pullups
      // Profiles from before the question was asked keep their old starting point.
      return n === undefined ? ctx.bodyWeight * 1.3 : ctx.bodyWeight * (1 + Math.min(n ?? PULLUPS, 12) / 30) * CAREFUL
    }
  }
  // One leg or one arm at a time starts at half of the two-sided level.
  const whole = Object.values(EXERCISES).find(e => e.single === id)
  if (whole) return levelOf(whole.id, ctx).level / 2
  // A swap in a ★ slot starts from its own estimate, or from the last time it was an accessory.
  const ex = exercise(id)
  const slot = Object.values(SLOTS).find(s => s.scheme === 'phase' && s.options.includes(id))
  const logged = recordsFor(id, ctx.sessions).filter(r => !r.scheme.deload && !r.pain).flatMap(r => bestE1rm(r, ex) ?? []).slice(-3)
  if (logged.length) return Math.max(...logged)
  return (slot ? estimateFor(ex, slot, ctx) ?? 5 : 5) * FIRST
}

/** A ★ lift's strength level, replayed from the log in ctx. */
export function levelOf(id: string, ctx: Ctx): Level {
  const records = recordsFor(id, ctx.sessions).filter(r => r.scheme.main)
  const first = records.find(r => doneSets(r.sets).length)
  // The starting point only looks at what came before the first session, so later progress never rewrites it.
  const base = first ? {
    ...ctx, sessions: ctx.sessions.filter(s => s.performedOn < first.date), bodyWeight: first.bodyWeight,
    settings: { ...ctx.settings, levelEdits: ctx.settings.levelEdits?.filter(e => e.date <= first.date) },
  } : ctx
  return replay({
    ex: exercise(id), records, seed: seedLevel(id, base),
    edits: (ctx.settings.levelEdits ?? []).filter(e => e.lift === id),
  })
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
  const base = ex.start.of === 'bodyWeight' ? ctx.profile.bodyWeight : strength(ex.start.of, ctx)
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
  const share = (total: number) => {
    const w = Math.max(5, roundDown5((total * (replaced.perHand ? 2 : 1) * 0.8) / (ex.perHand ? 2 : 1)))
    return ex.startMax ? Math.min(ex.startMax, w) : w
  }
  if (slot.scheme === 'phase') return share(levelOf(replaced.id, ctx).level / FIRST)
  const worked = recordsFor(replaced.id, ctx.sessions)
    .filter(r => !r.scheme.deload)
    .map(r => r.sets.flatMap(s => (s.done && s.weight != null ? [s.weight] : [])))
    .filter(ws => ws.length)
  return share(worked.length ? Math.max(...worked[worked.length - 1]) : formulaWeight(replaced, ctx)!)
}

export function targetForSlot(slot: Slot, exerciseId: string, week: number, date: ISODate, ctx: Ctx, preview = false): { scheme: Scheme; target: Target; level?: Level } {
  const ex = exercise(exerciseId)
  const w = clampWeek(week)
  const scheme = schemeFor(slot, ex, w, week === w ? weekMode(week, ctx) : undefined)
  const sessions = ctx.sessions.filter(s => s.performedOn <= date)
  if (scheme.main) {
    const level = levelOf(ex.id, {
      ...ctx, sessions, settings: { ...ctx.settings, levelEdits: ctx.settings.levelEdits?.filter(e => e.date <= date) },
    })
    const normal = scheme.deload ? schemeFor(slot, ex, w, 'normal') : scheme
    const { target, plus } = levelTarget({
      ex, scheme, normal, level, date, preview, bodyWeight: ctx.bodyWeight, round: roundFor(ex, ctx.settings), cap: limitFor(ex, ctx.settings),
    })
    // Week 3 is the first week with prescribed weights for someone new: nobody tests a max there.
    const check = plus && !scheme.amrap && !(isUnknown(ex.id, ctx.profile) && week <= 3)
    return { scheme: check ? { ...scheme, plus } : scheme, target, level }
  }
  return {
    scheme,
    target: targetFor({
      ex, scheme, date, preview, records: recordsFor(ex.id, sessions), estimate: estimateFor(ex, slot, { ...ctx, sessions }),
      step: stepFor(ex, ctx.settings), bodyWeight: ctx.bodyWeight, cap: limitFor(ex, ctx.settings),
      edit: ctx.settings.weightEdits?.filter(e => e.id === ex.id && e.date <= date).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).pop(),
    }),
  }
}

// ---------- discovery ----------

/** The setup number an exercise's starting weight comes from. null = pull-ups, which have their own question. */
export function numberFor(id: string): keyof Maxes | 'bodyWeight' | null {
  if (id === 'pull-up') return null
  const ex = exercise(id)
  if (ex.start) return 'of' in ex.start ? ex.start.of : 'bodyWeight'
  const whole = Object.values(EXERCISES).find(e => e.single === id)
  if (whole) return numberFor(whole.id)
  // A stand-in goes with the exercise it replaces.
  const slot = Object.values(SLOTS).find(s => s.options.includes(id))
  const replaced = slot?.options.map(exercise).find(o => o.load === 'weight' && o.start)
  return replaced ? numberFor(replaced.id) : 'bodyWeight'
}

/** Follows a lift answered with "I don't know". What goes by body weight only does when all three are unknown. */
export function isUnknown(id: string, profile: Profile): boolean {
  const unknown = profile.discovery?.unknown ?? [], n = unknown.length ? numberFor(id) : null
  return n != null && (n === 'bodyWeight' ? unknown.length === 3 : unknown.includes(n))
}

const setByHand = (id: string, ctx: Ctx) => !!ctx.settings.levelEdits?.some(e => e.lift === id) || !!ctx.settings.weightEdits?.some(e => e.id === id)

const trainedNormally = (id: string, ctx: Ctx) => recordsFor(id, ctx.sessions).some(r => !r.scheme.find && !r.pain && doneSets(r.sets).length)

/** Still finding this weight: the first two weeks (and practice before them), and as long after that as it takes. */
export const finding = (id: string, week: number, ctx: Ctx): boolean =>
  exercise(id).load !== 'none' && isUnknown(id, ctx.profile) && !setByHand(id, ctx) && ((week <= 2 && !ctx.profile.discovery!.done && !trainedNormally(id, ctx)) || unknownWeight(id, ctx))

/** Nothing to go on yet for this exercise: no found weight, no normal session, nothing typed in. */
export function unknownWeight(id: string, ctx: Ctx): boolean {
  const ex = exercise(id)
  if (ex.load === 'none') return false
  if (setByHand(id, ctx)) return false
  const logged = recordsFor(id, ctx.sessions).filter(r => doneSets(r.sets).length && !r.pain)
  return !logged.some(r => !r.scheme.find) && foundWeight(logged, ex, stepFor(ex, ctx.settings), limitFor(ex, ctx.settings)?.at).weight == null
}

/** Find a weight, or confirm the one found. */
export function findPlan(slot: Slot, exerciseId: string, week: number, date: ISODate, ctx: Ctx, again = false): Resolved {
  const ex = exercise(exerciseId)
  const base = schemeFor(slot, ex, clampWeek(week), 'normal')
  const sessions = ctx.sessions.filter(s => s.performedOn <= date)
  const limit = limitFor(ex, ctx.settings)?.at
  const f = foundWeight(recordsFor(exerciseId, sessions), ex, stepFor(ex, ctx.settings), limit)
  const confirm = f.weight != null && !again
  const scheme: Scheme = {
    ...base, ...(base.main ? { sets: 3, lo: 8, hi: 8 } : {}), rir: base.unit === 'reps' ? [2, 3] : null, amrap: false, fastWindow: false, find: confirm ? 'confirm' : 'ramp',
  }
  const light = confirm ? f.weight : f.weight ?? f.from ?? firstTouch(ex, ctx.bodyWeight)
  const weight = light != null && limit != null ? Math.min(light, limit) : light
  const why = confirm ? `${week === 2 ? 'Your week-1 weight.' : 'The weight you found.'} Do every set here.`
    : `${f.from != null ? 'Carry on from your last set.' : 'Start light. You can always go up.'}${ex.first?.note && (weight ?? 0) <= 45 ? ` ${ex.first.note}` : ''}`
  return { exerciseId, scheme, target: { weight, move: 'find', why, last: null } }
}

export interface Resolved { exerciseId: string; scheme: Scheme; target: Target; level?: Level; stack?: StackSwitch }

/**
 * The exercise and weight to really do. When the target passes the machine's weight stack, the
 * one-sided version takes over at half the weight and progresses from its own log after that.
 */
export function resolveSlot(slot: Slot, exerciseId: string, week: number, date: ISODate, ctx: Ctx, preview = false): Resolved {
  const ex = exercise(exerciseId)
  if (finding(exerciseId, week, ctx)) return findPlan(slot, exerciseId, week, date, ctx)
  const plain = targetForSlot(slot, exerciseId, week, date, ctx, preview)
  const max = stackMaxFor(ex, ctx.settings)
  if (!ex.single || !max) return { exerciseId, ...plain }

  const latest = [...ctx.sessions].filter(s => s.performedOn <= date).sort(byTime).flatMap(s => s.entries)
    .filter(e => nowId(e.slotId) === nowId(slot.id) && (e.exerciseId === ex.id || e.stack?.from === ex.id) && e.sets.some(x => x.done)).pop()
  const stays = !!latest?.stack && latest.stack.max >= max // until the machine's limit is raised
  const wanted = targetForSlot(slot, exerciseId, week, date, { ...ctx, settings: { ...ctx.settings, stackMax: {} } }, preview).target.weight ?? 0
  if (!stays && wanted <= max) return { exerciseId, ...plain }

  const one = targetForSlot(slot, ex.single, week, date, ctx, preview)
  const stack = { from: ex.id, max }
  const known = recordsFor(ex.single, ctx.sessions).some(r => r.date <= date && !r.pain && !r.scheme.deload && r.sets.some(s => s.done))
  if (known) return { exerciseId: ex.single, ...one, stack }
  const why = `${lb(wanted)} is past the ${num(max)} lb stack, so it is one ${exercise(ex.single).per === 'leg' ? 'leg' : 'arm'} at a time at half the weight.`
  return { exerciseId: ex.single, scheme: one.scheme, level: one.level, target: { weight: Math.min(max, Math.max(5, roundDown5(wanted / 2))), move: 'stack', why, last: null }, stack }
}

// ---------- a whole workout ----------

export interface PlannedItem extends Pick, Resolved { slot: Slot }

export function planDay(kind: DayKind, week: number, date: ISODate, ctx: Ctx, preview = false): PlannedItem[] {
  const taken: string[] = []
  return dayPlan(kind, week, ctx).slots.map(slot => {
    const pick = pickExercise(slot, ctx, taken)
    if (!pick.missingGear) taken.push(pick.exerciseId)
    return { slot, ...pick, ...resolveSlot(slot, pick.exerciseId, week, date, ctx, preview) }
  })
}

export const newEntry = (slotId: string, exerciseId: string, scheme: Scheme, target: Target, stack?: StackSwitch, level?: Level): Entry => ({
  id: `${slotId}:${exerciseId}`, slotId, exerciseId, scheme, target: target.weight, move: target.move, why: target.why,
  sets: Array.from({ length: scheme.find === 'ramp' ? 1 : scheme.sets }, () => ({ weight: target.weight, reps: null, done: false })),
  ...(stack ? { stack } : {}),
  ...(level ? { level: level.level } : {}),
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
  /** What next time asks for. */
  scheme: Scheme
  why: string
  /** ★ lifts: the level before and after this session. */
  level?: { from: number; to: number; first: boolean; missed: boolean; dropped: boolean; plus: boolean }
}

/** What happens next time for everything in a session, using only the log up to and including it. */
export function summarize(session: Session, ctx: Ctx): NextTime[] {
  const upTo = ctx.sessions.filter(s => s.id !== session.id && byTime(s, session) < 0)
  const withThis = [...upTo, session]
  return session.entries.filter(e => e.pain || e.sets.some(s => s.done)).map(entry => {
    const done = entry.sets.flatMap(s => (s.done && s.weight != null ? [s.weight] : []))
    const used = done.length ? Math.max(...done) : entry.target
    const { target, exerciseId, scheme } = resolveSlot(nowSlot(entry.slotId), entry.stack?.from ?? entry.exerciseId, session.week + 1, addDays(session.performedOn, 7), { ...ctx, sessions: withThis })
    const weight = target.weight
    const change = exerciseId !== entry.exerciseId ? 'up' : weight == null || used == null || weight === used ? 'same' : weight > used ? 'up' : 'down'
    const now = entry.scheme.main && !entry.scheme.deload && !entry.pain ? levelOf(entry.exerciseId, { ...ctx, sessions: withThis }) : null
    const point = now?.history.filter(p => p.date === session.performedOn && p.what !== 'edit').pop()
    return {
      entry, exerciseId, name: exercise(exerciseId).name, change, weight, scheme,
      why: entry.pain ? 'Stopped for pain. The swap comes up first next time, and this never counts as a miss.' : target.why,
      ...(point ? { level: { from: point.from, to: point.level, first: now!.history.length === 1, missed: point.what === 'miss', dropped: point.what === 'down', plus: !!scheme.plus } } : {}),
    }
  })
}

// ---------- the week ----------

export const dateOf = (week: number, kind: DayKind, start: ISODate) => addDays(weekStart(week, start), DAY_KINDS.indexOf(kind))
export const sessionOn = (id: ISODate, sessions: Session[]) => sessions.find(s => s.id === id)
const finished = (week: number, kind: DayKind, ctx: Ctx) => !!sessionOn(dateOf(week, kind, ctx.profile.startDate), ctx.sessions)?.finishedAt

/** Nothing left to ask about: done, or skipped on purpose. */
const settled = (week: number, kind: DayKind, ctx: Ctx) => finished(week, kind, ctx) || !!ctx.skipped?.includes(dateOf(week, kind, ctx.profile.startDate))

/** The earliest lift this week whose day has passed and which is neither finished nor skipped on purpose. */
export function skippedLift(week: number, today: ISODate, ctx: Ctx): DayKind | null {
  if (week < 1 || week > 52) return null
  const holiday = HOLIDAY_WEEKS.includes(week)
  if (holiday && weekIsOld(week, ctx)) return null
  return LIFT_DAYS.slice(0, holiday ? 2 : 3).find(k => dateOf(week, k, ctx.profile.startDate) < today && !settled(week, k, ctx)) ?? null
}

/** A lift that should come before this one in the same week (Upper → Lower → Full body). */
export function liftBefore(kind: DayKind, week: number, ctx: Ctx): DayKind | null {
  if (week < 1 || HOLIDAY_WEEKS.includes(week)) return null
  return LIFT_DAYS.slice(0, Math.max(0, LIFT_DAYS.indexOf(kind))).find(k => !settled(week, k, ctx)) ?? null
}

/** Holiday weeks: two lifts and one run are the whole job, so the rest is extra. */
export function isOptional(kind: DayKind, week: number, ctx: Ctx): boolean {
  if (!HOLIDAY_WEEKS.includes(week) || kind === 'sun') return false
  if (LIFT_DAYS.includes(kind) && !weekIsOld(week, ctx)) return kind === 'C'
  const others = (ks: DayKind[]) => ks.filter(k => k !== kind && finished(week, k, ctx)).length
  return LIFT_DAYS.includes(kind) ? others(LIFT_DAYS) >= 2 : kind === 'thu' || others(RUN_DAYS) >= 1
}

/** Holiday weeks: accessories from the normal days that nobody has done yet this week. */
export function extrasFor(session: Session, ctx: Ctx): Slot[] {
  if (!HOLIDAY_WEEKS.includes(session.week) || !session.name || !LIFT_DAYS.includes(session.kind)) return []
  const done = new Set(ctx.sessions.filter(s => s.programStart === session.programStart && s.week === session.week).flatMap(s => s.entries.filter(e => s.id === session.id || e.sets.some(x => x.done)).map(e => e.slotId)))
  return EXTRAS.filter(s => !done.has(s.id))
}
