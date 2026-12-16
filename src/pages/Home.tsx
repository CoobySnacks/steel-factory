import { useEffect, useRef, useSyncExternalStore } from 'react'
import { ChartLine, Check as Tick, ChevronLeft, ChevronRight, CircleUser, Copy, TriangleAlert } from 'lucide-react'
import type { DayKind, ISODate, WeekChoice } from '../types'
import { exercise, namesOf } from '../data/exercises'
import { quoteFor } from '../data/quotes'
import { HOLIDAY_WEEKS } from '../data/program'
import { addDays, blockOf, DAY_KINDS, dayName, diffDays, kindOf, longDate, shortDate, weekOf, weekStart } from '../engine/calendar'
import { BIKE_DAY, dateOf, dayPlan, isOptional, planDay, planOf, sessionOn, skippedLift, weekMode } from '../engine/plan'
import { findLabel } from '../engine/setup'
import { fallingLifts } from '../engine/stats'
import { droppedLifts, readyToStart, weekOffer } from '../engine/weeks'
import { suggestion } from '../engine/food'
import { featuredYear } from '../engine/wrapped'
import { askAboutBike, runOn } from '../engine/runs'
import { db, logBodyFat, logWaist, logWeight, saveSettings, setKV, skipDay } from '../db/db'
import { useStore, type Store } from '../db/store'
import { Check, Heat, NumberField, shareText, useToast } from '../ui/kit'
import { DayArt, Mark } from '../ui/art'
import { go } from '../ui/router'
import { FAT_NOTE, phaseName, targetText } from '../ui/format'
import { SaveOnlineCard } from './Account'
import { BackupReminder } from './Backup'
import { SundayCheck } from './SundayCheck'
import { YearDone } from './YearDone'

/** A day someone tapped to look at. It only lasts while they are looking: the app always comes back to today by itself. */
let looking: { day: ISODate; on: ISODate } | null = null
const watchers = new Set<() => void>()
const look = (l: typeof looking) => { looking = l; watchers.forEach(f => f()) }
const useLooking = () => useSyncExternalStore(cb => { watchers.add(cb); return () => watchers.delete(cb) }, () => looking)
export const backToToday = () => look(null)

const AWAY = 10 * 60_000 // put the phone down this long and the app is on today again
let hiddenAt = 0
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now()
  else if (hiddenAt && Date.now() - hiddenAt > AWAY) backToToday()
})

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
  const run = session?.run?.plan ?? runOn(kind, week, s.ctx, s.today)
  const lifts: [string, string][] = session
    ? session.entries.filter(e => !e.pain).map(e => [exercise(e.exerciseId).name, targetText(exercise(e.exerciseId), e.scheme, e.sets[0]?.weight ?? e.target)])
    : planDay(kind, week, preview ? id : performOn, s.ctx, preview).filter(i => !i.missingGear).map(i => [exercise(i.exerciseId).name, targetText(exercise(i.exerciseId), i.scheme, i.target.weight)])
  return (run ? [[run.bike ? 'Ride' : 'Run', run.label] as [string, string], ...lifts] : lifts).slice(0, 3)
}

