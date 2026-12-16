import { useMemo, useState } from 'react'
import { Share } from 'lucide-react'
import { exercise } from '../data/exercises'
import { DEFAULT_EQUIPMENT } from '../data/equipment'
import { fullDate, nextMonday } from '../engine/calendar'
import { runOn } from '../engine/runs'
import { draftErrors, draftMax, firstWeek, fromDraft, LIFTS, NEW_DRAFT, tooBig, type Draft, type LiftKey } from '../engine/setup'
import { DEFAULT_SETTINGS, logBodyFat, logWeight, saveProfile, saveSettings, setKV } from '../db/db'
import { previewing } from '../db/preview'
import { useToday } from '../db/store'
import { online } from '../db/cloud'
import { NumberField, Segmented } from '../ui/kit'
import { FAT_NOTE, rirText, setsText, weightText } from '../ui/format'
import { Mark } from '../ui/art'
import { SignedInAs } from './Account'
import { BigNumber } from './BigNumber'
import { Gear } from './Gear'
import { DontKnow, LiftInput } from './LiftInput'
import { Restore } from './Restore'
import { StartPicker } from './StartPicker'

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

const Wrong = ({ text }: { text?: string }) => (text ? <p role="alert" className="mt-1 text-sm text-bad">{text}</p> : null)

export function Onboarding() {
  const today = useToday()
  const [at, setAt] = useState(0) // 0 = cover, then the four steps
  const [d, setD] = useState<Draft>(NEW_DRAFT)
  const [tried, setTried] = useState(false)
  const [sure, setSure] = useState<string[]>([]) // big numbers already confirmed
  const [asking, setAsking] = useState<LiftKey | null>(null)
  const [start, setStart] = useState(nextMonday(today))
  const [gear, setGear] = useState(DEFAULT_EQUIPMENT)

  const set = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch }))
  const errors = draftErrors(d), wrong = tried ? errors : {}
  const key = (k: LiftKey) => `${k}:${draftMax(d.lifts[k])}:${d.bodyWeight}`
  const big = (ok: string[]) => LIFTS.find(({ id }) => { const max = draftMax(d.lifts[id]); return max != null && !!d.bodyWeight && tooBig(id, max, d.bodyWeight) && !ok.includes(key(id)) })?.id ?? null

  const to = (n: number) => { scrollTo(0, 0); setAt(n) }
  const leaveProfile = (ok: string[]) => {
    setTried(true)
    if (Object.keys(errors).length) return
    const ask = big(ok)
    setAsking(ask)
    if (!ask) to(2)
  }
  const finish = async () => {
    const { profile, pullups } = fromDraft(d, start)
    await saveSettings({ equipment: gear, pullups })
    await setKV('firstUse', today)
    await logWeight(today, d.bodyWeight)
    if (d.bodyFat) await logBodyFat(today, d.bodyFat)
    void navigator.storage?.persist?.()
    location.hash = '/train'
    await saveProfile(profile)
  }
  const next = () => (at === 1 ? leaveProfile(sure) : at === 4 ? void finish() : to(at + 1))

  return (
    <main data-busy className="page page-fixed flex min-h-dvh flex-col">
      {at === 0 && (
        <div className="flex flex-1 flex-col justify-center">
          <Mark size={132} />
          <h1 className="big mt-5 text-[4.6rem] uppercase">The Steel Factory</h1>
          <p className="big mt-3 text-2xl uppercase text-amber">Where iron turns muscle into steel.</p>
          <p className="mt-5 text-lg">One training program, one full year. It tells you what to lift, what to run, and when the weight goes up.</p>
          <p className="mt-3 text-dim">{previewing ? 'This is a preview. Nothing you enter here is kept.' : online ? 'Your log is saved to your account as you go. It works without a connection too.' : 'Everything you enter stays on this phone.'}</p>
          {!online && !previewing && isIOS() && !standalone() && (
            <div className="card mt-5">
              <div className="mb-1 flex items-center gap-2 font-semibold"><Share size={18} className="text-amber" /> Add it to your home screen first</div>
              <p className="text-dim">In Safari, tap Share, then Add to Home Screen, and open the app from there. The home-screen app keeps its own log, separate from this browser tab, so set it up in one place.</p>
            </div>
          )}
          {online && !previewing && isIOS() && !standalone() && (
            <div className="card mt-5">
              <div className="mb-1 font-semibold">Already use the app from your Home Screen?</div>
              <p className="text-dim">Stop here. Open it from the icon and sign in there with this same email, so your log comes with you.</p>
            </div>
          )}
          <SignedInAs />
          <div className="mt-5"><Restore overwrite={false} /></div>
        </div>
      )}
      {at === 1 && <>
        <div className="row mb-2 items-baseline"><h1 className="title">Your profile</h1><Step at={1} /></div>
        <div className="grid grid-cols-[1fr_7.5rem] gap-2">
          <label className="text-sm">Name<input className="field mt-1" value={d.name} autoComplete="given-name" maxLength={40} onChange={e => set({ name: e.target.value })} /><Wrong text={wrong.name} /></label>
          <label className="text-sm">Body weight, lb<NumberField label="Body weight in pounds" className="mt-1" value={d.bodyWeight} max={9999} onChange={bodyWeight => set({ bodyWeight })} /><Wrong text={wrong.bodyWeight} /></label>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="flex-1 font-medium">Body fat % <span className="font-normal text-dim">optional</span></span>
          <div className="w-16"><NumberField label="Body fat percent" placeholder="%" className="text-center !px-1" value={d.bodyFat} max={999} onChange={bodyFat => set({ bodyFat })} /></div>
          <div className="w-[4.6rem] shrink-0"><DontKnow name="Body fat" on={d.bodyFat == null} onClick={() => set({ bodyFat: null })} /></div>
        </div>
        <Wrong text={wrong.bodyFat} />
        <p className="mt-1 text-sm leading-snug text-dim">{FAT_NOTE}</p>
        <div className="mt-2 border-t border-seam pt-1">
          {LIFTS.map(l => <LiftInput key={l.id} name={l.name} value={d.lifts[l.id]} error={wrong[l.id]} onChange={v => setD(x => ({ ...x, lifts: { ...x.lifts, [l.id]: v } }))} />)}
          <p className="text-sm leading-snug text-dim">Not sure? Tap I don’t know. The app will help you find your weights in the first two weeks.</p>
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-seam pt-2">
          <span className="flex-1 font-medium">Pull-ups in a row</span>
          <div className="w-16"><NumberField label="Pull-ups in a row" decimal={false} className="text-center !px-1" value={d.pullups} max={99} onChange={pullups => set({ pullups })} /></div>
          <div className="w-[4.6rem] shrink-0"><DontKnow name="Pull-ups" on={d.pullups == null} onClick={() => set({ pullups: null })} /></div>
        </div>
        <div className="mt-2">
          <p className="mb-1 font-medium">Can you run 1.5 miles without stopping?</p>
          <Segmented label="Can you run 1.5 miles without stopping?" options={[{ id: 'yes', name: 'Yes' }, { id: 'no', name: 'No' }, { id: 'unknown', name: 'I don’t know' }]} value={d.runs} onChange={runs => set({ runs })} />
        </div>
      </>}
      {at === 2 && <>
        <div className="row mb-2 items-baseline"><h1 className="title">Your gym</h1><Step at={2} /></div>
        <p className="mb-4 text-dim">Untick what you don’t have. The app picks another exercise wherever something is missing.</p>
        <Gear value={gear} onChange={setGear} />
      </>}
      {at === 3 && <>
        <div className="row mb-5 items-baseline"><h1 className="title">Your first Monday</h1><Step at={3} /></div>
        <StartPicker value={start} onChange={setStart} today={today} />
        <p className="mt-3 text-dim">The whole year runs from this date. Week 1 is always the first week of the Winter build.{start > today ? ' You can do practice workouts before then, starting today.' : ''}</p>
      </>}
      {at === 4 && <FirstWeek draft={d} start={start} gear={gear} today={today} />}
      <div className="dock"><div className="flex gap-2">
        {at > 0 && <button className="btn !min-h-[58px]" onClick={() => to(at - 1)}>Back</button>}
        <button className="btn btn-hot btn-main" onClick={next}>{at === 0 ? 'Set up' : at === 4 ? 'Start' : 'Next'}</button>
      </div></div>
      {asking && <BigNumber lift={asking} max={draftMax(d.lifts[asking])!} onFix={() => setAsking(null)} onYes={() => { const ok = [...sure, key(asking)]; setSure(ok); leaveProfile(ok) }} />}
    </main>
  )
}

