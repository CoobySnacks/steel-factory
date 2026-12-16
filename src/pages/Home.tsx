import { useEffect, useRef, useState } from 'react'
import { Check as Tick, ChevronLeft, ChevronRight, CircleUser, Copy, TriangleAlert } from 'lucide-react'
import type { DayKind, ISODate } from '../types'
import { DAYS } from '../data/sessions'
import { exercise } from '../data/exercises'
import { quoteFor } from '../data/quotes'
import { HOLIDAY_WEEKS } from '../data/program'
import { addDays, blockOf, DAY_KINDS, dayName, diffDays, kindOf, longDate, phaseOf, shortDate, weekOf, weekStart } from '../engine/calendar'
import { dateOf, isOptional, planDay, sessionOn, skippedLift } from '../engine/plan'
import { fallingLifts } from '../engine/stats'
import { suggestion } from '../engine/food'
import { featuredYear } from '../engine/wrapped'
import { runFor } from '../engine/runs'
import { db, logBodyFat, logWaist, logWeight, setKV } from '../db/db'
import { useStore, type Store } from '../db/store'
import { Check, Heat, NumberField, shareText, useToast } from '../ui/kit'
import { DayArt, Mark } from '../ui/art'
import { go } from '../ui/router'
import { weightText } from '../ui/format'
import { BackupReminder } from './Backup'
import { SundayCheck } from './SundayCheck'
import { YearDone } from './YearDone'

let remembered: { day: ISODate; on: ISODate } | null = null // the day you were looking at, kept while the app is open

/** Where a day stands, and how the engine should look at it. */
export function dayInfo(id: ISODate, s: Store) {
  const week = weekOf(id, s.profile.startDate)
  const kind = kindOf(id)
  const session = sessionOn(id, s.sessions)
  const preview = week > s.week
  // Done today if it is this week's, on its planned day if filling in an older week.
  const performOn = week === s.week ? s.today : id
  return { week, kind, session, preview, performOn }
}

function previewLines(id: ISODate, s: Store): [string, string][] {
  const { week, kind, session, preview, performOn } = dayInfo(id, s)
  const run = session?.run?.plan ?? runFor(kind, week, s.profile.startDate, s.sessions, s.today)
  const lifts: [string, string][] = session
    ? session.entries.filter(e => !e.pain).map(e => [exercise(e.exerciseId).name, weightText(exercise(e.exerciseId), e.sets[0]?.weight ?? e.target)])
    : planDay(kind, week, preview ? id : performOn, s.ctx, preview).filter(i => !i.missingGear).map(i => [exercise(i.exerciseId).name, weightText(exercise(i.exerciseId), i.target.weight)])
  return (run ? [['Run', run.label] as [string, string], ...lifts] : lifts).slice(0, 3)
}

function DayCard({ id }: { id: ISODate }) {
  const s = useStore()
  const { week, kind, session } = dayInfo(id, s)
  const plan = DAYS[kind]
  const status = session?.finishedAt ? 'Done' : session ? 'Resume' : isOptional(kind, week, s.ctx) ? 'Optional' : null
  const count = plan.slots.length + (kind === 'tue' || kind === 'thu' || kind === 'sat' ? 1 : 0)
  if (kind === 'sun') return <RestCard id={id} />
  return (
    <button onClick={() => go(session?.finishedAt ? `done/${id}` : `day/${id}`)} className="relative flex h-[25rem] w-full flex-col justify-between overflow-hidden rounded-3xl bg-plate p-4 text-left">
      <DayArt kind={kind} />
      <span className="relative row items-start">
        <span className="tag bg-black/60">{dayName(id)}</span>
        <span className="flex gap-1.5">
          {status && <span className={`tag ${status === 'Optional' ? 'bg-black/60' : 'bg-hot text-onhot'}`}>{status}</span>}
          <span className="tag tag-blue">{plan.tag}</span>
        </span>
      </span>
      <span className="relative block">
        <span className="big block text-[3.5rem] uppercase">{plan.name}</span>
        <span className="mt-1 block font-medium">{plan.minutes ? `About ${plan.minutes} min · ` : ''}{count} {count === 1 ? 'run' : 'exercises'}</span>
        <span className="mt-3 grid gap-1">
          {previewLines(id, s).map(([n, w]) => <span key={n} className="row text-[0.95rem]"><span className="truncate text-text/85">{n}</span><span className="shrink-0 font-semibold">{w}</span></span>)}
        </span>
      </span>
    </button>
  )
}

