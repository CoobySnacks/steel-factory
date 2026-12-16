import type { DayKind, ISODate } from '../types'
import { BLOCKS, PHASES, type Block, type Phase } from '../data/program'

const DAY = 86_400_000
const toMs = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
const fromMs = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10)

export const addDays = (d: ISODate, n: number): ISODate => fromMs(toMs(d) + n * DAY)
export const diffDays = (later: ISODate, earlier: ISODate) => Math.round((toMs(later) - toMs(earlier)) / DAY)

/** 0 = Monday … 6 = Sunday */
export const weekday = (d: ISODate) => (new Date(toMs(d)).getUTCDay() + 6) % 7
export const mondayOf = (d: ISODate) => addDays(d, -weekday(d))
/** The program starts the day someone signs up: week 1 is that week. Sunday is a rest day, so then it is the week that starts tomorrow. */
export const startFor = (d: ISODate) => (weekday(d) === 6 ? addDays(d, 1) : mondayOf(d))

export const localToday = (now = new Date()): ISODate =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

export const dayOfYear = (d: ISODate) => diffDays(d, `${d.slice(0, 4)}-01-01`) + 1

/** Program week for a date. 0 or less = not started, 53 or more = year finished. */
export const weekOf = (d: ISODate, start: ISODate) => Math.floor(diffDays(d, start) / 7) + 1
export const weekStart = (week: number, start: ISODate) => addDays(start, (week - 1) * 7)

export const clampWeek = (w: number) => Math.min(52, Math.max(1, w))
export const blockOf = (week: number): Block => BLOCKS.find(b => week >= b.from && week <= b.to) ?? BLOCKS[week < 1 ? 0 : BLOCKS.length - 1]
export const phaseOf = (week: number): Phase => PHASES.find(p => week >= p.from && week <= p.to) ?? PHASES[week < 1 ? 0 : PHASES.length - 1]

export const DAY_KINDS: DayKind[] = ['A', 'tue', 'B', 'thu', 'C', 'sat', 'sun']
export const kindOf = (d: ISODate): DayKind => DAY_KINDS[weekday(d)]

const fmt = (d: ISODate, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(toMs(d))
export const shortDate = (d: ISODate) => fmt(d, { month: 'short', day: 'numeric' })
export const longDate = (d: ISODate) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })
export const dayName = (d: ISODate) => fmt(d, { weekday: 'long' })

interface Placed { id: ISODate; programStart: ISODate; week: number; real?: true }
/** Done before the year began, to learn the weights. */
export const isPractice = (s: Placed) => s.id < s.programStart && !s.real
/** Puts a workout on the calendar of a moved start date. What was not practice does not become practice. */
export function moveStart(s: Placed, start: ISODate) {
  if (s.id >= s.programStart) s.real = true
  s.programStart = start
  s.week = weekOf(s.id, start)
}
