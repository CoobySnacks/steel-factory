import { useState } from 'react'
import type { Maxes } from '../types'
import { exercise } from '../data/exercises'
import { addDays, nextMonday } from '../engine/calendar'
import { bestE1 } from '../engine/plan'
import { yearSummary } from '../engine/stats'
import { saveProfile } from '../db/db'
import { useStore } from '../db/store'
import { StartPicker } from './StartPicker'

export function YearDone() {
  const s = useStore()
  const y = yearSummary(s.sessions, s.profile.startDate)
  const [start, setStart] = useState(nextMonday(s.today))
  const [open, setOpen] = useState(false)
  const recent = (id: string, k: keyof Maxes) =>
    Math.round(bestE1(id, s.sessions, addDays(s.today, -84)) ?? bestE1(id, s.sessions) ?? s.profile.maxes[k])
  const maxes: Maxes = { squat: recent('back-squat', 'squat'), bench: recent('bench-press', 'bench'), press: recent('overhead-press', 'press') }
  const stats: [string, string][] = [
    [y.lifts.toLocaleString(), 'lifting days'], [y.sets.toLocaleString(), 'sets'],
    [Math.round(y.pounds / 2000).toLocaleString(), 'tons moved'], [y.miles.toFixed(0), 'miles run'],
  ]
  return (
    <section className="card mb-4">
      <h2 className="title">The year is poured</h2>
      <div className="mt-4 grid grid-cols-2 gap-4">
        {stats.map(([n, l]) => <div key={l}><div className="big text-4xl text-amber">{n}</div><div className="text-sm text-dim">{l}</div></div>)}
      </div>
      {y.maxes.length > 0 && (
        <div className="divide mt-4">
          {y.maxes.map(m => <div key={m.id} className="row py-2"><span>{exercise(m.id).name}</span><span className="shrink-0 font-semibold">{Math.round(m.first)} → {Math.round(m.best)} lb</span></div>)}
        </div>
      )}
      {open ? (
        <div className="mt-4">
          <StartPicker value={start} onChange={setStart} today={s.today} />
          <p className="my-3 text-dim">The new year starts from your latest estimated maxes: squat {maxes.squat}, bench {maxes.bench}, overhead press {maxes.press}. Your log and history stay.</p>
          <button className="btn btn-hot w-full" onClick={() => void saveProfile({ ...s.profile, maxes, bodyWeight: s.ctx.bodyWeight, startDate: start }, { newYear: true })}>Start the new year</button>
        </div>
      ) : <button className="btn btn-hot mt-4 w-full" onClick={() => setOpen(true)}>Plan a new year</button>}
    </section>
  )
}
