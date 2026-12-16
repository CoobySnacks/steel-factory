import { useState, type ReactNode } from 'react'
import { ChevronLeft, Download } from 'lucide-react'
import type { ClockRow } from '../types'
import { EQUIPMENT, STACKS } from '../data/equipment'
import { exercise } from '../data/exercises'
import { DAYS } from '../data/sessions'
import { isPractice, shortDate } from '../engine/calendar'
import { clearPractice, editSchedule, eraseAll, saveSettings } from '../db/db'
import { useStore } from '../db/store'
import { previewing, startPreview } from '../db/preview'
import { Confirm, Labeled, NumberField, Segmented } from '../ui/kit'
import { go } from '../ui/router'
import { thursdayMode } from '../engine/runs'
import { online, useCloud } from '../db/cloud'
import { SaveOnlineCard, SaveStatus } from './Account'
import { useExport } from './Backup'
import { scheduleOf } from './Clock'
import { Restore } from './Restore'

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="group border-b border-seam">
    <summary className="section flex min-h-14 list-none items-center justify-between py-3">
      <span className="font-display uppercase">{title}</span>
      <span className="font-sans text-2xl font-normal text-dim group-open:rotate-45" aria-hidden="true">+</span>
    </summary>
    <div className="pb-6 pt-1">{children}</div>
  </details>
)

const STEPPED = [...new Set(Object.values(DAYS).flatMap(d => d.slots).flatMap(s => s.options).flatMap(o => [o, exercise(o).single ?? o]))].map(exercise).filter(e => e.load !== 'none' && (e.progresses || e.steady))

