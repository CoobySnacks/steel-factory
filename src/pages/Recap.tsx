import { useEffect, useState, type ReactNode } from 'react'
import { Share2, X } from 'lucide-react'
import type { ISODate } from '../types'
import { exercise } from '../data/exercises'
import { longDate, shortDate } from '../engine/calendar'
import { num } from '../engine/progression'
import { timeText } from '../engine/runs'
import { compare, hasRecap, recap, type Recap as R, type Span } from '../engine/wrapped'
import { useStore } from '../db/store'
import { Mark } from '../ui/art'
import { HALF, HEAD } from '../ui/logo'
import { useToast } from '../ui/kit'
import { go } from '../ui/router'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const whole = (n: number) => Math.round(n).toLocaleString('en-US')
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts up to the number, unless the phone asks for less motion. */
function Count({ to, digits = 0 }: { to: number; digits?: number }) {
  const [n, setN] = useState(() => (still() ? to : 0))
  useEffect(() => {
    if (still()) { setN(to); return }
    const t0 = performance.now()
    let frame = 0
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1400))
      setN(to * (1 - (1 - k) ** 4))
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const end = setTimeout(() => { cancelAnimationFrame(frame); setN(to) }, 1600) // always ends on the real number
    return () => { cancelAnimationFrame(frame); clearTimeout(end) }
  }, [to])
  return <span className="tabular-nums">{n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}</span>
}

const Lead = ({ children }: { children: ReactNode }) => <p className="text-2xl font-semibold leading-snug">{children}</p>
const Huge = ({ children, unit }: { children: ReactNode; unit?: string }) => (
  <p className="big my-4 text-[clamp(3.6rem,21vw,7rem)] uppercase leading-[.88]">{children}{unit && <span className="mt-2 block text-4xl">{unit}</span>}</p>
)
const Line = ({ left, right, sub }: { left: string; right: string; sub?: string }) => (
  <div className="row border-t-2 border-current/25 py-2.5">
    <span className="font-semibold">{left}{sub && <span className="block text-sm font-medium">{sub}</span>}</span>
    <span className="big shrink-0 text-3xl">{right}</span>
  </div>
)

function BodyRow({ name, s, unit, leaner }: { name: string; s: Span; unit: string; leaner?: boolean }) {
  const f = (n: number) => `${n.toFixed(1)}${unit}`
  return (
    <div className="border-t-2 border-current/25 py-3">
      <p className="font-semibold">{name}</p>
      <p className="big text-4xl">{s.first.value.toFixed(1)} → {f(s.last.value)}</p>
      <p className="mt-1 text-sm font-medium">{leaner ? `Best: ${f(s.low.value)} on ${shortDate(s.low.date)}` : `Peak: ${f(s.high.value)} on ${shortDate(s.high.date)}. Lowest: ${f(s.low.value)} on ${shortDate(s.low.date)}`}</p>
    </div>
  )
}

const FACES = [
  'bg-ink text-text',
  'bg-gradient-to-br from-[#ffb84a] to-[#f26a0c] text-onhot',
  'bg-gradient-to-br from-[#1c4767] to-[#0d1a26] text-text',
  'bg-gradient-to-br from-[#e6ebef] to-[#9aa6b1] text-ink',
  'bg-gradient-to-br from-[#7a2b06] to-[#1d0d05] text-text',
]

