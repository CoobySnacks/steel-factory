import { useEffect } from 'react'
import { ArrowDown, ArrowUp, Equal, Star } from 'lucide-react'
import type { ISODate } from '../types'
import { exercise } from '../data/exercises'
import { DAYS } from '../data/sessions'
import { CROSS_TRAINING } from '../data/runs'
import { longDate } from '../engine/calendar'
import { summarize } from '../engine/plan'
import { runDone, timeText } from '../engine/runs'
import { useStore } from '../db/store'
import { go } from '../ui/router'
import { weightText } from '../ui/format'

const CHANGE = {
  up: { Icon: ArrowUp, word: 'Up', cls: 'bg-hot text-onhot' },
  same: { Icon: Equal, word: 'Same', cls: 'bg-plate2 text-text' },
  down: { Icon: ArrowDown, word: 'Down', cls: 'bg-bluebg text-blue' },
}

export function Summary({ id }: { id: ISODate }) {
  const s = useStore()
  const session = s.sessions.find(x => x.id === id)
  const missing = !session
  useEffect(() => { if (missing) go('train', { replace: true }) }, [missing])
  if (!session) return null
  const rows = summarize(session, s.ctx)
  const maxes = rows.filter(r => r.newMax != null)
  const r = session.run
  return (
    <main className="page page-fixed">
      <p className="text-dim">{longDate(session.performedOn)}</p>
      <h1 className="title !text-[3.4rem]">{DAYS[session.kind].name}<span className="block text-hot">Done</span></h1>

      {r && runDone(r) && (
        <div className="card mt-5"><div className="big text-4xl">{r.cross ? `${r.cross.minutes} min ${CROSS_TRAINING.find(c => c.id === r.cross!.machine)?.name.toLowerCase()}` : r.miles ? `${r.miles} mi` : `${r.rounds} rounds`}</div>
          {!r.cross && r.miles && r.seconds ? <p className="mt-1 text-dim">{timeText(r.seconds)}, {timeText(r.seconds / r.miles)} per mile{r.rounds ? `, ${r.rounds} rounds` : ''}</p> : null}</div>
      )}

      {maxes.length > 0 && (
        <section className="mt-6"><h2 className="section mb-2">{maxes.every(m => m.firstMax) ? 'First estimated maxes' : 'New estimated max'}</h2>
          <div className="grid grid-cols-2 gap-2">{maxes.map(m => <div key={m.entry.id} className="card"><div className="big text-4xl text-amber">{Math.round(m.newMax!)} <span className="font-sans text-base font-medium text-dim">lb</span></div><div className="mt-1 text-sm">{m.name}{exercise(m.entry.exerciseId).load === 'added' ? ', with body weight' : ''}</div></div>)}</div>
        </section>
      )}

      {rows.length > 0 && (
        <section className="mt-6"><h2 className="section mb-1">Next time</h2>
          <div className="divide">{rows.map(x => {
            const c = CHANGE[x.change]
            return (
              <div key={x.entry.id} className="flex gap-3 py-3.5">
                <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg ${c.cls}`}><c.Icon size={20} strokeWidth={3} aria-label={c.word} /></span>
                <div className="min-w-0 flex-1">
                  <div className="row items-baseline"><span className="font-semibold">{x.name}{x.entry.scheme.main && <Star size={13} className="ml-1 inline fill-hot text-hot" aria-label="Main lift" />}</span><span className="shrink-0 font-semibold">{weightText(exercise(x.exerciseId), x.weight)}</span></div>
                  <div className="text-dim">{x.why}</div>
                </div>
              </div>
            )
          })}</div>
        </section>
      )}
      {!rows.length && !runDone(r) && <p className="mt-5 text-dim">Nothing was logged for this day. Open it to fill it in.</p>}
      <div className="dock"><div className="flex gap-2"><button className="btn !min-h-[58px]" onClick={() => go(`log/${id}`)}>Edit</button><button className="btn btn-hot btn-main" onClick={() => go('train')}>Done</button></div></div>
    </main>
  )
}
