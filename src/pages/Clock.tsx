import { useEffect, useState } from 'react'
import type { Settings } from '../types'
import { SATURDAY_NOTE, SUNDAY_NOTE, WEEKDAY_CLOCK } from '../data/clock'
import { weekday } from '../engine/calendar'
import { useStore } from '../db/store'
import { go } from '../ui/router'

const clockText = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')}` }
const half = (t: string) => (Number(t.slice(0, 2)) < 12 ? 'am' : 'pm')

/** The person's own schedule if they made one, else the example day. */
export const scheduleOf = (s: Settings) =>
  (s.schedule ?? WEEKDAY_CLOCK.map(r => ({ ...r, time: s.clock[r.id] ?? r.time }))).slice().sort((a, b) => a.time.localeCompare(b.time))

export function Clock() {
  const s = useStore()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t) }, [])
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const rows = scheduleOf(s.settings)
  const current = weekday(s.today) < 5 ? [...rows].reverse().find(r => r.time <= hm)?.id : null
  return (
    <main className="page">
      <h1 className="title mb-1">The clock</h1>
      <p className="text-dim">Monday to Friday.{s.settings.schedule ? '' : ' This is an example day. Make it yours.'}</p>
      <button className="mb-2 min-h-11 text-blue underline underline-offset-4" onClick={() => go('settings')}>Change it in Settings</button>
      <ol>
        {rows.map(r => {
          const on = r.id === current
          return (
            <li key={r.id} aria-current={on ? 'time' : undefined} className={`flex gap-4 border-l-4 py-3 pl-4 ${on ? 'border-hot bg-hot/12' : 'border-seam'}`}>
              <span className={`big w-24 shrink-0 text-3xl ${on ? 'text-amber' : ''}`}>{clockText(r.time)}<span className="ml-1 font-sans text-sm font-medium text-dim">{half(r.time)}</span></span>
              <span><span className="block text-lg font-semibold">{r.what}</span>{r.note && <span className="text-dim">{r.note}</span>}</span>
            </li>
          )
        })}
      </ol>
      <div className="mt-6 grid gap-4">
        <div><h2 className="section">Saturday</h2><p className="mt-1">{SATURDAY_NOTE}</p></div>
        <div><h2 className="section">Sunday</h2><p className="mt-1">{SUNDAY_NOTE}</p></div>
      </div>
    </main>
  )
}
