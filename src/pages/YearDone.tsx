import { useState } from 'react'
import { exercise } from '../data/exercises'
import { nextMonday } from '../engine/calendar'
import { levelOf } from '../engine/plan'
import { yearSummary } from '../engine/stats'
import { saveProfile } from '../db/db'
import { useStore } from '../db/store'
import { StartPicker } from './StartPicker'

export function YearDone() {
  const s = useStore()
  const y = yearSummary(s.sessions, s.profile.startDate)
  const [start, setStart] = useState(nextMonday(s.today))
  const [open, setOpen] = useState(false)
  const now = (id: string) => Math.round(levelOf(id, s.ctx).level)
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
          <p className="my-3 text-dim">The new year starts from your strength levels as they are now: squat {now('back-squat')}, bench {now('bench-press')}, overhead press {now('overhead-press')}. Your log and history stay.</p>
          <button className="btn btn-hot w-full" onClick={() => void saveProfile({ ...s.profile, discovery: s.profile.discovery && { ...s.profile.discovery, done: s.profile.discovery.done ?? s.today }, newRunner: undefined, bodyWeight: s.ctx.bodyWeight, startDate: start }, { newYear: true })}>Start the new year</button>
        </div>
      ) : <button className="btn btn-hot mt-4 w-full" onClick={() => setOpen(true)}>Plan a new year</button>}
    </section>
  )
}
