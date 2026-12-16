import { useState } from 'react'
import { ChevronLeft, Settings as Gear } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BLOCKS } from '../data/program'
import { exercise, MAIN_LIFTS } from '../data/exercises'
import { addDays, shortDate, weekOf, weekStart } from '../engine/calendar'
import { fiveKs, timeText, weeklyMiles } from '../engine/runs'
import { avg7, combinedLevel, weeklyLevel, type WeekPoint } from '../engine/stats'
import { recapYears } from '../engine/wrapped'
import { useStore } from '../db/store'
import { FAT_NOTE } from '../ui/format'
import { go } from '../ui/router'
import { Levels } from './Levels'

const DIM = '#a3adb7', SEAM = '#2e353d', HOT = '#ff8a24'
const SHORT: Record<string, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', fall: 'Fall', strength: 'Str.' }

/** Round numbers for the scale: 4 or so evenly spaced lines. */
function scale(vals: number[], fromZero: boolean, time: boolean): number[] {
  const hi = Math.max(...vals), lo = fromZero ? 0 : Math.min(...vals)
  const want = Math.max(hi - lo, hi * 0.02) / 3
  const steps = time ? [15, 30, 60, 120, 300, 600] : [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500]
  const step = steps.find(x => x >= want) ?? steps[steps.length - 1]
  const first = Math.floor(lo / step), last = Math.max(first + 2, Math.ceil(hi / step))
  return Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step * 10) / 10)
}

function Chart({ title, unit, points, empty, bars, format = v => String(Math.round(v)), note }: {
  title: string; unit: string; points: WeekPoint[]; empty: string; bars?: boolean; format?: (v: number) => string; note?: string
}) {
  const start = useStore().profile.startDate
  const [table, setTable] = useState(false)
  const last = points[points.length - 1], first = points[0]
  const ticks = points.length ? scale(points.map(p => p.value), !!bars, format === timeText) : []
  const common = { data: points, margin: { top: 18, right: 8, left: 0, bottom: 0 } }
  const frame = <>
    <CartesianGrid vertical={false} stroke={SEAM} strokeOpacity={0.6} />
    <XAxis dataKey="week" type="number" domain={[0.5, 52.5]} ticks={[1, 13, 26, 39, 52]} tick={{ fill: DIM, fontSize: 12 }} stroke={SEAM} tickLine={false} height={22} allowDataOverflow />
    <YAxis width={46} domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} interval={0} tickFormatter={format} tick={{ fill: DIM, fontSize: 12 }} axisLine={false} tickLine={false} />
    {BLOCKS.map(b => <ReferenceLine key={b.id} x={b.from - 0.5} stroke="#56616c" strokeDasharray="2 4" label={{ value: SHORT[b.id], position: 'insideTopLeft', fill: DIM, fontSize: 11, dy: -18, dx: -3 }} />)}
    <Tooltip cursor={{ stroke: DIM, strokeOpacity: 0.5, fill: '#ffffff10' }} content={({ active, payload }) => {
      const p = active && payload?.[0]?.payload as WeekPoint | undefined
      return p ? <div className="rounded-lg bg-text px-3 py-2 text-sm text-ink"><strong>{format(p.value)} {unit}</strong><br />Week {Math.floor(p.week)}, {shortDate(weekStart(Math.floor(p.week), start))}</div> : null
    }} />
  </>
  return (
    <section className="mt-7">
      <div className="row items-baseline"><h2 className="section">{title}</h2>{last && <span className="text-lg font-semibold">{format(last.value)} <span className="text-sm font-normal text-dim">{unit}{!bars && points.length > 1 ? `, from ${format(first.value)}` : ''}</span></span>}</div>
      {note && <p className="text-sm text-dim">{note}</p>}
      {!points.length ? <p className="mt-1 text-dim">{empty}</p> : <>
        <div className="mt-2 h-48" role="img" aria-label={`${title}: ${points.length} weeks, latest ${format(last.value)} ${unit}`}>
          <ResponsiveContainer width="100%" height="100%">
            {bars
              ? <BarChart {...common} barSize={4}>{frame}<Bar dataKey="value" fill={HOT} radius={[3, 3, 0, 0]} isAnimationActive={false} /></BarChart>
              : <LineChart {...common}>{frame}<Line dataKey="value" stroke={HOT} strokeWidth={2} dot={points.length < 20 ? { r: 4, fill: HOT, stroke: '#0d0f11', strokeWidth: 2 } : false} activeDot={{ r: 6, stroke: '#0d0f11', strokeWidth: 2 }} isAnimationActive={false} /></LineChart>}
          </ResponsiveContainer>
        </div>
        <button className="min-h-11 text-sm text-blue underline underline-offset-4" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide the numbers' : 'Show the numbers'}</button>
        {table && <div className="divide">{[...points].reverse().map(p => <div key={p.week} className="row py-1.5 text-sm"><span className="text-dim">Week {Math.floor(p.week)}, {shortDate(weekStart(Math.floor(p.week), start))}</span><span>{format(p.value)} {unit}</span></div>)}</div>}
      </>}
    </section>
  )
}

