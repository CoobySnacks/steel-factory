import { ALWAYS, FOOD, MEALS } from '../data/food'
import { addDays, shortDate, weekday, weekOf, weekStart } from '../engine/calendar'
import { foodFor, suggestion } from '../engine/food'
import { avg7 } from '../engine/stats'
import { db, logBodyFat, logWaist, logWeight } from '../db/db'
import { useStore } from '../db/store'
import { Check, NumberField } from '../ui/kit'
import { SundayCheck } from './SundayCheck'

export function Food() {
  const s = useStore()
  const start = s.profile.startDate
  const date = s.week < 1 ? start : s.week > 52 ? weekStart(52, start) : s.today
  const f = foodFor(date, s.profile, s.adjustments)
  const sug = suggestion(s.today, s)
  const now = avg7(s.weighins, s.today), before = avg7(s.weighins, addDays(s.today, -7))
  const log = [...s.weighins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14)
  const waists = [...s.waist].sort((a, b) => b.date.localeCompare(a.date))
  const sunday = addDays(s.today, -((weekday(s.today) + 1) % 7))
  return (
    <main className="page">
      <h1 className="title mb-1">Food</h1>
      <p className="mb-4 text-dim">{f.block.name}, week {weekOf(date, start) - f.block.from + 1}.{f.block.id === 'winter' ? (f.weekend ? ' Weekend target.' : ' Weekday target.') : ''}</p>
      <div className="card">
        <div className="big text-6xl">{f.day.kcal.toLocaleString()} <span className="font-sans text-lg font-medium text-dim">kcal</span></div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {([['Protein', f.day.protein], ['Carbs', f.day.carbs], ['Fat', f.day.fat]] as const).map(([n, g]) => (
            <div key={n}><div className="big text-3xl">{g} <span className="font-sans text-sm font-medium text-dim">g</span></div><div className="text-sm text-dim">{n}</div></div>
          ))}
        </div>
        {f.change !== 0 && <p className="mt-3 text-blue">Includes your {f.change > 0 ? '+' : '−'}{Math.abs(f.change)} kcal change for this block.</p>}
      </div>
      {s.week >= 1 && (
        <div className="card mt-2 !py-2">
          <Check on={s.protein.some(p => p.date === s.today)} onChange={v => void (v ? db.protein.put({ date: s.today }) : db.protein.delete(s.today))}>
            <span className="text-lg font-medium">Hit my protein today</span>
          </Check>
        </div>
      )}
      {sug && <div className="mt-4"><SundayCheck s={sug} /></div>}

      <h2 className="section mb-1 mt-8">Meals</h2>
      <table className="w-full text-left">
        <thead><tr className="text-sm text-dim"><th className="py-1 font-medium">Grams</th><th className="text-right font-medium">Protein</th><th className="pl-4 text-right font-medium">Carbs</th><th className="pl-5 text-right font-medium">Fat</th></tr></thead>
        <tbody>
          {f.meals.map((m, i) => (
            <tr key={i} className="border-t border-seam"><td className="py-2.5 pr-2">{MEALS[i]}</td><td className="text-right font-semibold">{m.protein}</td><td className="text-right font-semibold">{m.carbs}</td><td className="text-right font-semibold">{m.fat}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-dim">{ALWAYS}</p>

      <h2 className="section mb-2 mt-8">Body weight</h2>
      <div className="card row">
        <div><div className="big text-5xl">{now ? now.toFixed(1) : '–'}</div><div className="mt-1 text-sm text-dim">{now ? '7-day average, lb' : 'The average shows after two weigh-ins'}</div></div>
        {now != null && before != null && <div className="shrink-0 text-right"><div className="text-lg font-semibold">{now - before >= 0 ? '+' : '−'}{Math.abs(now - before).toFixed(1)} lb</div><div className="text-sm text-dim">since last week</div></div>}
      </div>
      <p className="mt-2">Target: <strong>{FOOD[f.block.id].move}</strong>.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label>Today, lb<NumberField label="Today’s weight in pounds" min={60} max={600} className="mt-1" value={s.weighins.find(w => w.date === s.today)?.weight ?? null} onChange={n => void logWeight(s.today, n)} /></label>
        <label>Waist {sunday === s.today ? 'today' : shortDate(sunday)}, in<NumberField label="Sunday waist in inches" min={15} max={80} className="mt-1" value={s.waist.find(w => w.date === sunday)?.inches ?? null} onChange={n => void logWaist(sunday, n)} /></label>
        <label className="col-span-2">Body fat {sunday === s.today ? 'today' : shortDate(sunday)}, %, optional<NumberField label="Sunday body fat percent" min={3} max={60} className="mt-1" value={s.bodyFat.find(w => w.date === sunday)?.percent ?? null} onChange={n => void logBodyFat(sunday, n)} /></label>
      </div>
      {log.length > 0 && (
        <details className="mt-3"><summary className="min-h-11 py-2 text-blue">Recent weigh-ins</summary>
          <div className="divide">{log.map(w => <div key={w.date} className="row py-2"><span className="text-dim">{shortDate(w.date)}</span><span>{w.weight} lb</span><span className="w-28 text-right text-dim">avg {avg7(s.weighins, w.date)?.toFixed(1) ?? '–'}</span></div>)}</div>
        </details>
      )}
      {waists.length > 0 && <p className="mt-2 text-dim">Waist: {waists.slice(0, 4).map(w => `${shortDate(w.date)} ${w.inches} in`).join(', ')}</p>}

      <h2 className="section mb-2 mt-8">When food changes</h2>
      <p className="mb-2 text-dim">Each Sunday from the third week of a block, the app looks at your 7-day average and may suggest a change. Nothing moves until you agree. After a change it waits two weeks.</p>
      <ul className="divide">
        <li className="py-2.5"><strong>Build blocks.</strong> Gaining too fast, or waist up half an inch: 150 kcal less. Three weeks flat or falling: 150 kcal more. In the fall, flat is on target, so it only counts when most of your main lifts have stopped going up too.</li>
        <li className="py-2.5"><strong>Spring cut.</strong> Losing less than 0.5 lb a week for two weeks: 150 kcal less, down to a floor. Losing more than 1 lb a week: 150 kcal more.</li>
        <li className="py-2.5"><strong>Summer hold.</strong> More than 1.5 lb from where the block started, two weeks running: 150 kcal the other way.</li>
        <li className="py-2.5">Every change comes out of carbs, about 38 g. Protein never changes.</li>
      </ul>
    </main>
  )
}