function DayCard({ id }: { id: ISODate }) {
  const s = useStore()
  const { week, kind, session } = dayInfo(id, s)
  const plan = session ? planOf(session) : runOn(kind, week, s.ctx, s.today)?.bike ? BIKE_DAY : dayPlan(kind, week, s.ctx)
  const joined = (s.kv.firstUse as string | undefined) ?? ''
  const status = session?.finishedAt ? 'Done' : session ? 'Resume' : s.ctx.skipped?.includes(id) ? 'Skipped' : week < Math.min(s.week, 53) && week >= 1 && id >= joined ? (isOptional(kind, week, s.ctx) ? null : 'Skipped') : isOptional(kind, week, s.ctx) ? 'Optional' : null
  const count = (session?.entries.length ?? plan.slots.length) + (kind === 'tue' || kind === 'thu' || kind === 'sat' ? 1 : 0)
  if (kind === 'sun') return <RestCard id={id} />
  const find = session?.finishedAt || s.profile.discovery?.unknown.length === undefined ? null : findLabel(planDay(kind, week, id, s.ctx, true), week)
  return (
    <button onClick={() => go(session?.finishedAt ? `done/${id}` : `day/${id}`)} className="relative flex h-[25rem] w-full flex-col justify-between overflow-hidden rounded-3xl bg-plate p-4 text-left">
      <DayArt kind={kind} />
      <span className="relative row items-start">
        <span className="tag bg-black/60">{dayName(id)}</span>
        <span className="flex gap-1.5">
          {status && <span className={`tag ${status === 'Optional' || status === 'Skipped' ? 'bg-black/60' : 'bg-hot text-onhot'}`}>{status}</span>}
          <span className="tag tag-blue">{plan.tag}</span>
        </span>
      </span>
      <span className="relative block">
        {find?.full && <span className="tag mb-2 inline-block bg-hot uppercase text-onhot">Discovery week</span>}
        {find?.text && <span className="block font-semibold text-amber">{find.text}</span>}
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
            <label className="col-span-2 text-sm">Body fat %, optional<NumberField label="Body fat percent" value={s.bodyFat.find(w => w.date === id)?.percent ?? null} min={3} max={60} onChange={n => void logBodyFat(id, n)} className="mt-1" /><span className="mt-1 block text-dim">{FAT_NOTE}</span></label>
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
  const seen = useLooking()
  const picked = seen?.on === s.today ? seen.day : home // a new day always starts on today
  // A moved start date can leave the picked day outside the year.
  const day = weekOf(picked, start) >= firstWeek && weekOf(picked, start) <= 52 ? picked : home
  const setDay = (d: ISODate) => look(d === home ? null : { day: d, on: s.today })
  const week = Math.min(52, weekOf(day, start))
  const practice = week < 1
  const days = DAY_KINDS.map((_, i) => addDays(weekStart(week, start), i))
  const block = blockOf(week)
  const [toast, toastNode] = useToast()
  const quote = quoteFor(s.today)

  // Swiping the cards and tapping the strip stay in step.
  const rail = useRef<HTMLDivElement>(null)
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const index = days.indexOf(day)
  const jumped = useRef(false)
  /** Where the app itself is sliding the cards to. null = the person is moving them. */
  const heading = useRef<number | null>(null)
  const byHand = () => { heading.current = null }
  useEffect(() => {
    const el = rail.current, card = el?.children[index] as HTMLElement | undefined
    if (!el || !card) return
    const left = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2))
    heading.current = null
    if (Math.abs(el.scrollLeft - left) > 4) {
      heading.current = left
      el.scrollTo({ left, behavior: jumped.current ? 'smooth' : 'instant' })
    }
    jumped.current = true
  }, [index, week])
  const onScroll = () => {
    clearTimeout(settle.current)
    settle.current = setTimeout(() => {
      const el = rail.current
      if (!el) return
      // A slide that stutters on a busy phone is not a swipe: finish it, and keep the day that was tapped.
      if (heading.current != null) {
        if (Math.abs(el.scrollLeft - heading.current) > 4) el.scrollTo({ left: heading.current, behavior: 'instant' })
        else heading.current = null
        return
      }
      const mid = el.scrollLeft + el.clientWidth / 2
      const near = [...el.children].map((c, i) => [Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - mid), i]).sort((a, b) => a[0] - b[0])[0]
      if (near && days[near[1]] !== day) setDay(days[near[1]])
    }, 120)
  }

  const missed: DayKind | null = day === s.today ? skippedLift(s.week, s.today, s.ctx) : null
  const missedOn = missed && dateOf(s.week, missed, start), missedName = missed && dayPlan(missed, s.week, s.ctx).name
  const dropped = droppedLifts(s.ctx, s.today)
  const fell = fallingLifts(s.sessions, start, s.week)
  const underfed = dropped.length > 0 || fell.length >= 2
  const offer = weekOffer(s.ctx, s.today)
  const answer = (choice: WeekChoice) => offer && void saveSettings({ weeks: { ...s.settings.weeks, [offer.monday]: choice } })
  const warned = s.adjustments.some(a => a.accepted && a.blockId === 'spring' && a.programStart === start && diffDays(s.today, a.date) < 21)
  const food = suggestion(s.today, s)
  const recapYear = featuredYear(s.today, s.sessions)

  return (
    <main className="page">
      <header className="row mb-4">
        <h1 className="flex items-center gap-2.5 text-[1.75rem] font-black"><Mark /> The Steel Factory</h1>
        <span className="flex gap-2"><button className="chip !px-2.5" aria-label="Progress" onClick={() => go('progress')}><ChartLine size={24} /></button><button className="chip !px-2.5" aria-label="Profile" onClick={() => go('profile')}><CircleUser size={24} /></button></span>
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

      <SaveOnlineCard />
      {recapYear && (
        <button className="mb-4 w-full rounded-3xl bg-gradient-to-br from-[#ffc766] to-[#f26a0c] p-5 text-left text-onhot" onClick={() => go(`recap/${recapYear}`)}>
          <span className="block font-semibold">It’s here</span>
          <span className="big block text-5xl uppercase">Your {recapYear} in steel</span>
          <span className="mt-2 block font-semibold">See everything you did this year</span>
        </button>
      )}
      {s.week > 52 && <YearDone />}
      {s.week < 1 && <p className="card mb-4">Your year starts {longDate(start)}, in <strong>{diffDays(start, s.today)} {diffDays(start, s.today) === 1 ? 'day' : 'days'}</strong>. Until then every workout is practice: it {s.profile.discovery ? 'helps you find the weights you don’t know' : 'teaches the app your weights'} but does not count toward the 52 weeks.</p>}

      {readyToStart(s.ctx, s.today) && (
        <button className="mb-4 w-full rounded-3xl bg-gradient-to-br from-[#ffc766] to-[#f26a0c] p-5 text-left text-onhot" onClick={() => go('baseline')}>
          <span className="big block text-4xl uppercase">Your baseline is ready</span>
          <span className="mt-1 block font-semibold">See every weight you found and where each lift starts</span>
        </button>
      )}
      {s.profile.discovery && !s.profile.discovery.done && s.week <= 2 && !s.kv.discoveryHello && (
        <div className="card mb-4 border border-hot/50">
          <p className="text-lg font-semibold">{s.profile.discovery.unknown.length === 3 ? 'For two weeks you choose the weights and the app learns. From week 3 it tells you what to lift.' : 'Some exercises say “Find your weight”. For two weeks you choose those weights and the app learns. From week 3 it tells you what to lift on them too.'}</p>
          <button className="btn btn-hot mt-3 w-full" onClick={() => void setKV('discoveryHello', true)}>Got it</button>
        </div>
      )}
      {offer && (
        <div className="card mb-4 border border-hot/50">
          <p className="font-semibold">{offer.kind === 'scheduled' ? 'This is a deload week, and you are still climbing' : offer.week > s.week ? 'Make next week a deload?' : 'Make this week a deload?'}</p>
          <p className="mb-3 mt-1 text-dim">{offer.reason} {offer.kind === 'scheduled' ? 'Standard: 2 sets of 5 at 80%. Maintenance: 2 sets of each main lift at last time’s weight and reps.' : 'Main lifts drop to 80% for one week. The rest of your year does not move.'}</p>
          <div className="grid grid-cols-2 gap-2">
            {offer.kind === 'scheduled' ? <><button className="btn btn-hot" onClick={() => answer('deload')}>Standard deload</button><button className="btn" onClick={() => answer('maintain')}>Maintenance week</button></>
              : <><button className="btn btn-hot" onClick={() => answer('deload')}>Make it a deload</button><button className="btn" onClick={() => answer('normal')}>No, keep going</button></>}
          </div>
        </div>
      )}

      {askAboutBike(s.week, s.ctx) && (
        <div className="card mb-4 border border-hot/50">
          <p className="font-semibold">Building legs this fall?</p>
          <p className="mb-3 mt-1 text-dim">Thursday can be an easy bike ride instead of a run. Running costs a little leg growth; cycling does not appear to. It goes back to running after the fall.</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-hot" onClick={() => void saveSettings({ fallAsked: start })}>Keep running</button>
            <button className="btn" onClick={() => void saveSettings({ fallAsked: start, thursday: { mode: 'bike', by: 'fall', year: start } })}>Switch to bike</button>
          </div>
        </div>
      )}

      <div className="mb-3">
        {practice ? <div className="font-medium">Practice week <span className="text-dim">· week 1 sets and reps</span></div> : <>
          <div className="mb-2 font-medium">{block.name} <span className="text-dim">· Week {week - block.from + 1} of {block.to - block.from + 1} · {phaseName(week, weekMode(week, s.ctx))}</span></div>
          <Heat value={(week - block.from + 1) / (block.to - block.from + 1)} label={`${block.name} progress`} />
        </>}
      </div>

      <nav aria-label="Week" className="mb-3 flex items-center">
        <button className="grid h-14 w-10 shrink-0 place-items-center text-dim disabled:opacity-25" aria-label="Previous week" disabled={week <= firstWeek} onClick={() => setDay(addDays(day, -7))}><ChevronLeft size={22} /></button>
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
        <button className="grid h-14 w-10 shrink-0 place-items-center text-dim disabled:opacity-25" aria-label="Next week" disabled={week >= 52} onClick={() => setDay(addDays(day, 7))}><ChevronRight size={22} /></button>
      </nav>

      {week !== weekOf(home, start) && s.week >= 1 && (
        <div className="card mb-3 border border-hot/50">
          <p className="mb-2 font-medium">{s.week > 52 ? `You’re looking at week ${week}.` : `You’re looking ${week > s.week ? 'ahead at' : 'back at'} week ${week}. This is week ${s.week}.`}</p>
          <button className="btn btn-hot w-full" onClick={backToToday}>{s.week > 52 ? 'Back to the last week' : 'Go to today'}</button>
        </div>
      )}
      {((day !== home && week === weekOf(home, start)) || practice) && <div className="mb-3 flex gap-2">
        {day !== home && <button className="chip" onClick={() => setDay(home)}>Back to today</button>}
        {practice && <button className="chip" onClick={() => setDay(start)}>See day one</button>}
      </div>}

      {missed && missedOn && (
        <div className="card mb-3 border border-hot/50">
          <p className="mb-2 font-medium">You have not done {missedName}. Do it today?</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-hot" onClick={() => go(`day/${missedOn}`)}>Open {missedName}</button>
            <button className="btn" onClick={() => { void skipDay(missedOn); toast(`Skipped. It stays under ${dayName(missedOn)}.`) }}>Skip it</button>
          </div>
        </div>
      )}
      {HOLIDAY_WEEKS.includes(week) && <p className="mb-3 text-dim">Holiday week. Two lifts and one run are a full week, on any days you like. The rest is extra.</p>}

      <div ref={rail} onScroll={onScroll} onPointerDown={byHand} onTouchStart={byHand} onWheel={byHand} onKeyDown={byHand} className="no-bar relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[6%]" aria-label="This week’s workouts">
        {days.map(d => <div key={d} className="w-full shrink-0 snap-center">{Math.abs(days.indexOf(d) - index) <= 2 ? <DayCard id={d} /> : <div className="h-[25rem] rounded-3xl bg-plate" />}</div>)}
      </div>

      {s.week <= 52 && kindOf(s.today) !== 'sun' && (
        <div className="card mt-4 row">
          <div><div className="font-medium">Morning weight</div><div className="text-sm text-dim">Only the 7-day average counts.</div></div>
          <div className="w-28 shrink-0"><NumberField label="Morning weight in pounds" placeholder="lb" className="text-center" min={60} max={600} value={s.weighins.find(w => w.date === s.today)?.weight ?? null} onChange={n => void logWeight(s.today, n)} /></div>
        </div>
      )}

      {underfed && !warned && (
        <div className="card mt-4 border border-bad/60">
          <div className="mb-1 flex items-center gap-2 font-semibold"><TriangleAlert size={18} className="text-bad" /> You are probably under-eating</div>
          <p className="mb-3 text-dim">{dropped.length ? `${namesOf(dropped)} fell short two sessions in a row.` : `${namesOf(fell)} fell more than 5% in three weeks.`} Add 150 kcal a day, all from carbs.</p>
          <button className="btn btn-hot w-full" onClick={() => void db.adjustments.put({ id: crypto.randomUUID(), date: s.today, blockId: 'spring', programStart: start, kcal: 150, accepted: true })}>Add 150 kcal</button>
        </div>
      )}
      {food && !underfed && <div className="mt-4"><SundayCheck s={food} /></div>}
      <BackupReminder />
      {toastNode}
    </main>
  )
}