export default function Progress() {
  const s = useStore()
  const start = s.profile.startDate
  const one = (v: number) => v.toFixed(1)
  const inYear = <T extends { date: string }>(x: T[]) => x.map(r => ({ ...r, week: weekOf(r.date, start) })).filter(r => r.week >= 1 && r.week <= 52)
  // One point a week: the 7-day average on the last day logged that week.
  const weight: WeekPoint[] = [...new Set(inYear(s.weighins).map(w => w.week))].sort((a, b) => a - b).flatMap(week => {
    const end = addDays(weekStart(week, start), 6)
    const value = avg7(s.weighins, end < s.today ? end : s.today)
    return value == null ? [] : [{ week, value }]
  })
  const byWeek = (a: WeekPoint, b: WeekPoint) => a.week - b.week
  return (
    <main className="page">
      <div className="row mb-4"><button className="chip !px-2.5" aria-label="Back to Train" onClick={() => go('train')}><ChevronLeft size={22} /></button><button className="chip" onClick={() => go('settings')}><Gear size={18} /> Settings</button></div>
      <h1 className="title">{s.profile.name}</h1>
      <p className="mt-1 text-dim">Week 1 to 52. Dotted lines mark where each block starts.</p>
      {recapYears(s.today, s.sessions).map(y => <button key={y} className="btn btn-hot mt-3 w-full" onClick={() => go(`recap/${y}`)}>Open your {y} in steel</button>)}
      <Levels />
      <Chart title="Squat + bench + press" unit="lb" points={combinedLevel(s.ctx)} empty="Shows up once you have logged all three lifts." note="Strength levels added together." />
      {MAIN_LIFTS.map(id => <Chart key={id} title={exercise(id).name.replace('Standing barbell ', '').replace('Barbell ', '')} unit="lb" points={weeklyLevel(id, s.ctx)} empty="Nothing logged yet." note={id === 'pull-up' ? 'Strength level, with body weight.' : 'Strength level.'} />)}
      <Chart title="Body weight" unit="lb" format={one} points={weight} empty="Weigh in twice in a week to see an average." note="7-day average." />
      <Chart title="Waist" unit="in" format={one} points={inYear(s.waist).map(w => ({ week: w.week, value: w.inches })).sort(byWeek)} empty="Measure on Sunday’s rest card." />
      <Chart title="Body fat" unit="%" format={one} points={inYear(s.bodyFat).map(w => ({ week: w.week, value: w.percent })).sort(byWeek)} empty="Optional. Add it on Sunday’s rest card." note={FAT_NOTE} />
      <Chart title="Weekly miles" unit="mi" format={one} bars points={weeklyMiles(s.sessions, start)} empty="Log a run to start this one." />
      <Chart title="5K time" unit="min" format={timeText} points={inYear(fiveKs(s.sessions)).map(r => ({ week: r.week, value: r.seconds })).sort(byWeek)} empty="Your first 5K check is in week 13." note="Lower is faster." />
    </main>
  )
}