const Step = ({ at }: { at: number }) => <span className="shrink-0 text-dim">Step {at} of 4</span>

/** The last step: what is already set, and what the first week is going to find. */
function FirstWeek({ draft, start, gear, today }: { draft: Draft; start: string; gear: string[]; today: string }) {
  const { ctx, week } = useMemo(() => {
    const { profile, pullups } = fromDraft(draft, start)
    const ctx = { profile, settings: { ...DEFAULT_SETTINGS, equipment: gear, pullups }, sessions: [], bodyWeight: profile.bodyWeight }
    return { ctx, week: firstWeek(ctx) }
  }, [draft, start, gear])
  const set = week.main.filter(x => !x.item.scheme.find), find = week.main.filter(x => x.item.scheme.find)
  const run = runOn('tue', 1, ctx, today)!
  const some = (n: number) => `${n} other ${n === 1 ? 'exercise' : 'exercises'}`
  return <>
    <div className="row mb-1 items-baseline"><h1 className="title">Your first week</h1><Step at={4} /></div>
    <p className="mb-4 text-dim">Starts Monday, {fullDate(start)}.</p>
    {set.length > 0 && <>
      <h2 className="section">Ready</h2>
      <div className="divide mb-4">
        {set.map(({ id, name, item }) => <div key={id} className="py-2"><span className="font-medium">{name}:</span> {weightText(exercise(id), item.target.weight)} for {setsText(item.scheme, exercise(id))}<span className="text-dim">, {rirText(item.scheme)}</span></div>)}
        {week.known > 0 && <p className="py-2 text-dim">And a starting weight for {some(week.known)}.</p>}
      </div>
    </>}
    {(find.length > 0 || week.toFind > 0) && <>
      <h2 className="section">To find</h2>
      <div className="divide mb-4">
        {find.map(({ id, name, day }) => <div key={id} className="py-2"><span className="font-medium">{name}:</span> you’ll find your weight on {day}</div>)}
        {week.toFind > 0 && <p className="py-2 text-dim">And {some(week.toFind)}. You start light, say how it felt, and the app gives you the next weight.</p>}
      </div>
    </>}
    <h2 className="section">Runs</h2>
    <p className="py-2">{run.minutes ? '20 minutes easy, three times. Walk whenever you need to.' : `Tuesday starts with ${run.label}.`}</p>
  </>
}
