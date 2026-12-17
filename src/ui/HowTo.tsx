import { useState } from 'react'
import { exercise } from '../data/exercises'
import { HOWTO } from '../data/howto'
import { SAFETY_NOTE } from './format'
import { Sheet } from './kit'

/** What to use and what the move is, with the steps one tap away. */
export function HowTo({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const ex = exercise(id), how = HOWTO[id]
  const use = <p><span className="text-dim">Use:</span> <span className="font-medium">{how.use}</span></p>
  return (
    <div className="mt-1.5">
      {use}
      <p className="text-dim">{how.what}{ex.cue ? ` ${ex.cue}` : ''}</p>
      <button className="min-h-11 text-left text-blue underline underline-offset-4" aria-label={`How to do it: ${ex.name}`} onClick={() => setOpen(true)}>How to do it</button>
      {open && (
        <Sheet title={ex.name} onClose={() => setOpen(false)}>
          {use}
          {ex.safety && <p className="mt-2 font-medium text-amber">{SAFETY_NOTE}</p>}
          <ol className="my-4 grid gap-3">
            {how.steps.map((x, i) => <li key={i} className="flex gap-3"><span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-plate2 text-sm font-semibold text-amber">{i + 1}</span><span>{x}</span></li>)}
          </ol>
          {ex.cue && <p className="mb-3">{ex.cue}</p>}
          <p className="text-dim">Where you should feel it: <span className="text-text">{how.feel}</span></p>
          <p className="mt-2 text-dim">First time? Start light. Stop if something hurts.</p>
        </Sheet>
      )}
    </div>
  )
}
