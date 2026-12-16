import type { RunPlan } from '../types'

export interface IntervalDef {
  id: string
  rounds: number
  work: number // seconds
  rest: number
  effort: 'fast' | 'hard'
  label: string
  detail: string
}

export const INTERVALS: Record<string, IntervalDef> = {
  '6x1': { id: '6x1', rounds: 6, work: 60, rest: 120, effort: 'fast', label: '6 × 1 min fast', detail: '1 min fast, 2 min jog' },
  '5x2': { id: '5x2', rounds: 5, work: 120, rest: 120, effort: 'fast', label: '5 × 2 min fast', detail: '2 min fast, 2 min jog' },
  '4x4': { id: '4x4', rounds: 4, work: 240, rest: 180, effort: 'hard', label: '4 × 4 min hard', detail: '4 min hard, 3 min jog' },
  '5x3': { id: '5x3', rounds: 5, work: 180, rest: 120, effort: 'hard', label: '5 × 3 min hard', detail: '3 min hard, 2 min jog' },
}
export const ROPES = { rounds: 8, work: 20, rest: 40 }

const easy = (miles: number, optional = false): RunPlan => ({ type: 'easy', miles, label: `${miles} mi easy`, ...(optional ? { optional } : {}) })
const long = (miles: number, milesMax?: number, label?: string): RunPlan => ({ type: 'long', miles, ...(milesMax ? { milesMax } : {}), label: label ?? (milesMax ? `${miles}–${milesMax} mi` : `${miles} mi`) })
const rounds = (id: string): RunPlan => ({ type: 'interval', miles: null, interval: id, label: INTERVALS[id].label })
const fiveK = (label: string): RunPlan => ({ type: '5k', miles: 3.1, label })

export interface RunWeek { tue: RunPlan; thu: RunPlan; sat: RunPlan }
const ROWS: { from: number; to: number; runs: RunWeek }[] = [
  { from: 1, to: 2, runs: { tue: easy(1.5), thu: easy(1.5), sat: long(2) } },
  { from: 3, to: 4, runs: { tue: easy(2), thu: easy(1.5), sat: long(2.5) } },
  { from: 5, to: 6, runs: { tue: rounds('6x1'), thu: easy(2), sat: long(3.1, undefined, '3.1 mi (5K)') } },
  { from: 7, to: 8, runs: { tue: rounds('5x2'), thu: easy(2), sat: long(3.5) } },
  { from: 9, to: 10, runs: { tue: rounds('4x4'), thu: easy(2.5), sat: long(4) } },
  { from: 11, to: 12, runs: { tue: rounds('4x4'), thu: easy(2.5), sat: long(4.5) } },
  { from: 13, to: 13, runs: { tue: easy(2), thu: easy(1.5), sat: fiveK('5K check, steady') } },
  { from: 14, to: 22, runs: { tue: rounds('4x4'), thu: easy(3), sat: long(5) } },
  { from: 23, to: 23, runs: { tue: easy(2), thu: easy(2), sat: long(3) } },
  { from: 24, to: 28, runs: { tue: rounds('5x3'), thu: easy(3), sat: long(5, 6) } },
  { from: 29, to: 29, runs: { tue: easy(2), thu: easy(2), sat: long(3) } },
  { from: 30, to: 34, runs: { tue: rounds('5x3'), thu: easy(3), sat: long(5, 6) } },
  { from: 35, to: 35, runs: { tue: easy(2), thu: easy(2), sat: long(3) } },
  { from: 36, to: 46, runs: { tue: rounds('4x4'), thu: easy(2.5), sat: long(4) } },
  { from: 47, to: 47, runs: { tue: easy(2), thu: easy(2), sat: long(3) } },
  { from: 48, to: 50, runs: { tue: rounds('4x4'), thu: easy(2.5), sat: long(4) } },
  { from: 51, to: 52, runs: { tue: easy(2), thu: easy(2, true), sat: long(3) } },
]
export const TIMED_5K_WEEKS = [25, 30, 34]

export function runsForWeek(week: number): RunWeek {
  const w = Math.min(52, Math.max(1, week))
  const runs = ROWS.find(r => w >= r.from && w <= r.to)!.runs
  return TIMED_5K_WEEKS.includes(w) ? { ...runs, sat: fiveK('Timed 5K') } : runs
}

export const CROSS_TRAINING = [
  { id: 'stairmaster', name: 'Stairmaster' },
  { id: 'rower', name: 'Rower' },
  { id: 'bike', name: 'Bike' },
]
