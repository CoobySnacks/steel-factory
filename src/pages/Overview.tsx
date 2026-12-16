import { useEffect } from 'react'
import { ChevronLeft, Link2, Lock, Timer } from 'lucide-react'
import type { ISODate, RunPlan } from '../types'
import { REST, SLOTS, type Slot } from '../data/sessions'
import { exercise } from '../data/exercises'
import { INTERVALS } from '../data/runs'
import { longDate, weekStart, shortDate } from '../engine/calendar'
import { BIKE_DAY, dateOf, dayPlan, groupPairs, liftBefore, planDay, planOf, sessionOn, warmsUp, weekMode } from '../engine/plan'
import { platesText, warmUps } from '../engine/plates'
import { legsBeforeRun, mphText, runOn, runScale, scaleRun, speeds, timeText } from '../engine/runs'
import { startSession } from '../db/db'
import { useStore, type Store } from '../db/store'
import { go } from '../ui/router'
import { FIND, phaseName, rirText, SAFETY_NOTE, setsText, stackNote, weightParts, weightText } from '../ui/format'
import { armSound } from '../ui/timer'
import { backToToday, dayInfo } from './Home'

/** What to run and how fast, in words. Used on the overview, the run card and the Runs page. */
export function RunGuide({ plan, s }: { plan: RunPlan; s: Store }) {
  const sp = speeds(s.sessions, s.profile.mileSec)
  const def = plan.interval ? INTERVALS[plan.interval] : null
  if (plan.bike) return <p className="mt-2 text-dim">25–30 minutes of easy cycling. You should be able to talk. It counts as today’s run and stays out of your pace and miles.</p>
  if (plan.minutes) return <p className="mt-2 text-dim">Walk whenever you need to. Log how far you got: it sets the distance of every run from week 3 on.</p>
  const warm = s.profile.newRunner ? scaleRun({ type: 'easy', miles: 1, label: '' }, runScale(s.sessions)).miles : 1
  if (def) {
    return (
      <ol className="mt-2 grid gap-1 text-dim">
        <li>{warm} {warm! <= 1 ? 'mile' : 'miles'} easy at {mphText(sp.easy)}</li>
        <li><span className="text-text">{def.rounds} rounds: {def.detail}.</span> {def.effort === 'fast' ? 'Fast' : 'Hard'} is {mphText(def.effort === 'fast' ? sp.fast : sp.hard)}</li>
        <li>5 minutes easy to finish</li>
      </ol>
    )
  }
  if (plan.type === '5k') return <p className="mt-2 text-dim">{plan.label.startsWith('Timed') ? '3.1 miles as fast as you can hold evenly. Run the first mile a little slower than feels right.' : '3.1 miles at a steady effort you could hold for longer. This sets your first time, so no racing.'}</p>
  return <p className="mt-2 text-dim">Easy pace, {mphText(sp.easy)} on the treadmill at 1% incline. You should be able to talk.</p>
}

