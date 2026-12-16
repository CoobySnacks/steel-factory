import type { Adjustment, ISODate, Profile, Session, WaistLog, WeighIn } from '../types'
import { ADJUST_CARBS, ADJUST_KCAL, CUT_FLOOR, FOOD, REFERENCE_WEIGHT, type Macros } from '../data/food'
import { HOLIDAY_WEEKS, type Block } from '../data/program'
import { addDays, blockOf, diffDays, weekday, weekOf, weekStart } from './calendar'
import { avg7, stalledLifts } from './stats'

const r10 = (x: number) => Math.round(x / 10) * 10

/** The plan is written for one body weight. Everyone else gets the same plan in proportion. */
export function scaleMacros(m: Macros, bodyWeight: number): Macros {
  const k = bodyWeight / REFERENCE_WEIGHT
  return { kcal: r10(m.kcal * k), protein: Math.round(m.protein * k), carbs: Math.round(m.carbs * k), fat: Math.round(m.fat * k) }
}

/** Confirmed changes count only inside the block they were made in. */
export const blockAdjust = (adj: Adjustment[], blockId: string, programStart: ISODate) =>
  adj.filter(a => a.accepted && a.blockId === blockId && a.programStart === programStart).reduce((s, a) => s + a.kcal, 0)

const carbsFor = (kcal: number) => Math.round((kcal / ADJUST_KCAL) * ADJUST_CARBS)

export interface MealMacros { protein: number; carbs: number; fat: number }
export interface DayFood { block: Block; day: Macros; weekend: boolean; meals: MealMacros[]; change: number }

export function foodFor(date: ISODate, profile: Profile, adj: Adjustment[]): DayFood {
  const block = blockOf(weekOf(date, profile.startDate))
  const plan = FOOD[block.id]
  const weekend = weekday(date) >= 5 && !!plan.weekend
  const ref = weekend ? plan.weekend! : plan.weekday
  const change = blockAdjust(adj, block.id, profile.startDate)
  const base = scaleMacros(ref, profile.bodyWeight)
  const day = { ...base, kcal: base.kcal + change, carbs: Math.max(0, base.carbs + carbsFor(change)) }
  // Weekend extras go to lunch and dinner. Confirmed changes come out of carbs in proportion.
  const k = profile.bodyWeight / REFERENCE_WEIGHT
  const extraC = (ref.carbs - plan.weekday.carbs) / 2, extraF = (ref.fat - plan.weekday.fat) / 2
  const raw = plan.meals.map(([p, c, f], i) => {
    const big = i === 2 || i === 4 ? 1 : 0
    return { protein: p * k, carbs: (c + big * extraC) * k, fat: (f + big * extraF) * k }
  })
  const rawCarbs = raw.reduce((s, m) => s + m.carbs, 0)
  const meals = raw.map(m => ({ protein: Math.round(m.protein), carbs: Math.round((m.carbs * day.carbs) / rawCarbs), fat: Math.round(m.fat) }))
  return { block, day, weekend, meals, change }
}

export interface Suggestion { kcal: number; reason: string; sunday: ISODate; blockId: Block['id'] }
export interface FoodLog { profile: Profile; weighins: WeighIn[]; waist: WaistLog[]; adjustments: Adjustment[]; sessions: Session[] }

/** The Sunday check. Uses 7-day averages only. Nothing changes until the person confirms. */
export function suggestion(today: ISODate, { profile, weighins, waist, adjustments, sessions }: FoodLog): Suggestion | null {
  const start = profile.startDate
  const sunday = addDays(today, -((weekday(today) + 1) % 7)) // today if it is Sunday, else the last one
  const week = weekOf(sunday, start)
  if (week < 3 || week > 52) return null
  const block = blockOf(week)
  if (week - block.from + 1 < 3 || blockOf(weekOf(today, start)).id !== block.id) return null

  const mine = adjustments.filter(a => a.programStart === start && a.blockId === block.id)
  if (mine.some(a => a.date >= sunday)) return null // already answered this week
  if (mine.some(a => a.accepted && diffDays(sunday, a.date) < 14)) return null // give a change two weeks to show

  // The first two weeks of the year are water and settling in, so they are left out of every average.
  const settled = weighins.filter(w => w.date >= weekStart(3, start))
  const at = (daysAgo: number) => avg7(settled, addDays(sunday, -daysAgo))
  const now = at(0), w1 = at(7), w2 = at(14), w3 = at(21)
  const out = (kcal: number, reason: string): Suggestion => ({ kcal, reason, sunday, blockId: block.id })
  const blockStart = weekStart(block.from, start)

  if (block.id === 'spring') {
    if (now == null || w1 == null) return null
    const last = now - w1
    if (last < -1) return out(ADJUST_KCAL, `Your average fell ${(-last).toFixed(1)} lb this week, faster than 1 lb. Eat a little more to protect your strength.`)
    if (w2 == null || last <= -0.5 || w1 - w2 <= -0.5) return null
    const current = scaleMacros(FOOD.spring.weekday, profile.bodyWeight).kcal + blockAdjust(adjustments, 'spring', start)
    const kcal = Math.max(-ADJUST_KCAL, r10((CUT_FLOOR * profile.bodyWeight) / REFERENCE_WEIGHT) - current)
    return kcal < 0 ? out(kcal, 'Your average has dropped less than 0.5 lb a week for two weeks.') : null
  }

  if (block.id === 'summer') {
    const startAvg = avg7(weighins, addDays(blockStart, 6))
    if (startAvg == null || now == null || w1 == null) return null
    const a = now - startAvg, b = w1 - startAvg
    const text = (side: string) => `Your average has been more than 1.5 lb ${side} your block-start weight (${startAvg.toFixed(1)}) for two weeks.`
    if (a > 1.5 && b > 1.5) return out(-ADJUST_KCAL, text('over'))
    if (a < -1.5 && b < -1.5) return out(ADJUST_KCAL, text('under'))
    return null
  }

  // Build blocks
  const tape = waist.filter(w => w.date >= addDays(blockStart, -1) && w.date <= sunday).sort((a, b) => a.date.localeCompare(b.date))
  const grown = tape.length > 1 ? tape[tape.length - 1].inches - tape[0].inches : 0
  if (grown >= 0.5) return out(-ADJUST_KCAL, `Your waist is up ${grown.toFixed(1)} in since this block started.`)
  if (now == null) return null
  const top = block.id === 'winter' ? 0.5 : 0.25
  if (w2 != null && (now - w2) / 2 > top + 0.05) {
    return out(-ADJUST_KCAL, `You are gaining ${((now - w2) / 2).toFixed(1)} lb a week, faster than the ${top} lb this block calls for.`)
  }
  // Flat is a problem in the winter, when the goal is weight. In the fall, flat is on target (0 to +0.25)
  // unless the lifts have stopped climbing too. Holiday weeks are too light to judge lifts by.
  if (w3 == null) return null
  const rate = (now - w3) / 3
  if (block.id === 'winter') return rate <= 0.05 ? out(ADJUST_KCAL, 'Your average has been flat or falling for three weeks.') : null
  if (rate < -0.05) return out(ADJUST_KCAL, 'Your average has been falling for three weeks.')
  if (rate <= 0.05 && !HOLIDAY_WEEKS.includes(week)) {
    const { compared, stalled } = stalledLifts(sessions, start, week)
    if (compared >= 2 && stalled > compared / 2) return out(ADJUST_KCAL, `Your weight has been flat for three weeks and ${stalled} of your ${compared} main lifts have stopped going up.`)
  }
  return null
}
