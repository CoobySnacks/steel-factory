import { useEffect, useRef, useState } from 'react'
import { Pause, Play, SkipForward, X } from 'lucide-react'
import { timeText } from '../engine/runs'

// ---------- sound and buzz ----------
let audio: AudioContext | null = null
/** Phones only allow sound after a tap, so call this from one. */
export const armSound = () => { try { audio ??= new AudioContext(); void audio.resume() } catch { /* no sound */ } }
export function beep(freq = 880, ms = 180, times = 1) {
  try { navigator.vibrate?.(Array.from({ length: times * 2 - 1 }, (_, i) => (i % 2 ? 90 : ms))) } catch { /* no buzz */ }
  if (!audio || audio.state !== 'running') return
  for (let i = 0; i < times; i++) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.28
    o.frequency.value = freq
    g.gain.setValueAtTime(0.25, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000)
    o.connect(g).connect(audio.destination)
    o.start(t)
    o.stop(t + ms / 1000)
  }
}

/** Keeps the screen on while a workout is open. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, gone = false
    const ask = async () => {
      try { const l = await navigator.wakeLock?.request('screen'); if (gone) void l?.release(); else lock = l ?? null } catch { /* not supported */ }
    }
    const back = () => { if (document.visibilityState === 'visible') void ask() }
    void ask()
    document.addEventListener('visibilitychange', back)
    return () => { gone = true; document.removeEventListener('visibilitychange', back); void lock?.release() }
  }, [])
}

const useTick = (on: boolean) => {
  const [, set] = useState(0)
  useEffect(() => { if (on) { const t = setInterval(() => set(x => x + 1), 200); return () => clearInterval(t) } }, [on])
}

// ---------- rest between sets ----------
export interface Rest { endsAt: number; total: number; next: string }
export function RestBar({ rest, onChange }: { rest: Rest; onChange: (r: Rest | null) => void }) {
  useTick(true)
  const left = Math.max(0, (rest.endsAt - Date.now()) / 1000)
  const over = left <= 0
  const rang = useRef(0)
  useEffect(() => {
    if (!over) return
    if (rang.current !== rest.endsAt) { rang.current = rest.endsAt; if (Date.now() - rest.endsAt < 3000) beep(880, 200, 2) }
    const t = setTimeout(() => onChange(null), 4000)
    return () => clearTimeout(t)
  }, [over, rest.endsAt]) // eslint-disable-line
  return (
    <div className="mb-2 rounded-xl bg-plate2 p-3" role="timer" aria-label="Rest timer">
      <div className="row">
        <div>
          <div className={`big text-4xl ${over ? 'text-amber' : ''}`}>{over ? 'Go' : timeText(Math.ceil(left))}</div>
          <div className="text-sm text-dim">Next: {rest.next}</div>
        </div>
        <div className="flex gap-2">
          <button className="chip !bg-seam" onClick={() => onChange({ ...rest, endsAt: Math.max(Date.now(), rest.endsAt) + 15000, total: rest.total + 15 })}>+15 s</button>
          <button className="chip !bg-seam" onClick={() => onChange(null)}>Skip</button>
        </div>
      </div>
      <div className="heat mt-2"><i style={{ width: `${100 - (left / rest.total) * 100}%` }} /></div>
    </div>
  )
}

// ---------- work / rest rounds ----------
export function IntervalTimer({ name, rounds, work, rest, workLabel, restLabel, onRound, onClose }: {
  name: string; rounds: number; work: number; rest: number; workLabel: string; restLabel: string; onRound: (done: number) => void; onClose: () => void
}) {
  // Steps: get ready, then work / rest for every round. No rest after the last one.
  const steps = [{ s: 10, on: false, round: 0 }, ...Array.from({ length: rounds }, (_, i) => [{ s: work, on: true, round: i + 1 }, ...(i < rounds - 1 ? [{ s: rest, on: false, round: i + 1 }] : [])]).flat()]
  const [i, setI] = useState(0)
  const [endsAt, setEndsAt] = useState<number | null>(null) // null = paused
  const [left, setLeft] = useState(steps[0].s)
  const done = useRef(0) // rounds worked to the end; a skipped one doesn't count
  useTick(endsAt != null)
  const finished = i >= steps.length
  const step = steps[Math.min(i, steps.length - 1)]
  const now = endsAt == null ? left : Math.max(0, (endsAt - Date.now()) / 1000)

  const move = (from: number, end: number | null, skipped = false) => {
    if (steps[from].on && !skipped) onRound(++done.current)
    const n = from + 1
    setI(n)
    if (n >= steps.length) { beep(1040, 250, 3); setEndsAt(null); return }
    beep(steps[n].on ? 1040 : 620, 260, steps[n].on ? 2 : 1)
    setLeft(steps[n].s)
    setEndsAt(end == null ? null : end + steps[n].s * 1000)
  }
  useEffect(() => { if (endsAt != null && now <= 0 && !finished) move(i, endsAt) }) // eslint-disable-line
  const toggle = () => { armSound(); if (endsAt == null) setEndsAt(Date.now() + left * 1000); else { setLeft(now); setEndsAt(null) } }

  return (
    <div className={`fixed inset-0 z-50 flex flex-col p-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] ${step.on && !finished ? 'bg-hot text-onhot' : 'bg-ink'}`} role="dialog" aria-modal="true" aria-label={`${name} timer`}>
      <div className="row"><h2 className="section">{name}</h2><button className="chip !bg-black/30 !text-white" aria-label="Close timer" onClick={onClose}><X size={20} /></button></div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="big text-4xl uppercase">{finished ? 'Done' : i === 0 ? 'Get ready' : step.on ? workLabel : restLabel}</div>
        <div className="big my-3 text-[8.5rem]">{finished ? done.current : timeText(Math.ceil(now))}</div>
        <div className="text-xl font-medium">{finished ? 'rounds finished' : `Round ${Math.max(1, step.round + (step.on || i === 0 ? 0 : 1))} of ${rounds}`}</div>
      </div>
      {finished ? <button className="btn btn-hot btn-main" onClick={onClose}>Back to workout</button> : (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button className="btn btn-main !bg-black/40 !text-white" onClick={toggle}>{endsAt == null ? <><Play size={22} /> {i === 0 && left === steps[0].s ? 'Start' : 'Resume'}</> : <><Pause size={22} /> Pause</>}</button>
          <button className="btn !min-h-[58px] !bg-black/40 !text-white" aria-label="Skip to the next part" onClick={() => move(i, endsAt == null ? null : Date.now(), true)}><SkipForward size={22} /></button>
        </div>
      )}
    </div>
  )
}