function RestCard({ id }: { id: ISODate }) {
  const s = useStore()
  const future = id > s.today
  const jobs = (s.kv[`sunday:${id}`] ?? {}) as Record<string, boolean>
  const job = (k: string, v: boolean) => void setKV(`sunday:${id}`, { ...jobs, [k]: v })
  return (
    <div className="relative flex min-h-[25rem] w-full flex-col justify-between overflow-hidden rounded-3xl bg-plate p-4">
      <DayArt kind="sun" />
      <div className="relative row"><span className="tag bg-black/60">Sunday</span><span className="tag tag-blue">Rest</span></div>
      <div className="relative">
        <div className="big mb-3 text-[3.5rem] uppercase">Rest day</div>
        {future ? <p>Weigh in, measure your waist, buy groceries, prep food for the week. Opens {shortDate(id)}.</p> : <>
          <div className="mb-1 grid grid-cols-2 gap-2">
            <label className="text-sm">Weight, lb<NumberField label="Weight in pounds" value={s.weighins.find(w => w.date === id)?.weight ?? null} min={60} max={600} onChange={n => void logWeight(id, n)} className="mt-1" /></label>
            <label className="text-sm">Waist, inches<NumberField label="Waist in inches" value={s.waist.find(w => w.date === id)?.inches ?? null} min={15} max={80} onChange={n => void logWaist(id, n)} className="mt-1" /></label>
            <label className="col-span-2 text-sm">Body fat %, optional<NumberField label="Body fat percent" value={s.bodyFat.find(w => w.date === id)?.percent ?? null} min={2} max={70} onChange={n => void logBodyFat(id, n)} className="mt-1" /></label>
          </div>
          <Check on={!!jobs.groceries} onChange={v => job('groceries', v)}>Groceries</Check>
          <Check on={!!jobs.prep} onChange={v => job('prep', v)}>Prep food for the week</Check>
        </>}
      </div>
    </div>
  )
}

const isDone = (id: ISODate, s: Store) =>
  kindOf(id) === 'sun' ? s.weighins.some(w => w.date === id) || s.waist.some(w => w.date === id) : !!sessionOn(id, s.sessions)?.finishedAt

