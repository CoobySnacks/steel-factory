import { useState } from 'react'
import { Share } from 'lucide-react'
import type { Maxes } from '../types'
import { DEFAULT_EQUIPMENT } from '../data/equipment'
import { nextMonday } from '../engine/calendar'
import { e1rm } from '../engine/progression'
import { saveProfile, saveSettings, setKV } from '../db/db'
import { useToday } from '../db/store'
import { Labeled, NumberField, TimeField } from '../ui/kit'
import { Mark } from '../ui/art'
import { Gear } from './Gear'
import { Restore } from './Restore'
import { StartPicker } from './StartPicker'

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

const LIFTS: { id: keyof Maxes; name: string }[] = [
  { id: 'squat', name: 'Back squat' }, { id: 'bench', name: 'Bench press' }, { id: 'press', name: 'Overhead press' },
]

function MaxInput({ name, value, onChange }: { name: string; value: number | null; onChange: (n: number | null) => void }) {
  const [calc, setCalc] = useState(false)
  const [w, setW] = useState<number | null>(null)
  const [r, setR] = useState<number | null>(null)
  const update = (ww: number | null, rr: number | null) => { setW(ww); setR(rr); if (ww && rr) onChange(Math.round(rr === 1 ? ww : e1rm(ww, Math.min(rr, 12)))) }
  return (
    <Labeled label={name} hint={<button className="min-h-11 text-left text-blue underline underline-offset-4" onClick={() => setCalc(!calc)}>{calc ? 'Hide the calculator' : 'Not sure? Work it out from a recent set'}</button>}>
      <NumberField label={`${name} estimated max in pounds`} placeholder="Estimated max, lb" value={value} min={20} onChange={onChange} />
      {calc && <div className="mt-2 grid grid-cols-2 gap-2">
        <NumberField label={`${name}, weight of a recent set`} placeholder="Weight, lb" value={w} onChange={v => update(v, r)} />
        <NumberField label={`${name}, reps of a recent set`} placeholder="Reps, up to 12" decimal={false} max={30} value={r} onChange={v => update(w, v)} />
      </div>}
    </Labeled>
  )
}

export function Onboarding() {
  const today = useToday()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [bw, setBw] = useState<number | null>(null)
  const [start, setStart] = useState(nextMonday(today))
  const [maxes, setMaxes] = useState<Record<keyof Maxes, number | null>>({ squat: null, bench: null, press: null })
  const [mile, setMile] = useState<number | null>(null)
  const [gear, setGear] = useState(DEFAULT_EQUIPMENT)

  const ready = [true, !!name.trim() && (bw ?? 0) >= 60, true, LIFTS.every(l => (maxes[l.id] ?? 0) >= 20), true][step]
  const finish = async () => {
    await saveSettings({ equipment: gear })
    await setKV('firstUse', today)
    void navigator.storage?.persist?.()
    location.hash = '/train'
    await saveProfile({ name: name.trim(), bodyWeight: bw!, startDate: start, maxes: maxes as Maxes, mileSec: mile && mile >= 240 ? mile : null })
  }
  const next = () => { scrollTo(0, 0); if (step === 4) void finish(); else setStep(step + 1) }

  return (
    <main className="page page-fixed flex min-h-dvh flex-col">
      {step === 0 && (
        <div className="flex flex-1 flex-col justify-center">
          <Mark size={132} />
          <h1 className="big mt-5 text-[4.6rem] uppercase">The Steel Factory</h1>
          <p className="big mt-3 text-2xl uppercase text-amber">Where iron turns muscle into steel.</p>
          <p className="mt-5 text-lg">One training program, one full year. It tells you what to lift, what to run, and when the weight goes up.</p>
          <p className="mt-3 text-dim">No account. Everything you enter stays on this phone.</p>
          {isIOS() && !standalone() && (
            <div className="card mt-5">
              <div className="mb-1 flex items-center gap-2 font-semibold"><Share size={18} className="text-amber" /> Add it to your home screen first</div>
              <p className="text-dim">In Safari, tap Share, then Add to Home Screen, and open the app from there. The home-screen app keeps its own log, separate from this browser tab, so set it up in one place.</p>
            </div>
          )}
          <div className="mt-5"><Restore overwrite={false} /></div>
        </div>
      )}
      {step > 0 && <p className="mb-2 text-dim">Step {step} of 4</p>}
      {step === 1 && <>
        <h1 className="title mb-5">About you</h1>
        <Labeled label="Name"><input className="field" aria-label="Name" value={name} autoComplete="given-name" maxLength={40} onChange={e => setName(e.target.value)} /></Labeled>
        <Labeled label="Body weight" hint="Sets your food targets and a few starting weights."><NumberField label="Body weight in pounds" placeholder="lb" value={bw} min={1} max={600} onChange={setBw} /></Labeled>
      </>}
      {step === 2 && <>
        <h1 className="title mb-5">Your first Monday</h1>
        <StartPicker value={start} onChange={setStart} today={today} />
        <p className="mt-3 text-dim">The whole year runs from this date. Week 1 is always the first week of the Winter build.{start > today ? ' You can do practice workouts before then, starting today.' : ''}</p>
      </>}
      {step === 3 && <>
        <h1 className="title mb-2">Your best lifts</h1>
        <p className="mb-5 text-dim">The most you think you could lift once. A guess is fine, and low is better than high. After the first session the app goes by what you log.</p>
        {LIFTS.map(l => <MaxInput key={l.id} name={l.name} value={maxes[l.id]} onChange={n => setMaxes(m => ({ ...m, [l.id]: n }))} />)}
        <Labeled label="Fastest mile" hint="Optional. The fastest you think you could run one mile. It keeps the fast runs realistic."><TimeField label="Fastest mile" seconds={mile} onChange={setMile} /></Labeled>
      </>}
      {step === 4 && <>
        <h1 className="title mb-2">Your gym</h1>
        <p className="mb-4 text-dim">Untick what you don’t have. The app picks another exercise wherever something is missing.</p>
        <Gear value={gear} onChange={setGear} />
      </>}
      <div className="dock"><div className="flex gap-2">
        {step > 0 && <button className="btn !min-h-[58px]" onClick={() => setStep(step - 1)}>Back</button>}
        <button className="btn btn-hot btn-main" disabled={!ready} onClick={next}>{step === 0 ? 'Set up' : step === 4 ? 'Build my year' : 'Next'}</button>
      </div></div>
    </main>
  )
}