function slides(r: R, name: string, today: ISODate): ReactNode[] {
  const out: ReactNode[] = []
  const top = [...r.lifts].sort((a, b) => b.gain - a.gain)[0]
  const like = compare(r.pounds), days = r.minutes / 60 / 24
  out.push(<>
    <div className="mb-5"><Mark size={150} /></div>
    <Lead>{name}, the year is poured.</Lead><Huge>Your {r.year} in steel</Huge>
    <p className="text-lg">{r.year === +today.slice(0, 4) ? `Everything through ${shortDate(today)}. ` : ''}Tap to go.</p>
  </>)
  if (r.pounds > 0) out.push(<>
    <Lead>You lifted</Lead><Huge unit="pounds"><Count to={Math.round(r.pounds)} /></Huge>
    {like && <Lead>That is about {like}.</Lead>}
    <p className="mt-3 text-lg">{whole(r.sets)} sets and {whole(r.reps)} reps.{r.biggestDay ? ` Your biggest day was ${longDate(r.biggestDay.date)}: ${whole(r.biggestDay.value)} lb.` : ''}</p>
  </>)
  if (r.minutes > 0) out.push(<>
    <Lead>You put in</Lead><Huge unit="hours"><Count to={Math.round(r.minutes / 60)} /></Huge>
    {days >= 1 && <Lead>That is {days.toFixed(1)} full days, around the clock.</Lead>}
    {r.longest && <p className="mt-3 text-lg">{r.workouts} workouts. The longest was {r.longest.name}: {Math.round(r.longest.minutes)} minutes on {shortDate(r.longest.date)}.</p>}
  </>)
  if (top) out.push(<>
    <Lead>{top.gain >= 1 ? `Your ${exercise(top.id).name.toLowerCase()} climbed the most` : 'Your main lifts'}</Lead>
    {top.gain >= 1 && <Huge unit="pounds">+<Count to={Math.round(top.gain)} /></Huge>}
    <div className="mt-4">{r.lifts.map(l => <Line key={l.id} left={exercise(l.id).name} sub={`Peak on ${shortDate(l.best.date)}`} right={`${Math.round(l.first.value)} → ${Math.round(l.best.value)}`} />)}</div>
    <p className="mt-2 text-sm">Estimated maxes in lb, first to best.</p>
  </>)
  if (r.heaviest) out.push(<>
    <Lead>The heaviest bar you moved</Lead><Huge unit="pounds"><Count to={r.heaviest.weight} /></Huge>
    <Lead>{exercise(r.heaviest.id).name}, {r.heaviest.reps} {r.heaviest.reps === 1 ? 'rep' : 'reps'}, {longDate(r.heaviest.date)}.</Lead>
    {r.favorite && <p className="mt-4 text-lg">The exercise you saw the most: {exercise(r.favorite.id).name}, {whole(r.favorite.sets)} sets.</p>}
  </>)
  if (r.miles > 0) out.push(<>
    <Lead>You ran</Lead><Huge unit="miles"><Count to={r.miles} digits={r.miles < 100 ? 1 : 0} /></Huge>
    {r.miles >= 26.2 && <Lead>That is {(r.miles / 26.2).toFixed(1)} marathons.</Lead>}
    <div className="mt-4">
      {r.longestRun && <Line left="Longest run" sub={shortDate(r.longestRun.date)} right={`${num(r.longestRun.value)} mi`} />}
      {r.best5k && <Line left="Best 5K" sub={shortDate(r.best5k.date)} right={timeText(r.best5k.value)} />}
      {r.first5k && r.best5k && r.first5k.value - r.best5k.value >= 1 && <Line left="Faster than your first" right={timeText(r.first5k.value - r.best5k.value)} />}
    </div>
  </>)
  if (r.weight || r.waist || r.fat) out.push(<>
    <Lead>{r.fat ? `You were leanest on ${longDate(r.fat.low.date)}` : 'The body you built'}</Lead>
    <div className="mt-5">
      {r.fat && <BodyRow name="Body fat" s={r.fat} unit="%" leaner />}
      {r.weight && <BodyRow name="Body weight, 7-day average" s={r.weight} unit=" lb" />}
      {r.waist && <BodyRow name="Waist" s={r.waist} unit=" in" leaner />}
    </div>
  </>)
  out.push(<>
    <Lead>Your longest streak</Lead><Huge unit={r.streak === 1 ? 'week' : 'weeks in a row'}><Count to={r.streak} /></Huge>
    <p className="text-lg">You trained in {r.weeksTrained} different {r.weeksTrained === 1 ? 'week' : 'weeks'}.{r.topDay ? ` Your day was ${DAY_NAMES[r.topDay.weekday]}, with ${r.topDay.count} workouts.` : ''}</p>
  </>)
  out.push(<><Lead>This year you were</Lead><Huge>{r.title.name}</Huge><Lead>{r.title.line}</Lead></>)
  return out
}

