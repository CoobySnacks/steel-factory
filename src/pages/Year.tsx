import { BLOCKS, KEY_DATES, PHASES } from '../data/program'
import { FOOD } from '../data/food'
import { addDays, blockOf, phaseOf, shortDate, weekStart } from '../engine/calendar'
import { foodFor } from '../engine/food'
import { useStore } from '../db/store'

export function Year() {
  const s = useStore()
  const start = s.profile.startDate
  const started = s.week >= 1 && s.week <= 52
  const here = started ? blockOf(s.week).id : null
  const dates = KEY_DATES.map(k => ({ ...k, date: k.week === 1 && k.day === 0 ? s.begun : addDays(weekStart(k.week, start), k.day) }))
  const nextUp = dates.find(k => k.date >= s.today)
  return (
    <main className="page">
      <h1 className="title mb-1">The year</h1>
      <p className="mb-5 text-dim">
        {shortDate(s.begun)} to {shortDate(addDays(weekStart(52, start), 6))}. {started ? `You are in week ${s.week} of 52.` : s.week < 1 ? 'Not started yet.' : 'Finished.'}
      </p>
      <ol>
        {BLOCKS.map(b => {
          const on = b.id === here, past = s.week > b.to
          const from = weekStart(b.from, start)
          const kcal = foodFor(from, s.profile, s.adjustments).day.kcal
          const weekend = FOOD[b.id].weekend ? foodFor(addDays(from, 5), s.profile, s.adjustments).day.kcal : null
          const into = on ? (s.week - b.from + 0.5) / (b.to - b.from + 1) : 0
          return (
            <li key={b.id} className="relative pb-7 pl-9" style={{ minHeight: `${(b.to - b.from + 1) * 0.9}rem` }}>
              <span className={`absolute bottom-0 left-[9px] top-1 w-[6px] rounded-full ${past ? 'bg-hot' : 'bg-seam'}`}
                style={on ? { background: `linear-gradient(var(--color-hot) ${into * 100}%, var(--color-seam) ${into * 100}%)` } : undefined} />
              {on && <span className="absolute left-0 size-6 -translate-y-1/2 rounded-full border-4 border-ink bg-amber" style={{ top: `${into * 100}%` }} aria-hidden="true" />}
              <div className="row items-baseline"><h2 className="section">{b.name}</h2>{on && <span className="tag tag-hot shrink-0">You are here</span>}</div>
              <p className="text-sm text-dim">Weeks {b.from}–{b.to} · {shortDate(from)} – {shortDate(addDays(weekStart(b.to, start), 6))}</p>
              <p className="mt-2 text-lg font-medium">{b.goal}</p>
              <dl className="mt-2 grid grid-cols-[4.2rem_1fr] gap-x-3 gap-y-1.5">
                <dt className="text-dim">Lifting</dt><dd>{b.lifting}</dd>
                <dt className="text-dim">Running</dt><dd>{b.running}</dd>
                <dt className="text-dim">Food</dt><dd>{kcal.toLocaleString()} kcal{weekend ? `, ${weekend.toLocaleString()} on weekends` : ''}</dd>
              </dl>
            </li>
          )
        })}
      </ol>

      <h2 className="section mb-1 mt-4">Phases</h2>
      <p className="mb-2 text-dim">What the main lifts (★) do. “Reps left” is how many more you could have done.</p>
      <table className="w-full text-left">
        <thead><tr className="text-sm text-dim"><th className="py-1 font-medium">Weeks</th><th className="font-medium">Phase</th><th className="font-medium">Sets × reps</th><th className="text-right font-medium">Reps left</th></tr></thead>
        <tbody>
          {PHASES.map(p => (
            <tr key={p.from} className={`border-t border-seam ${started && phaseOf(s.week) === p ? 'font-semibold text-amber' : ''}`}>
              <td className="py-2.5">{p.from === p.to ? p.from : `${p.from}–${p.to}`}</td>
              <td>{p.name}</td>
              <td>{p.sets} × {p.lo === p.hi ? p.lo : `${p.lo}–${p.hi}`}{p.deload ? ' at 80%' : ''}</td>
              <td className="text-right">{p.rir ? (p.rir[0] === p.rir[1] ? p.rir[0] : p.rir.join('–')) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="section mb-1 mt-8">Key dates</h2>
      <div className="divide">
        {dates.map(k => (
          <div key={k.week + k.what} className={`flex gap-4 py-2.5 ${k.date < s.today ? 'text-dim' : ''} ${k === nextUp ? 'font-semibold text-amber' : ''}`}>
            <span className="w-16 shrink-0">{shortDate(k.date)}</span><span>{k.what}</span>
          </div>
        ))}
      </div>
    </main>
  )
}