export function Home() {
  const s = useStore()
  const start = s.profile.startDate
  // Before the year starts, today's workout is open as practice.
  const firstWeek = Math.min(1, s.week, ...s.sessions.filter(x => x.programStart === start).map(x => x.week))
  const home = s.week > 52 ? weekStart(52, start) : s.today
  const [picked, setDayState] = useState<ISODate>(remembered?.on === s.today ? remembered.day : home)
  // A moved start date can leave the picked day outside the year.
  const day = weekOf(picked, start) >= firstWeek && weekOf(picked, start) <= 52 ? picked : home
  const setDay = (d: ISODate) => { remembered = { day: d, on: s.today }; setDayState(d) }
  const week = Math.min(52, weekOf(day, start))
  const practice = week < 1
  const days = DAY_KINDS.map((_, i) => addDays(weekStart(week, start), i))
  const block = blockOf(week), phase = phaseOf(week)
  const [toast, toastNode] = useToast()
  const quote = quoteFor(s.today)

  // Swiping the cards and tapping the strip stay in step.
  const rail = useRef<HTMLDivElement>(null)
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const index = days.indexOf(day)
  const jumped = useRef(false)
  useEffect(() => {
    const el = rail.current, card = el?.children[index] as HTMLElement | undefined
    if (!el || !card) return
    const left = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2
    if (Math.abs(el.scrollLeft - left) > 4) el.scrollTo({ left, behavior: jumped.current ? 'smooth' : 'instant' })
    jumped.current = true
  }, [index, week])
  const onScroll = () => {
    clearTimeout(settle.current)
    settle.current = setTimeout(() => {
      const el = rail.current
      if (!el) return
      const mid = el.scrollLeft + el.clientWidth / 2
      const near = [...el.children].map((c, i) => [Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - mid), i]).sort((a, b) => a[0] - b[0])[0]
      if (near && days[near[1]] !== day) setDay(days[near[1]])
    }, 120)
  }

  const missed: DayKind | null = day === s.today ? skippedLift(s.week, s.today, s.ctx) : null
  const falling = fallingLifts(s.sessions, start, s.week)
  const warned = s.adjustments.some(a => a.accepted && a.blockId === 'spring' && a.programStart === start && diffDays(s.today, a.date) < 21)
  const food = suggestion(s.today, s)
  const recapYear = featuredYear(s.today, s.sessions)

  return (
    <main className="page">
      <header className="row mb-4">
        <h1 className="flex items-center gap-2.5 text-[1.75rem] font-black"><Mark /> The Steel Factory</h1>
        <button className="chip !px-2.5" aria-label="Progress and settings" onClick={() => go('progress')}><CircleUser size={24} /></button>
      </header>

      <div className="mb-4 flex items-start gap-2">
        <figure className="flex-1">
          <blockquote className="text-lg leading-snug text-balance">{quote.text.replace(/\b([Tt]o)-(?=day|morrow|night)/g, '$1-\u2060')}</blockquote>
          <figcaption className="mt-1.5 text-sm text-dim">{quote.by}</figcaption>
        </figure>
        <button className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center text-dim" aria-label="Copy today’s quote" onClick={async () => {
          const r = await shareText(`“${quote.text}”\n— ${quote.by}`)
          toast(r === 'copied' ? 'Quote copied' : r === 'shared' ? 'Quote shared' : 'Could not copy')
        }}><Copy size={18} /></button>
      </div>

      {recapYear && (
        <button className="mb-4 w-full rounded-3xl bg-gradient-to-br from-[#ffc766] to-[#f26a0c] p-5 text-left text-onhot" onClick={() => go(`recap/${recapYear}`)}>
          <span className="block font-semibold">It’s here</span>
          <span className="big block text-5xl uppercase">Your {recapYear} in steel</span>
          <span className="mt-2 block font-semibold">See everything you did this year</span>
        </button>
      )}
      {s.week > 52 && <YearDone />}
      {s.week < 1 && <p className="card mb-4">Your year starts {longDate(start)}, in <strong>{diffDays(start, s.today)} {diffDays(start, s.today) === 1 ? 'day' : 'days'}</strong>. Until then every workout is practice: it teaches the app your weights but does not count toward the 52 weeks.</p>}

      <div className="mb-3">
        {practice ? <div className="font-medium">Practice week <span className="text-dim">· week 1 sets and reps</span></div> : <>
          <div className="mb-2 font-medium">{block.name} <span className="text-dim">· Week {week - block.from + 1} of {block.to - block.from + 1} · {phase.name}</span></div>
          <Heat value={(week - block.from + 1) / (block.to - block.from + 1)} label={`${block.name} progress`} />
        </>}
      </div>

      <nav aria-label="Week" className="mb-3 flex items-center">
        <button className="grid h-14 w-8 shrink-0 place-items-center text-dim disabled:opacity-25" aria-label="Previous week" disabled={week <= firstWeek} onClick={() => setDay(addDays(day, -7))}><ChevronLeft size={22} /></button>
        <div className="grid flex-1 grid-cols-7">
          {days.map(d => {
            const on = d === day, done = isDone(d, s)
            return (
              <button key={d} aria-label={`${longDate(d)}${done ? ', done' : ''}`} aria-current={d === s.today ? 'date' : undefined} aria-pressed={on} onClick={() => setDay(d)}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl ${on ? 'bg-plate2' : ''}`}>
                <span className={`text-xs font-medium ${d === s.today ? 'text-amber' : 'text-dim'}`}>{dayName(d).slice(0, 3)}</span>
                {done ? <span className="grid size-6 place-items-center rounded-full bg-hot text-onhot"><Tick size={15} strokeWidth={3.5} /></span>
                  : <span className={`grid size-6 place-items-center font-semibold ${d === s.today ? 'rounded-full border-2 border-amber text-amber' : ''}`}>{Number(d.slice(8))}</span>}
              </button>
            )
          })}
        </div>
        <button className="grid h-14 w-8 shrink-0 place-items-center text-dim disabled:opacity-25" aria-label="Next week" disabled={week >= 52} onClick={() => setDay(addDays(day, 7))}><ChevronRight size={22} /></button>
      </nav>

      {(day !== home || practice) && <div className="mb-3 flex gap-2">
        {day !== home && <button className="chip" onClick={() => setDay(home)}>Back to today</button>}
        {practice && <button className="chip" onClick={() => setDay(start)}>See day one</button>}
      </div>}

      {missed && (
        <div className="card mb-3 border border-hot/50">
          <p className="mb-2 font-medium">You have not done {DAYS[missed].name}. Do it today?</p>
          <button className="btn btn-hot w-full" onClick={() => go(`day/${dateOf(s.week, missed, start)}`)}>Open {DAYS[missed].name}</button>
        </div>
      )}
      {HOLIDAY_WEEKS.includes(week) && <p className="mb-3 text-dim">Holiday week. Any two lifts and one run are a full week. The rest is extra.</p>}

      <div ref={rail} onScroll={onScroll} className="no-bar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[6%]" aria-label="This week’s workouts">
        {days.map(d => <div key={d} className="w-full shrink-0 snap-center">{Math.abs(days.indexOf(d) - index) <= 2 ? <DayCard id={d} /> : <div className="h-[25rem] rounded-3xl bg-plate" />}</div>)}
      </div>

      {s.week <= 52 && kindOf(s.today) !== 'sun' && (
        <div className="card mt-4 row">
          <div><div className="font-medium">Morning weight</div><div className="text-sm text-dim">Only the 7-day average counts.</div></div>
          <div className="w-28 shrink-0"><NumberField label="Morning weight in pounds" placeholder="lb" className="text-center" min={60} max={600} value={s.weighins.find(w => w.date === s.today)?.weight ?? null} onChange={n => void logWeight(s.today, n)} /></div>
        </div>
      )}

      {falling.length >= 2 && !warned && (
        <div className="card mt-4 border border-bad/60">
          <div className="mb-1 flex items-center gap-2 font-semibold"><TriangleAlert size={18} className="text-bad" /> You are probably under-eating</div>
          <p className="mb-3 text-dim">{falling.map(f => exercise(f).name).join(' and ')} fell more than 5% in three weeks. Add 150 kcal a day, all from carbs.</p>
          <button className="btn btn-hot w-full" onClick={() => void db.adjustments.put({ id: crypto.randomUUID(), date: s.today, blockId: 'spring', programStart: start, kcal: 150, accepted: true })}>Add 150 kcal</button>
        </div>
      )}
      {food && falling.length < 2 && <div className="mt-4"><SundayCheck s={food} /></div>}
      <BackupReminder />
      {toastNode}
    </main>
  )
}
