import { useEffect, useState } from 'react'
import { ChevronLeft, Star } from 'lucide-react'
import { exercise } from '../data/exercises'
import { baseline, readyToStart, type BaselineRow } from '../engine/weeks'
import { runScale } from '../engine/runs'
import { saveProfile, saveSettings } from '../db/db'
import { useStore } from '../db/store'
import { NumberField } from '../ui/kit'
import { weightText } from '../ui/format'
import { go } from '../ui/router'

/** What two weeks of discovery found, ready to correct before the program starts. */
export function Baseline() {
  const s = useStore()
  const ready = readyToStart(s.ctx, s.today)
  const [rows] = useState(() => baseline(s.ctx))
  const [changed, setChanged] = useState<Record<string, number>>({})
  useEffect(() => { if (!ready) go('train', { replace: true }) }, []) // eslint-disable-line
  if (!ready) return null
  const ran = s.sessions.some(x => x.run?.plan.minutes && x.run.miles && x.run.seconds)

  const start = async () => {
    const at = Date.now(), date = s.today
    const edits = rows.filter(r => changed[r.id] != null)
    await saveSettings({
      levelEdits: [...(s.settings.levelEdits ?? []), ...edits.filter(r => r.main).map(r => ({ lift: r.id, level: changed[r.id], date, at }))],
      weightEdits: [...(s.settings.weightEdits ?? []), ...edits.filter(r => !r.main).map(r => ({ id: r.id, weight: changed[r.id], date, at }))],
    })
    await saveProfile({ ...s.profile, discovery: { ...s.profile.discovery!, done: s.today } })
    go('train', { replace: true })
  }
  const line = (r: BaselineRow) => {
    const ex = exercise(r.id), value = changed[r.id] ?? (r.main ? r.level && Math.round(r.level) : r.weight)
    return (
      <div key={r.id} className="row py-2">
        <span><span className="font-medium">{r.name}{r.main && <Star size={13} className="ml-1 inline fill-hot text-hot" aria-label="Main lift" />}</span>
          <span className="block text-sm text-dim">{r.weight == null ? 'Not found yet. The app keeps looking with you.' : r.main ? `Found ${weightText(ex, r.weight)}` : ex.perHand ? 'lb per hand' : ex.noPlates && !r.weight ? 'No plates' : 'lb'}</span></span>
        <div className="w-24 shrink-0"><NumberField label={`${r.name} ${r.main ? 'level' : 'weight'}`} placeholder="lb" className="text-center" min={r.main ? 20 : 0} max={1500} value={value} onChange={n => setChanged(c => { const { [r.id]: _, ...rest } = c; return n == null ? rest : { ...rest, [r.id]: n } })} /></div>
      </div>
    )
  }
  return (
    <main className="page page-fixed">
      <button className="chip mb-4 !px-2.5" aria-label="Back" onClick={() => go('train')}><ChevronLeft size={22} /></button>
      <h1 className="title">Your baseline</h1>
      <p className="mt-2 text-dim">This is what the app learned so far. From here on it tells you what to lift. Fix any number that looks wrong.</p>
      <h2 className="section mb-1 mt-7">Main lifts</h2>
      <p className="text-sm text-dim">The level is an estimate of the most you could lift once. You never have to try it.</p>
      <div className="divide">{rows.filter(r => r.main).map(line)}</div>
      {rows.some(r => !r.main) && <><h2 className="section mb-1 mt-7">Everything else</h2>
      <div className="divide">{rows.filter(r => !r.main).map(line)}</div></>}
      {s.profile.newRunner && <><h2 className="section mb-1 mt-7">Runs</h2>
      <p>{ran ? `Your distances are set to ${Math.round(runScale(s.sessions) * 100)}% of the standard plan, from your 20-minute runs.` : 'No 20-minute run was logged, so distances start at 75% of the standard plan.'}</p></>}
      <div className="dock"><div><button className="btn btn-hot btn-main" onClick={() => void start()}>Start my program</button></div></div>
    </main>
  )
}
