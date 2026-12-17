import type { Unit } from '../types'

export interface Exercise {
  id: string
  name: string
  /** Any one of these sets of equipment is enough. Empty = no equipment. */
  needs: string[][]
  /** weight = a load in lb. added = load on top of body weight. none = body weight only. */
  load: 'weight' | 'added' | 'none'
  perHand?: boolean
  per?: 'side' | 'leg'
  /** Loaded on a 45 lb bar, so the app shows plates per side. */
  barbell?: boolean
  step: number
  /** Weight goes up and down by the main rules. Off for carries and stability work. */
  progresses: boolean
  /** Carries and stability work with a load: up one step after this many clean sessions in a row. */
  steady?: number
  /** Body-weight stability work: how to make it harder once the top is reached. */
  harder?: string
  /** Heaviest version there is, when the gym has a limit of its own. */
  max?: number
  /** Barbell lift done inside the rack. */
  safety?: boolean
  /** The one-sided version, for when the weight stack runs out. */
  single?: string
  /** If this one hurts, these load the same joint and are skipped too. */
  alsoHurts?: string[]
  /** Starting weight = k × this onboarding number. */
  start?: { of: 'squat' | 'bench' | 'press' | 'bodyWeight'; k: number } | { fixed: number }
  /** Discovery: first-touch weight = k × body weight, and never less than min. */
  first?: { k: number; min?: number; note?: string }
  /** Logged as plates only, so the lightest is nothing at all. */
  noPlates?: boolean
  /** Ceiling for a converted starting weight, for moves that are limited by holding the weight. */
  startMax?: number
  /** Uses the Romanian deadlift cap from Settings. */
  capped?: boolean
  /** Some stand-ins are counted differently from the exercise they replace. */
  unit?: { unit: Unit; lo: number; hi: number }
  cue?: string
  /** Rounds of 20 seconds on, 40 seconds off. */
  sprint?: boolean
}

type Opt = Partial<Omit<Exercise, 'id' | 'name' | 'needs'>>
const ex = (id: string, name: string, needs: string | string[][], o: Opt = {}): Exercise => ({
  id, name, needs: typeof needs === 'string' ? (needs ? [[needs]] : []) : needs,
  load: 'weight', step: 5, progresses: true, ...o,
})
const S = (k: number) => ({ of: 'squat' as const, k })
const B = (k: number) => ({ of: 'bench' as const, k })
const P = (k: number) => ({ of: 'press' as const, k })
const W = (k: number) => ({ of: 'bodyWeight' as const, k })

const BAR_NOTE = 'If the empty bar is too heavy, use a fixed-weight barbell or dumbbells.'

