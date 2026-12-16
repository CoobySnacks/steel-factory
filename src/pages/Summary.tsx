import { useEffect } from 'react'
import { ArrowDown, ArrowUp, Equal, Star } from 'lucide-react'
import type { ISODate } from '../types'
import { exercise } from '../data/exercises'
import { CROSS_TRAINING } from '../data/runs'
import { longDate } from '../engine/calendar'
import { planOf, summarize } from '../engine/plan'
import { runDone, timeText } from '../engine/runs'
import { useStore } from '../db/store'
import { go } from '../ui/router'
import { targetText } from '../ui/format'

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
  const levels = rows.filter(r => r.level)
  const r = session.run
  return (
    <main className="page page-fixed">
      <p className="text-dim">{longDate(session.performedOn)}</p>
      <h1 className="title !text-[3.4rem]">{planOf(session).name}<span className="block text-hot">Done</span></h1>

      {r && runDone(r) && (
        <div className="card mt-5"><div className="big text-4xl">{r.cross ? `${r.cross.minutes} min ${CROSS_TRAINING.find(c => c.id === r.cross!.machine)?.name.toLowerCase()}` : r.miles ? `${r.miles} mi` : `${r.rounds} rounds`}</div>
          {!r.cross && r.miles && r.seconds ? <p className="mt-1 text-dim">{timeText(r.seconds)}, {timeText(r.seconds / r.miles)} per mile{r.rounds ? `, ${r.rounds} rounds` : ''}</p> : null}</div>
      )}

      {levels.length > 0 && (
        <section className="mt-6"><h2 className="section mb-2">Strength levels</h2>
          <div className="grid gap-2">{levels.map(({ entry, level, weight, exerciseId, scheme }) => {
            const l = level!, ex = exercise(entry.exerciseId), by = Math.round(l.to) - Math.round(l.from)
            return (
              <div key={entry.id} className="card">
                <div className="row items-baseline"><span className="font-semibold">{ex.name}</span><span className="shrink-0 text-sm text-dim">Next: {targetText(exercise(exerciseId), scheme, weight)}</span></div>
                <div className="big mt-1 text-4xl">{l.first || !by ? '' : <><span className="text-dim">{Math.round(l.from)}</span> → </>}<span className="text-amber">{Math.round(l.to)}</span> <span className="font-sans text-base font-medium text-dim">lb{ex.load === 'added' ? ', with body weight' : ''}</span></div>
                <p className="mt-1 text-dim">{entry.scheme.find ? 'Your starting level, from the weight you found.'
                  : l.missed ? 'Off day. One short session changes nothing.'
                  : l.dropped ? `Two short sessions in a row. ${ex.name} level ${by} lb.`
                  : by > 0 ? `${ex.name} level +${by} lb.${l.plus ? ' Next session ends with a plus set to confirm.' : ''}`
                  : `Level unchanged.${l.plus ? ' Next session ends with a plus set to check it.' : ''}`}</p>
              </div>
            )
          })}</div>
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
                  <div className="row items-baseline"><span className="font-semibold">{x.name}{x.entry.scheme.main && <Star size={13} className="ml-1 inline fill-hot text-hot" aria-label="Main lift" />}</span><span className="shrink-0 font-semibold">{targetText(exercise(x.exerciseId), x.scheme, x.weight)}</span></div>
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
