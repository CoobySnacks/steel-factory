import { useState, type ReactNode } from 'react'
import { ChartLine, ChevronLeft, Settings as Cog } from 'lucide-react'
import type { Profile } from '../types'
import { fullDate, shortDate } from '../engine/calendar'
import { levelOf, PULLUPS } from '../engine/plan'
import { draftMax, fatError, forgetLift, LIFTS, liftError, NO_LIFT, isEmpty, pullupsAt, shownLift, tooBig, trained, typeLift, typePullups, weightError, type Change, type LiftDraft, type LiftKey } from '../engine/setup'
import { logBodyFat, logWeight, patchProfile, saveSettings } from '../db/db'
import { useStore } from '../db/store'
import { Check, Labeled, NumberField, Sheet, TimeField, useToast } from '../ui/kit'
import { FAT_NOTE } from '../ui/format'
import { go } from '../ui/router'
import { BigNumber } from './BigNumber'
import { Gear } from './Gear'
import { LiftInput } from './LiftInput'
import { StartPicker } from './StartPicker'

/** A number that is checked and saved when you leave the field, so half-typed numbers never count. */
function Saved({ label, value, error, onSave, placeholder }: { label: string; value: number | null; error: (n: number | null) => string | null; onSave: (n: number | null) => void; placeholder?: string }) {
  const [draft, setDraft] = useState<number | null | undefined>(undefined) // undefined = not being edited
  const now = draft === undefined ? value : draft
  const wrong = draft === undefined ? null : error(draft)
  return (
    <div onBlur={() => { if (draft !== undefined && !wrong) { if (draft !== value) onSave(draft); setDraft(undefined) } }}>
      <NumberField label={label} placeholder={placeholder} value={now} max={9999} onChange={setDraft} />
      {wrong && <p role="alert" className="mt-1 text-sm text-bad">{wrong}</p>}
    </div>
  )
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-8"><h2 className="section mb-2">{title}</h2>{children}</section>

export function ProfilePage() {
  const s = useStore(), p = s.profile
  const [start, setStart] = useState(p.startDate)
  const [edit, setEdit] = useState<LiftKey | 'pullups' | null>(null)
  const [say, toast] = useToast()
  const set = (patch: Partial<Profile>) => void patchProfile(patch)
  const latest = <T extends { date: string }>(x: T[]) => [...x].sort((a, b) => a.date.localeCompare(b.date)).pop()
  const weighed = latest(s.weighins), fat = latest(s.bodyFat)
  const apply = async (c: Change, text: string) => {
    await saveSettings(c.settings)
    await patchProfile({ ...c.profile, discovery: c.profile.discovery })
    setEdit(null)
    say(text)
  }
  const pull = trained('pull-up', s.ctx) ? pullupsAt(levelOf('pull-up', s.ctx).level, s.ctx.bodyWeight) : null
  return (
    <main className="page">
      <div className="row mb-4"><button className="chip !px-2.5" aria-label="Back to Train" onClick={() => go('train')}><ChevronLeft size={22} /></button>
        <span className="flex gap-2"><button className="chip" onClick={() => go('progress')}><ChartLine size={18} /> Progress</button><button className="chip" onClick={() => go('settings')}><Cog size={18} /> Settings</button></span></div>
      <h1 className="title mb-5">Profile</h1>

      <Labeled label="Name"><input className="field" aria-label="Name" defaultValue={p.name} maxLength={40} onBlur={e => e.target.value.trim() ? set({ name: e.target.value.trim() }) : (e.target.value = p.name)} /></Labeled>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="Body weight, lb" hint={weighed ? `Weighed ${shortDate(weighed.date)}` : 'From your setup'}><Saved label="Body weight in pounds" value={weighed?.weight ?? p.bodyWeight} error={weightError} onSave={n => { void logWeight(s.today, n); set({ bodyWeight: n! }); say('Saved as today’s weigh-in') }} /></Labeled>
        <Labeled label="Body fat %" hint={fat ? `Logged ${shortDate(fat.date)}` : 'Optional'}><Saved label="Body fat percent" placeholder="Not set" value={fat?.percent ?? null} error={fatError} onSave={n => void logBodyFat(s.today, n)} /></Labeled>
      </div>
      <p className="-mt-1 text-sm text-dim">{FAT_NOTE} Typing a body weight here also updates your food targets. Daily weigh-ins on the Food page don’t.</p>

      <Part title="Lifts">
        <div className="divide">
          {LIFTS.map(({ id, name }) => {
            const x = shownLift(id, s.ctx)
            return (
              <div key={id} className="row py-2.5">
                <span><span className="font-medium">{name}</span><span className="block text-sm text-dim">{x.from === 'training' ? 'Estimated max, from your training' : x.from === 'unknown' ? 'Not set yet. You find it in your workouts.' : x.set ? `From ${x.set.weight} lb × ${x.set.reps}` : 'The max you entered'}</span></span>
                <span className="flex shrink-0 items-center gap-2">{x.max != null && <span className="big text-3xl text-amber">{Math.round(x.max)}</span>}<button className="chip" aria-label={`Edit ${name}`} onClick={() => setEdit(id)}>{x.max == null ? 'Add' : 'Edit'}</button></span>
              </div>
            )
          })}
          <div className="row py-2.5">
            <span><span className="font-medium">Pull-ups in a row</span><span className="block text-sm text-dim">{s.settings.pullups === false ? 'Monday uses the lat pulldown' : pull != null ? 'Estimated, from your training' : p.pullups == null ? 'Not set yet' : 'What you entered'}</span></span>
            <span className="flex shrink-0 items-center gap-2">{(pull ?? p.pullups) != null && <span className="big text-3xl text-amber">{pull ?? p.pullups}</span>}<button className="chip" aria-label="Edit pull-ups" onClick={() => setEdit('pullups')}>{(pull ?? p.pullups) == null ? 'Add' : 'Edit'}</button></span>
          </div>
        </div>
      </Part>

      <Part title="Running">
        <Check on={!p.newRunner} onChange={on => set({ newRunner: on ? undefined : true })}>I can run 1.5 miles without stopping. If not, you get two weeks of easy 20 minutes, then shorter distances.</Check>
        <Labeled label="Fastest mile" hint="Optional. Fast and hard runs never go past it."><TimeField label="Fastest mile" seconds={p.mileSec ?? null} onChange={mileSec => { if (mileSec == null || mileSec >= 240) set({ mileSec }) }} /></Labeled>
      </Part>

      <Part title="Start date">
        <p className="mb-3 text-dim">Your year {p.startDate > s.today ? 'starts' : 'started'} Monday, {fullDate(p.startDate)}.</p>
        <StartPicker value={start} onChange={setStart} today={s.today} />
        {start !== p.startDate && <>
          <p className="my-3 text-dim">This moves the whole year: blocks, phases and runs. Logged workouts keep their dates.</p>
          <button className="btn btn-hot w-full" onClick={() => { set({ startDate: start }); go('train') }}>Move the start date</button>
        </>}
      </Part>

      <Part title="Equipment"><Gear value={s.settings.equipment} onChange={equipment => void saveSettings({ equipment })} /></Part>

      {edit && edit !== 'pullups' && <EditLift k={edit} onClose={() => setEdit(null)} onSave={apply} />}
      {edit === 'pullups' && <EditPullups now={pull} onClose={() => setEdit(null)} onSave={apply} />}
      {toast}
    </main>
  )
}

function EditLift({ k, onClose, onSave }: { k: LiftKey; onClose: () => void; onSave: (c: Change, text: string) => void }) {
  const s = useStore()
  const { name } = LIFTS.find(l => l.id === k)!, shown = shownLift(k, s.ctx), low = name.toLowerCase()
  const [d, setD] = useState<LiftDraft>(shown.from === 'typed' ? (shown.set ? { how: 'set', ...shown.set } : { how: 'max', weight: shown.max, reps: null }) : NO_LIFT)
  const [tried, setTried] = useState(false)
  const [ask, setAsk] = useState<'big' | 'which' | null>(null)
  const max = draftMax(d)
  const use = () => onSave(typeLift(k, max!, d.how === 'set' ? { weight: d.weight!, reps: d.reps! } : undefined, s.ctx, s.today, Date.now()), shown.from === 'unknown' ? `${name} set` : 'Targets for this lift will change.')
  const go2 = (from: 'type' | 'big') => {
    setTried(true)
    if (max == null) return
    if (from === 'type' && tooBig(k, max, s.ctx.bodyWeight)) return setAsk('big')
    if (shown.from === 'training') return setAsk('which')
    use()
  }
  if (ask === 'big') return <BigNumber lift={k} max={max!} onYes={() => go2('big')} onFix={() => setAsk(null)} />
  if (ask === 'which') return (
    <Sheet title={name} onClose={onClose}>
      <p className="mb-1">Your training puts your {low} at about {Math.round(shown.max!)} lb. You entered {Math.round(max!)}. Which should the app use?</p>
      <p className="mb-4 text-dim">If you use your number, targets for this lift will change.</p>
      <div className="grid gap-2"><button className="btn btn-hot" onClick={use}>Use my number</button><button className="btn" onClick={onClose}>Keep the app’s estimate</button></div>
    </Sheet>
  )
  return (
    <Sheet title={name} onClose={onClose}>
      <LiftInput name="Type it as" value={d} onChange={setD} known={false} error={tried ? liftError(d) ?? (isEmpty(d) ? 'Add a number first.' : undefined) : undefined} />
      <button className="btn btn-hot mt-3 w-full" onClick={() => go2('type')}>Save</button>
      {shown.from === 'typed' && <button className="btn mt-2 w-full" onClick={() => onSave(forgetLift(k, s.ctx), 'You find this weight in your next workout')}>I don’t know</button>}
    </Sheet>
  )
}

function EditPullups({ now, onClose, onSave }: { now: number | null; onClose: () => void; onSave: (c: Change, text: string) => void }) {
  const s = useStore()
  const [n, setN] = useState<number | null>(now ?? s.profile.pullups ?? null)
  const [ask, setAsk] = useState(false)
  const save = (v: number | null) => onSave(typePullups(v, s.ctx, s.today, Date.now()), (v ?? 0) >= PULLUPS ? 'Monday uses pull-ups' : 'Monday uses the lat pulldown')
  if (ask) return (
    <Sheet title="Pull-ups" onClose={onClose}>
      <p className="mb-4">Your training puts you at about {now} pull-ups in a row. You entered {n}. Which should the app use?</p>
      <div className="grid gap-2"><button className="btn btn-hot" onClick={() => save(n)}>Use my number</button><button className="btn" onClick={onClose}>Keep the app’s estimate</button></div>
    </Sheet>
  )
  return (
    <Sheet title="Pull-ups in a row" onClose={onClose}>
      <Labeled label="How many can you do?" hint={`With ${PULLUPS} or more, Monday uses pull-ups. With fewer, it uses the lat pulldown.`}><NumberField label="Pull-ups in a row" decimal={false} max={99} value={n} onChange={setN} /></Labeled>
      <button className="btn btn-hot w-full" disabled={n == null} onClick={() => (now != null && n! >= PULLUPS && n !== now ? setAsk(true) : save(n))}>Save</button>
      <button className="btn mt-2 w-full" onClick={() => save(null)}>I don’t know</button>
    </Sheet>
  )
}