const LIST: Exercise[] = [
  // Squat and leg
  ex('back-squat', 'Back squat', 'rack', { barbell: true, safety: true, start: S(0.72), first: { k: 0.35, min: 45 } }),
  ex('front-squat', 'Front squat', 'rack', { barbell: true, safety: true, start: S(0.5), first: { k: 0, min: 45, note: BAR_NOTE } }),
  ex('smith-squat', 'Smith machine squat', 'smith', { step: 10, noPlates: true }),
  ex('leg-press', 'Leg press', 'legpress', { step: 10, start: S(0.85), single: 'leg-press-single', first: { k: 0.5 } }),
  ex('leg-press-single', 'Single-leg leg press', 'legpress', { per: 'leg', first: { k: 0.25 } }),
  ex('goblet-squat', 'Kettlebell goblet squat', [['kettlebells'], ['dumbbells']], { startMax: 50, first: { k: 0.1 } }),
  ex('goblet-squat-heels', 'Kettlebell goblet squat, heels raised', [['kettlebells'], ['dumbbells']], { startMax: 50, first: { k: 0.1 } }),
  ex('leg-extension', 'Leg extension', 'legcombo', { start: S(0.32), single: 'leg-extension-single', first: { k: 0.25 } }),
  ex('leg-extension-single', 'Single-leg leg extension', 'legcombo', { per: 'leg', first: { k: 0.12 } }),
  ex('seated-leg-curl', 'Seated leg curl', 'legcombo', { start: S(0.29), single: 'single-leg-curl', first: { k: 0.2 } }),
  ex('single-leg-curl', 'Single-leg leg curl', 'legcombo', { per: 'leg', start: S(0.13), first: { k: 0.1 } }),
  ex('rdl', 'Romanian deadlift', 'rack', { barbell: true, capped: true, start: S(0.43), cue: 'Keep your back flat the whole time. Stop going down when the back of your thighs feels tight.', first: { k: 0, min: 45, note: BAR_NOTE } }),
  ex('db-rdl', 'Dumbbell Romanian deadlift', 'dumbbells', { perHand: true, capped: true, first: { k: 0.1 } }),
  ex('single-leg-rdl', 'Single-leg Romanian deadlift', [['dumbbells'], ['kettlebells']], { perHand: true, per: 'leg', startMax: 20, cue: 'Keep your hips level. If you wobble, use one weight and hold on to something with your other hand.', first: { k: 0.05 } }),
  ex('split-squat', 'Bulgarian split squat', [['dumbbells', 'benches'], ['kettlebells', 'benches']], { perHand: true, per: 'leg', startMax: 25, cue: 'Lean forward a little to feel it more in your glutes.', first: { k: 0.05 } }),
  ex('smith-hip-thrust', 'Smith machine hip thrust', [['smith', 'benches']], { step: 10, start: S(0.6), cue: 'Log the plates only, not the bar.', noPlates: true }),
  ex('hip-thrust', 'Barbell hip thrust', [['rack', 'benches']], { barbell: true, step: 10, start: S(0.6), first: { k: 0, min: 45, note: BAR_NOTE } }),
  ex('smith-calf-raise', 'Smith machine calf raise', 'smith', { step: 10, start: S(0.3), noPlates: true }),
  ex('calf-press', 'Calf press on the leg press', 'legpress', { step: 10, start: S(0.58), single: 'calf-press-single', first: { k: 0.5 } }),
  ex('calf-press-single', 'Single-leg calf press on the leg press', 'legpress', { per: 'leg', first: { k: 0.25 } }),
  // Press
  ex('bench-press', 'Barbell bench press', [['rack', 'benches']], { barbell: true, safety: true, start: B(0.72), first: { k: 0.3, min: 45 } }),
  ex('db-bench', 'Dumbbell bench press', [['dumbbells', 'benches']], { perHand: true, start: B(0.28), first: { k: 0.1 } }),
  ex('incline-db-press', 'Incline dumbbell press', [['dumbbells', 'benches']], { perHand: true, start: B(0.23), first: { k: 0.1 } }),
  ex('chest-press', 'Chest press machine', 'chestpress', { single: 'chest-press-single', first: { k: 0.3 } }),
  ex('chest-press-single', 'Single-arm chest press machine', 'chestpress', { per: 'side', first: { k: 0.15 } }),
  ex('overhead-press', 'Standing barbell overhead press', 'rack', { barbell: true, start: P(0.72), first: { k: 0, min: 45, note: BAR_NOTE } }),
  ex('seated-db-press', 'Seated dumbbell press', [['dumbbells', 'benches']], { perHand: true, first: { k: 0.1 } }),
  ex('smith-press', 'Smith machine press', [['smith', 'benches']], { noPlates: true }),
  ex('cable-lateral', 'Cable lateral raise', 'cable', { start: B(0.05) }),
  ex('db-lateral', 'Dumbbell lateral raise', 'dumbbells', { perHand: true, start: B(0.07) }),
  // Pull
  ex('pull-up', 'Pull-ups, neutral grip', 'pullup', { load: 'added', cue: 'Start with just your body weight. To add weight later, hold a dumbbell between your feet.' }),
  ex('lat-pulldown', 'Lat pulldown', 'pulldown', { start: W(0.7), single: 'lat-pulldown-single', first: { k: 0.35 } }),
  ex('lat-pulldown-neutral', 'Lat pulldown, close neutral grip', 'pulldown', { start: W(0.7), single: 'lat-pulldown-single', first: { k: 0.35 } }),
  ex('lat-pulldown-single', 'Single-arm lat pulldown', 'pulldown', { per: 'side', first: { k: 0.17 } }),
  ex('low-row', 'Low row machine', 'lowrow', { start: B(0.55), single: 'low-row-single', first: { k: 0.3 } }),
  ex('low-row-single', 'Single-arm low row machine', 'lowrow', { per: 'side', first: { k: 0.15 } }),
  ex('chest-supported-row', 'Chest-supported dumbbell row', [['dumbbells', 'benches']], { perHand: true, cue: 'Keep your chest on the bench the whole time.', first: { k: 0.1 } }),
  ex('db-row', 'Single-arm dumbbell row', 'dumbbells', { per: 'side', start: B(0.3), first: { k: 0.1 } }),
  ex('reverse-fly', 'Reverse fly machine', 'fly', { start: B(0.27), single: 'reverse-fly-single', first: { k: 0.15 } }),
  ex('reverse-fly-single', 'Single-arm reverse fly machine', 'fly', { per: 'side', first: { k: 0.07 } }),
  ex('face-pull', 'Cable face pull', 'cable', { first: { k: 0.1 } }),
  ex('db-reverse-fly', 'Bent-over dumbbell reverse fly', 'dumbbells', { perHand: true, startMax: 15 }),
  // Arms
  ex('ez-curl', 'EZ-bar curl', 'ezbar', { start: B(0.27), first: { k: 0.15 } }),
  ex('db-curl', 'Dumbbell curl', 'dumbbells', { perHand: true, first: { k: 0.08 } }),
  ex('incline-curl', 'Incline dumbbell curl', [['dumbbells', 'benches']], { perHand: true, start: B(0.12), first: { k: 0.08 } }),
  ex('hammer-curl', 'Hammer curl', 'dumbbells', { perHand: true, start: B(0.14), first: { k: 0.08 } }),
  ex('rope-pushdown', 'Rope pushdown', 'cable', { start: B(0.23), single: 'pushdown-single', first: { k: 0.15 } }),
  ex('bar-pushdown', 'Straight-bar pushdown', 'cable', { start: B(0.27), single: 'pushdown-single', first: { k: 0.15 } }),
  ex('pushdown-single', 'Single-arm pushdown', 'cable', { per: 'side', first: { k: 0.07 } }),
  ex('cable-oh-triceps', 'Overhead cable triceps extension', 'cable', { start: B(0.18), single: 'cable-oh-triceps-single', first: { k: 0.15 } }),
  ex('cable-oh-triceps-single', 'Single-arm overhead cable triceps extension', 'cable', { per: 'side', first: { k: 0.07 } }),
  ex('db-oh-triceps', 'Dumbbell overhead triceps extension', 'dumbbells', { cue: 'One dumbbell, both hands.', first: { k: 0.15 } }),
  // Core and conditioning
  ex('bird-dog', 'Bird dog', '', { load: 'none', per: 'side', progresses: false, harder: 'Make it harder: hold each rep longer, up to 10 seconds.', cue: 'Slow, with a 2-second hold.' }),
  ex('cable-crunch', 'Cable crunch', 'cable', { start: W(0.47), first: { k: 0.2 } }),
  ex('db-crunch', 'Weighted crunch', 'dumbbells', { startMax: 25, cue: 'Hold one dumbbell at your chest.' }),
  ex('hanging-knee-raise', 'Hanging knee raise', 'pullup', { load: 'none' }),
  ex('lying-leg-raise', 'Lying leg raise', '', { load: 'none' }),
  ex('pallof', 'Pallof press', 'cable', { per: 'side', progresses: false, steady: 3, start: W(0.12) }),
  ex('side-plank', 'Side plank', '', { load: 'none', per: 'side', progresses: false, harder: 'Make it harder, not longer: lift the top leg.', unit: { unit: 'sec', lo: 30, hi: 45 } }),
  ex('battle-ropes', 'Battle ropes', 'ropes', { load: 'none', progresses: false, alsoHurts: ['ski-sprint'], sprint: true }),
  ex('ski-sprint', 'SkiErg sprints', 'skierg', { load: 'none', progresses: false, sprint: true }),
  ex('bike-sprint', 'Bike sprints', 'bike', { load: 'none', progresses: false, sprint: true }),
  ex('rower-sprint', 'Rower sprints', 'rower', { load: 'none', progresses: false, sprint: true }),
  ex('carry', 'Farmer’s carry', [['dumbbells'], ['kettlebells']], { perHand: true, progresses: false, steady: 3, start: W(0.41), cue: 'Tall posture, short quick steps.', first: { k: 0.08 } }),
  ex('ab-wheel', 'Ab wheel rollout', 'abwheel', { load: 'none', cue: 'A short roll is fine at first.' }),
  ex('front-plank', 'Front plank', '', { load: 'none', progresses: false, harder: 'Make it harder, not longer: lift one foot, or reach one arm forward.', unit: { unit: 'sec', lo: 30, hi: 60 } }),
  ex('dead-bug-ball', 'Dead bug holding a medicine ball', 'medball', { per: 'side', step: 2, progresses: false, steady: 3, max: 20, start: { fixed: 10 }, first: { k: 0, min: 4 } }),
  ex('dead-bug', 'Dead bug', '', { load: 'none', per: 'side', progresses: false, harder: 'Make it harder: take 5 seconds on each rep.' }),
]

export const EXERCISES: Record<string, Exercise> = Object.fromEntries(LIST.map(e => [e.id, e]))
/** "Back squat, Front squat and Low row machine" */
export const namesOf = (ids: string[]) => ids.map(i => exercise(i).name).join(', ').replace(/, ([^,]*)$/, ' and $1')

export const exercise = (id: string): Exercise => {
  const e = EXERCISES[id]
  if (!e) throw new Error(`Unknown exercise ${id}`)
  return e
}

/** The ★ lifts charted on Progress. */
export const MAIN_LIFTS = ['back-squat', 'bench-press', 'overhead-press', 'front-squat', 'low-row', 'pull-up']
