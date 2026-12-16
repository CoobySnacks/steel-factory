import type { RunPlan } from '../types'
import { CROSS_TRAINING, INTERVALS } from '../data/runs'
import { clampWeek, shortDate, weekStart } from '../engine/calendar'
import { dateOf } from '../engine/plan'
import { fiveKs, mphText, paceText, runLog, runOn, runScale, runWeekFor, speeds, timeText } from '../engine/runs'
import { useStore } from '../db/store'
import { go } from '../ui/router'

export function Runs() {
  const s = useStore()
  const start = s.profile.startDate
  const sp = speeds(s.sessions, s.profile.mileSec)
  const week = clampWeek(s.week)
  const planWeek = runWeekFor(week, start, s.sessions, s.today)
  const fresh = !!s.profile.newRunner
  // today before the start = the plain plan, without repeats
  const runsOf = (w: number, today = start) => ({ tue: runOn('tue', w, s.ctx, today)!, thu: runOn('thu', w, s.ctx, today)!, sat: runOn('sat', w, s.ctx, today)! })
  const now = runsOf(week, s.today)
  const log = runLog(s.sessions).reverse()
  const ks = fiveKs(s.sessions)
  const best = ks.length ? ks.reduce((a, b) => (b.seconds < a.seconds ? b : a)) : null
  const days: ['tue' | 'thu' | 'sat', string, RunPlan][] = [['tue', 'Tuesday', now.tue], ['thu', 'Thursday', now.thu], ['sat', 'Saturday', now.sat]]
  return (
    <main className="page">
      <h1 className="title mb-4">Runs</h1>
      <div className="grid grid-cols-2 gap-2">
        <div className="card">
          <div className="big text-4xl">{mphText(sp.easy).replace(' mph', '')}</div>
          <div className="mt-1 text-sm">mph, easy pace</div>
          <div className="text-sm text-dim">{sp.measured ? paceText(sp.easy[0]) : 'Starting point, 1% incline'}</div>
        </div>
        <div className="card">
          <div className="big text-4xl">{best ? timeText(best.seconds) : '–'}</div>
          <div className="mt-1 text-sm">best 5K</div>
          <div className="text-sm text-dim">{best ? shortDate(best.date) : 'First check in week 13'}</div>
        </div>
      </div>

      <h2 className="section mb-1 mt-8">{s.week < 1 ? 'Week 1' : `This week, week ${week}`}</h2>
      {planWeek < week && !(fresh && week < 3) && <p className="mb-1 text-amber">An earlier week had fewer than two runs, so this week follows plan week {planWeek}.</p>}
      <div className="divide">
        {days.map(([k, d, p]) => (
          <button key={k} className="row w-full py-3 text-left" onClick={() => go(`day/${dateOf(week, k, start)}`)}>
            <span className="text-dim">{d}</span><span className="font-semibold">{p.label}{p.optional ? ', optional' : ''}</span>
          </button>
        ))}
      </div>

      <h2 className="section mb-2 mt-8">How fast</h2>
      <dl className="grid grid-cols-[3.5rem_1fr] gap-y-2">
        <dt className="font-semibold">Easy</dt><dd>{mphText(sp.easy)}. The middle of your last four easy runs. You can talk.</dd>
        <dt className="font-semibold">Fast</dt><dd>{mphText(sp.fast)}. Easy plus 2.0{s.profile.mileSec ? ', up to your fastest mile' : ''}.</dd>
        <dt className="font-semibold">Hard</dt><dd>{mphText(sp.hard)}. Easy plus 1.5 to start. Goes up 0.1 when you finish every round and it feels easy or okay, down 0.2 when you don’t finish. Never faster than fast.</dd>
      </dl>
      <button className="mt-2 min-h-11 text-left text-blue underline underline-offset-4" onClick={() => go('settings')}>{s.profile.mileSec ? `Fastest mile: ${timeText(s.profile.mileSec)}. Change it in Settings` : 'Add your fastest mile in Settings to cap these'}</button>

      <h2 className="section mb-1 mt-8">Interval days</h2>
      <p className="mb-1 text-dim">Every one starts with 1 mile easy and ends with 5 minutes easy.</p>
      <div className="divide">
        {Object.values(INTERVALS).map(i => <div key={i.id} className="row py-2.5"><span className="font-semibold">{i.label}</span><span className="text-dim">{i.detail}</span></div>)}
      </div>
      <p className="mt-3 text-dim">Any easy run can be swapped for 20–25 minutes on the stairmaster, rower or bike. Tap “Cross-train instead” on the run card. It counts as that day’s session and stays out of your pace and miles.</p>

      <h2 className="section mb-1 mt-8">Your runs</h2>
      {log.length ? (
        <div className="divide">
          {log.slice(0, 60).map(({ date, run: r, sessionId }) => (
            <button key={sessionId} className="row w-full py-2.5 text-left" onClick={() => go(`log/${sessionId}`)}>
              <span>
                <span className="block font-medium">{r.cross ? CROSS_TRAINING.find(c => c.id === r.cross!.machine)?.name : r.plan.label}</span>
                <span className="text-sm text-dim">{shortDate(date)}{r.feel ? `, felt ${r.feel}` : ''}</span>
              </span>
              <span className="text-right font-semibold">
                {r.cross ? `${r.cross.minutes} min` : r.miles ? `${r.miles} mi` : `${r.rounds} rounds`}
                {!r.cross && r.seconds ? <span className="block text-sm font-normal text-dim">{timeText(r.seconds)}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : <p className="text-dim">No runs yet. Log one from Tuesday, Thursday or Saturday on the Train tab.</p>}

      <h2 className="section mb-1 mt-8">The full plan</h2>
      {fresh && <p className="mb-2 text-dim">{s.week < 3 ? 'From week 3, the distances follow how far you get in your 20-minute runs.' : `Distances are set to ${Math.round(runScale(s.sessions) * 100)}% of the standard plan, from your first runs.`}</p>}
      <table className="w-full text-left text-[0.92rem]">
        <thead><tr className="text-sm text-dim"><th className="py-1 font-medium">Week</th><th className="font-medium">Tue</th><th className="font-medium">Thu</th><th className="font-medium">Sat</th></tr></thead>
        <tbody>
          {Array.from({ length: 52 }, (_, i) => i + 1).map(w => {
            const r = runsOf(w)
            return (
              <tr key={w} className={`border-t border-seam align-top ${w === s.week ? 'font-semibold text-amber' : ''}`}>
                <td className="py-2 pr-2"><span className="block">{w}</span><span className="text-xs font-normal text-dim">{shortDate(weekStart(w, start))}</span></td>
                <td className="py-2 pr-2">{r.tue.label}</td><td className="py-2 pr-2">{r.thu.label}{r.thu.optional ? ', optional' : ''}</td><td className="py-2">{r.sat.label}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </main>
  )
}