/** A picture to send around. Training numbers only: nothing about weight, waist or body fat. */
async function poster(r: R): Promise<File> {
  await document.fonts.ready
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1920
  const g = c.getContext('2d')!
  const fade = (x1: number, y1: number, ...stops: string[]) => {
    const f = g.createLinearGradient(80, 0, x1, y1)
    stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s))
    return f
  }
  const hot = fade(1000, 0, '#f26a0c', '#ffc766')
  g.fillStyle = fade(1080, 1920, '#2c343d', '#0d0f11', '#4a1c05')
  g.fillRect(0, 0, 1080, 1920)
  // The logo, large and faint, behind the numbers.
  g.save()
  g.globalAlpha = 0.22
  g.fillStyle = '#ff8a24'
  g.translate(330, 760)
  g.scale(2.1, 2.1)
  g.fill(new Path2D(HEAD))
  g.fill(new Path2D(HALF))
  g.translate(512, 0)
  g.scale(-1, 1)
  g.fill(new Path2D(HALF))
  g.restore()
  const text = (t: string, y: number, size: number, fill: string | CanvasGradient, font = '900 {}px "Big Shoulders Display", sans-serif') => {
    const set = () => { g.font = font.replace('{}', String(size)) }
    for (set(); g.measureText(t).width > 920 && size > 24; set()) size -= 4
    g.fillStyle = fill
    g.fillText(t, 80, y)
  }
  text('THE STEEL FACTORY', 170, 76, '#e6ebef')
  text(`MY ${r.year} IN STEEL`, 330, 170, hot)
  g.fillStyle = hot
  g.fillRect(80, 385, 920, 12)
  const top = [...r.lifts].sort((a, b) => b.gain - a.gain)[0]
  const rows: [string, string][] = [[whole(r.pounds), 'pounds lifted'], [whole(r.minutes / 60), 'hours training'], [String(r.workouts), 'workouts']]
  if (r.miles > 0) rows.push([whole(r.miles), 'miles run'])
  if (top && top.gain >= 1) rows.push([`+${Math.round(top.gain)} lb`, `${exercise(top.id).name.toLowerCase()} max`])
  rows.forEach(([n, l], i) => {
    text(n, 590 + i * 245, 170, '#ffffff')
    text(l, 645 + i * 245, 46, '#b9c3cc', '600 {}px Barlow, sans-serif')
  })
  text(r.title.name.toUpperCase(), 1830, 90, hot)
  const blob = await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'))
  return new File([blob], `my-${r.year}-in-steel.png`, { type: 'image/png' })
}

export default function Recap({ year }: { year: number }) {
  const s = useStore()
  const [i, setI] = useState(0)
  const [toast, toastNode] = useToast()
  const open = hasRecap(year, s.today, s.sessions)
  useEffect(() => { if (!open) go('train', { replace: true }) }, [open])
  const r = open ? recap(year, s) : null
  const pages = r ? slides(r, s.profile.name, s.today) : []
  const last = i === pages.length - 1
  const step = (d: number) => setI(x => Math.min(pages.length - 1, Math.max(0, x + d)))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
      if (e.key === 'Escape') go('train')
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  if (!r) return null

  const send = async () => {
    try {
      const file = await poster(r)
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      toast('Picture saved')
    } catch { toast('Could not make the picture') }
  }

  return (
    <main className={`fixed inset-0 z-30 ${FACES[i % FACES.length]}`} aria-label={`Your ${year} in steel`}>
      <div className="mx-auto flex h-full max-w-[34rem] flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="flex gap-1" aria-hidden="true">{pages.map((_, k) => <span key={k} className={`h-1 flex-1 rounded bg-current ${k <= i ? '' : 'opacity-30'}`} />)}</div>
        <div className="row mt-2">
          <span className="text-sm font-semibold">{i + 1} of {pages.length}</span>
          <button className="-mr-2 grid size-11 place-items-center" aria-label="Close" onClick={() => go('train')}><X size={26} /></button>
        </div>
        {/* Tap the right side to go on, the left third to go back. */}
        <div className="flex min-h-0 flex-1 cursor-pointer flex-col overflow-y-auto no-bar" aria-live="polite"
          onClick={e => { const b = e.currentTarget.getBoundingClientRect(); step(e.clientX - b.left < b.width / 3 ? -1 : 1) }}>
          <div key={i} className="recap-in my-auto py-4">{pages[i]}</div>
        </div>
        {last ? (
          <div className="grid gap-2 pt-4">
            <button className="btn btn-main !bg-text !text-ink" onClick={() => void send()}><Share2 size={20} /> Share the highlights</button>
            <p className="text-center text-sm">The picture has training numbers only, nothing about your body.</p>
            <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setI(0)}>Watch it again</button>
          </div>
        ) : (
          <div className="flex justify-between pt-2 font-semibold">
            <button className="min-h-11 pr-6 disabled:opacity-0" disabled={i === 0} onClick={() => step(-1)}>Back</button>
            <button className="min-h-11 pl-6" onClick={() => step(1)}>Next</button>
          </div>
        )}
      </div>
      {toastNode}
    </main>
  )
}