export function Overview({ id }: { id: ISODate }) {
  const s = useStore()
  const { week, kind, session, preview, performOn } = dayInfo(id, s)
  const date = preview ? id : performOn
  const run = session?.run?.plan ?? runOn(kind, week, s.ctx, s.today)
  const day = session ? planOf(session) : run?.bike ? BIKE_DAY : dayPlan(kind, week, s.ctx)
  const items = session
    ? session.entries.filter(e => !e.pain).map(e => ({ slot: SLOTS[e.slotId], exerciseId: e.exerciseId, stack: e.stack, scheme: e.scheme, weight: e.sets[0]?.weight ?? e.target, why: e.why, move: e.move, missingGear: false, avoided: null as string | null }))
    : planDay(kind, week, date, s.ctx, preview).map(i => ({ ...i, stack: i.stack, weight: i.target.weight, why: i.target.why, move: i.target.move }))
  const first = !preview && liftBefore(kind, week, s.ctx)
  const legs = preview || session || performOn === id ? null : legsBeforeRun(kind, performOn, s.ctx)
  const upper = dateOf(week, 'A', s.profile.startDate), upperOpen = !sessionOn(upper, s.sessions)?.finishedAt && !s.ctx.skipped?.includes(upper)
  const practice = week < 1
  const outside = week > 52 || (practice && !session && week < s.week)

  const begin = async () => {
    armSound()
    await startSession(id, kind, week, performOn, s.ctx)
    go(`log/${id}`, { replace: true })
  }
  const leave = kind === 'sun' || outside
  useEffect(() => { if (leave) go('train', { replace: true }) }, [leave])
  if (leave) return null

  return (
    <main className="page page-fixed">
      <div className="row mb-4">
        <button className="chip !px-2.5" aria-label="Back" onClick={() => go('train')}><ChevronLeft size={22} /></button>
        <span className="flex items-center gap-1.5 text-dim"><Timer size={18} /> {day.minutes ? `About ${day.minutes} min` : run?.label}</span>
      </div>
      <h1 className="title !text-[3.4rem]">{day.name}</h1>
      {day.note && <p className="mt-1.5">{day.note}</p>}
      <p className="mt-1.5 text-dim">{longDate(id)} · {practice ? 'Practice, at week 1 sets and reps' : `Week ${week} · ${phaseName(week, weekMode(week, s.ctx))}`}</p>

      {!preview && !session && week < s.week && s.week <= 52 && (
        <div className="card mt-4 border border-hot/50">
          <p className="mb-2">This workout is from week {week}. You are in week {s.week} now.</p>
          <button className="btn btn-hot w-full" onClick={() => { backToToday(); go('train', { replace: true }) }}>Go to today</button>
        </div>
      )}
      {items.some(i => i.scheme.find === 'ramp') ? <p className="card mt-4">Where it says “{FIND}”: do one set, say how many reps you had left, and the app gives you the next weight.</p>
        : items.some(i => i.scheme.find) && <p className="card mt-4">The weights you found, for every set this time. Your rating after the last set moves them up or down.</p>}
      {legs && (
        <div className="card mt-4 border border-hot/50">
          <p className={upperOpen ? 'mb-2' : ''}>Legs today will make tomorrow’s {legs} harder.{upperOpen ? ` Do ${dayPlan('A', week, s.ctx).name.toUpperCase()} today instead?` : ''}</p>
          {upperOpen && <button className="btn w-full" onClick={() => go(`day/${upper}`, { replace: true })}>Open {dayPlan('A', week, s.ctx).name}</button>}
        </div>
      )}
      {first && !session && !(legs && upperOpen) && (
        <div className="card mt-4 border border-hot/50">
          <p className="mb-2">{dayPlan(first, week, s.ctx).name} comes before this one. Lifts go in order through the week.</p>
          <button className="btn w-full" onClick={() => go(`day/${dateOf(week, first, s.profile.startDate)}`)}>Open {dayPlan(first, week, s.ctx).name}</button>
        </div>
      )}

      {run && (
        <section className="mt-6">
          <h2 className="section mb-2">{run.bike ? 'Ride first' : 'Run first'}</h2>
          <div className="card"><div className="big text-4xl">{run.label}</div>{run.optional && <span className="tag tag-blue mt-2">Optional this week</span>}<RunGuide plan={run} s={s} /></div>
        </section>
      )}

      {groupPairs(items, i => i.slot as Slot).map(group => {
        const main = group[0].scheme.main
        return (
          <section key={group[0].slot.id} className="mt-7">
            {group.length > 1 && <div className="mb-2 flex items-center gap-1.5 text-sm font-medium text-blue"><Link2 size={16} /> Pair. Alternate sets.</div>}
            <div className="grid gap-5">
              {group.map(i => {
                const ex = exercise(i.exerciseId)
                const ramping = i.scheme.find === 'ramp'
                const [w, unit] = ramping ? [FIND, ''] : weightParts(ex, i.weight)
                const warm = warmsUp(i.slot.id) && main && !ramping && ex.load === 'weight' && i.weight ? warmUps(i.weight, !!ex.barbell) : null
                return (
                  <div key={i.slot.id + i.exerciseId} className={i.missingGear ? 'opacity-70' : ''}>
                    {ex.safety && <p className="mb-1.5 font-medium text-amber">{SAFETY_NOTE}</p>}
                    <h2 className="section border-b border-seam pb-2">{ex.name}{main && <span className="text-hot"> ★</span>}</h2>
                    <div className="mt-2.5 flex flex-wrap items-end justify-between gap-x-3">
                      <div className={`big uppercase ${ramping ? 'text-4xl text-amber' : 'text-5xl'}`}>{w}{unit && <span className="ml-1.5 font-sans text-base font-medium normal-case text-dim">{unit}</span>}</div>
                      <div className="ml-auto text-right"><div className="text-lg font-semibold">{setsText(i.scheme, ex)}</div>{rirText(i.scheme) && <div className="text-sm text-dim">{rirText(i.scheme)}</div>}</div>
                    </div>
                    {i.missingGear ? <p className="mt-1.5 text-bad">Your gym list has nothing for this one. It is left out of the workout.</p>
                      : <p className={`mt-1.5 ${i.move === 'up' || i.move === 'up2' ? 'text-amber' : 'text-dim'}`}>{i.why}</p>}
                    {ramping && ex.load !== 'none' && <p className="mt-1">First set: {weightText(ex, i.weight)}</p>}
                    {i.stack && i.move !== 'stack' && <p className="mt-1 text-blue">{stackNote(i.stack)}</p>}
                    {i.avoided && <p className="mt-1 text-blue">{exercise(i.avoided).name} hurt last time, so this comes first. Swap inside the workout to go back.</p>}
                    {!!('hurt' in i && i.hurt) && <p className="mt-1 text-blue">This hurt last time and your gym has no swap for it. Go light, or leave it out.</p>}
                    {i.scheme.amrap && <p className="mt-1 font-medium text-amber">Rep-max check: on the last set, do as many clean reps as you can and stop one short of failure.</p>}
                    {i.scheme.plus && <p className="mt-1 font-medium text-amber">Plus set: on the last set, do as many clean reps as you can and stop one short of failure. It checks your new level.</p>}
                    {ex.barbell && i.weight != null && <p className="mt-1 text-sm text-dim">Plates: {platesText(i.weight)}</p>}
                    {warm && <p className="mt-1 text-sm text-dim">Warm up: {warm.map(x => `${x.weight} × ${x.reps}`).join(', ')}</p>}
                    {i.scheme.unit !== 'rounds' && <p className="mt-1 text-sm text-dim">Rest {main ? timeText(REST.main) : group.length > 1 ? `${timeText(REST.pair)} between the two, ${timeText(REST.other)} after both` : timeText(REST.other)}</p>}
                    {ex.cue && <p className="mt-1 text-sm text-dim">{ex.cue}</p>}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      <div className="dock"><div>
        {preview ? <button className="btn btn-main" disabled><Lock size={20} /> Opens {shortDate(weekStart(week, s.profile.startDate))}</button>
          : <button className="btn btn-hot btn-main" onClick={() => (session ? go(`log/${id}`, { replace: true }) : void begin())}>{session ? 'Resume workout' : 'Start workout'}</button>}
      </div></div>
    </main>
  )
}
