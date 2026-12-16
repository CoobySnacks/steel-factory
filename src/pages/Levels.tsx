import { useState } from 'react'
import { exercise, MAIN_LIFTS } from '../data/exercises'
import { addDays, shortDate } from '../engine/calendar'
import { lastChange, levelOn } from '../engine/levels'
import { FOLLOWS, isUnknown, levelOf, unknownWeight } from '../engine/plan'
import { saveSettings } from '../db/db'
import { useStore } from '../db/store'
import { go } from '../ui/router'
import { Labeled, NumberField, Sheet } from '../ui/kit'

/** The six main lifts: level now, change over four weeks, and a way to set it by hand. */
export function Levels({ title = true }: { title?: boolean }) {
  const s = useStore()
  const [edit, setEdit] = useState<string | null>(null)
  const [value, setValue] = useState<number | null>(null)
  const save = () => {
    if (edit && value) void saveSettings({ levelEdits: [...(s.settings.levelEdits ?? []), { lift: edit, level: value, date: s.today, at: Date.now() }] })
    setEdit(null)
  }
  return (
    <section className={title ? 'card mt-5' : ''}>
      {title && <h2 className="section">Strength levels</h2>}
      <p className="mb-1 mt-1 text-sm text-dim">An estimate of the most you could lift once, from what you log. Every weight on these lifts comes from it.</p>
      <div className="divide">
        {MAIN_LIFTS.map(id => {
          const ex = exercise(id), l = levelOf(id, s.ctx), unknown = isUnknown(id, s.profile) && unknownWeight(id, s.ctx)
          const c = lastChange(l), then = levelOn(l, addDays(s.today, -28)), by = then == null ? 0 : Math.round(l.level) - Math.round(then)
          return (
            <div key={id} className="row py-2.5">
              <span><span className="font-medium">{ex.name}</span>
                <span className="block text-sm text-dim">{unknown ? 'Not found yet' : l.history.length ? `${by ? `${by > 0 ? '+' : ''}${by} lb in 4 weeks` : 'No change in 4 weeks'}${c ? `. Last moved ${shortDate(c.date)}` : ''}` : 'Starting estimate'}{id === 'pull-up' ? '. Includes body weight' : ''}</span></span>
              <span className="flex shrink-0 items-center gap-2"><span className="big text-3xl text-amber">{unknown ? '–' : Math.round(l.level)}</span><button className="chip" aria-label={`Edit ${ex.name} level`} onClick={() => { if (unknown && Object.values(FOLLOWS).includes(id)) return go('profile'); setValue(unknown ? null : Math.round(l.level)); setEdit(id) }}>Edit</button></span>
            </div>
          )
        })}
      </div>
      {edit && (
        <Sheet title={`${exercise(edit).name} level`} onClose={() => setEdit(null)}>
          <Labeled label="The most you could lift once, lb" hint={edit === 'pull-up' ? 'Include your body weight.' : 'Every weight for this lift is worked out from this number, starting now. Your log stays as it is.'}>
            <NumberField label="Strength level in pounds" min={20} max={1500} value={value} onChange={setValue} />
          </Labeled>
          <button className="btn btn-hot w-full" disabled={!value} onClick={save}>Save level</button>
        </Sheet>
      )}
    </section>
  )
}