export function Settings() {
  const s = useStore()
  const p = s.profile
  const [erase, setErase] = useState(false)
  const [wipe, setWipe] = useState(false)
  const { run, error } = useExport()
  const cloud = useCloud(), signedIn = online && !!cloud?.token
  const last = s.kv.lastExport as string | undefined
  const practice = s.sessions.filter(x => x.programStart === p.startDate && isPractice(x)).length
  const rows = scheduleOf(s.settings)
  const change = (fn: (rows: ClockRow[]) => ClockRow[]) => void editSchedule(fn, scheduleOf)
  const row = (id: string, patch: Partial<ClockRow>) => change(rows => rows.map(r => (r.id === id ? { ...r, ...patch } : r)))
  return (
    <main className="page">
      <button className="chip mb-4 !px-2.5" aria-label="Back to progress" onClick={() => go('progress')}><ChevronLeft size={22} /></button>
      <h1 className="title mb-4">Settings</h1>
      <button className="btn mb-4 w-full" onClick={() => go('profile')}>Profile, lifts, start date and equipment</button>

      <section className="card mb-4">
        {online && <div className="mb-5 border-b border-seam pb-5">
          <h2 className="section mb-2">Online saving</h2>
          {signedIn ? <><p className="mb-1 truncate">{cloud!.email}</p><SaveStatus /><button className="btn mt-3 w-full" onClick={() => go('account')}>Account</button></> : <SaveOnlineCard big />}
        </div>}
        <h2 className="section">Backup</h2>
        <p className="my-2 text-dim">{signedIn ? 'Your log is saved online by itself. A backup is an extra copy that you keep.' : 'Your log exists only on this phone. Clearing browser data or losing the phone erases it unless you have a backup.'} {last ? `Last backup: ${shortDate(last)}.` : 'No backup yet.'}</p>
        <div className="grid gap-2">
          <button className="btn btn-hot" onClick={() => void run()}><Download size={18} /> Export backup</button>
          <Restore overwrite onDone={() => go('train')} />
        </div>
        {error && <p role="alert" className="mt-2 text-bad">{error}</p>}
      </section>

      <Group title="Thursday: run or bike">
        <p className="mb-3 text-dim">Thursday’s easy run can be 25–30 minutes of easy cycling instead. Ropes and core stay the same.</p>
        <Segmented label="Thursday easy session" options={[{ id: 'run', name: 'Run' }, { id: 'bike', name: 'Bike' }]} value={thursdayMode(s.week, s.ctx)} onChange={mode => void saveSettings({ thursday: { mode, by: 'me' } })} />
      </Group>

      <Group title="Weight steps">
        <p className="mb-3 text-dim">The smallest change your gym allows on each exercise, in pounds. Main lift weights round down to 5 lb, or to the number you type here. Everything else goes up by it.</p>
        <Labeled label="Romanian deadlift cap, lb" hint="The app never suggests more than this. Dumbbells split it between two hands.">
          <NumberField label="Romanian deadlift cap" min={45} max={800} value={s.settings.rdlCap} onChange={n => n && void saveSettings({ rdlCap: n })} />
        </Labeled>
        <div className="divide">
          {STEPPED.map(e => (
            <div key={e.id} className="row py-1.5">
              <span>{e.name}{e.perHand ? ', per hand' : ''}</span>
              <div className="w-20 shrink-0"><NumberField label={`${e.name} step`} className="text-center" min={0.5} max={50} value={s.settings.steps[e.id] ?? e.step} onChange={n => n && void saveSettings({ steps: { ...s.settings.steps, [e.id]: n } })} /></div>
            </div>
          ))}
        </div>
      </Group>

      <Group title="Weight stack limits">
        <p className="mb-3 text-dim">The heaviest weight on each machine. When a target goes past it, the app switches to one leg or one arm at half the weight. Leave it blank if you have never run out.</p>
        <div className="divide">
          {STACKS.map(id => {
            const name = EQUIPMENT.find(e => e.id === id)!.name
            return (
              <div key={id} className="row py-1.5">
                <span>{name}</span>
                <div className="w-24 shrink-0"><NumberField label={`${name}, heaviest weight`} placeholder="lb" className="text-center" min={20} max={1500} value={s.settings.stackMax[id] ?? null} onChange={n => {
                  const { [id]: _, ...rest } = s.settings.stackMax
                  void saveSettings({ stackMax: n ? { ...rest, [id]: n } : rest })
                }} /></div>
              </div>
            )
          })}
        </div>
      </Group>

      <Group title="Daily clock">
        <p className="mb-3 text-dim">Make it your own day. Nobody else who uses the app sees it.</p>
        <div className="grid gap-3">
          {rows.map(r => (
            <div key={`${r.id}${s.settings.schedule ? '' : ' example'}`} className="card grid gap-2">
              <div className="flex gap-2">
                <input type="time" aria-label={`Time for ${r.what || 'new line'}`} className="field !w-36 shrink-0" value={r.time} onChange={e => e.target.value && row(r.id, { time: e.target.value })} />
                <button className="btn flex-1 text-bad" aria-label={`Remove ${r.what || 'new line'}`} onClick={() => change(rows => rows.filter(x => x.id !== r.id))}>Remove</button>
              </div>
              <input className="field" aria-label="What" placeholder="What" maxLength={60} defaultValue={r.what} onBlur={e => e.target.value !== r.what && row(r.id, { what: e.target.value })} />
              <input className="field" aria-label="Note" placeholder="Note, optional" maxLength={140} defaultValue={r.note} onBlur={e => e.target.value !== (r.note ?? '') && row(r.id, { note: e.target.value })} />
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-2">
          <button className="btn btn-hot" onClick={() => change(rows => [...rows, { id: crypto.randomUUID(), time: '23:59', what: '' }])}>Add a line</button>
          {s.settings.schedule && <button className="btn" onClick={() => void saveSettings({ clock: {}, schedule: undefined })}>Go back to the example day</button>}
        </div>
      </Group>

      {!previewing && <Group title="Preview as a new user">
        <p className="mb-3 text-dim">See what a friend sees on day one. It opens a separate, temporary profile next to yours, and you can skip ahead by days or weeks in it. Your own log stays exactly as it is. It comes back when you tap Exit or close the app.</p>
        <button className="btn w-full" onClick={startPreview}>Preview as a new user</button>
      </Group>}

      <Group title="Start over">
        {practice > 0 && <div className="mb-5">
          <p className="mb-3 text-dim">You have {practice} practice {practice === 1 ? 'workout' : 'workouts'} from before your year. They help set your weights. Clear them to begin from your setup answers instead.</p>
          <button className="btn w-full" onClick={() => setWipe(true)}>Clear practice workouts</button>
        </div>}
        <p className="mb-3 text-dim">Erases the profile, log and settings {signedIn ? 'on this phone, online and on your other phones' : 'on this phone'} and goes back to setup. Export a backup first if you might want any of it.</p>
        <button className="btn w-full text-bad" onClick={() => setErase(true)}>Erase everything</button>
      </Group>
      {wipe && <Confirm title="Clear practice workouts?" danger yes="Clear them" no="Keep them" onClose={() => setWipe(false)} onYes={() => { void clearPractice(p.startDate); setWipe(false) }} body={`This deletes ${practice} ${practice === 1 ? 'workout' : 'workouts'} logged before ${shortDate(p.startDate)}. It can’t be undone.`} />}
      {erase && (
        <Confirm title="Erase everything?" danger yes="Erase it all" no="Keep my log" onClose={() => setErase(false)} onYes={() => { void eraseAll(); go('train', { replace: true }) }}
          body={`This deletes ${s.sessions.length} ${s.sessions.length === 1 ? 'workout' : 'workouts'}, every weigh-in and all settings from ${signedIn ? 'this phone, your online copy and your other phones' : 'this phone'}. It can’t be undone.`} />
      )}
    </main>
  )
}
