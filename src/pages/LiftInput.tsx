import { ArrowLeftRight } from 'lucide-react'
import { NO_LIFT, isEmpty, type LiftDraft } from '../engine/setup'
import { NumberField } from '../ui/kit'

/** "I don't know" for one number. On while nothing is typed. */
export const DontKnow = ({ on, name, onClick }: { on: boolean; name: string; onClick: () => void }) => (
  <button aria-pressed={on} aria-label={`${name}: I don’t know`} onClick={onClick} className={`min-h-11 w-full rounded-lg px-1 text-sm font-medium leading-tight ${on ? 'border border-hot bg-hot/15 text-amber' : 'bg-plate2 text-dim'}`}>I don’t know</button>
)

/** One lift on one line: how it is typed, the number or the set, and "I don't know". */
export function LiftInput({ name, value, onChange, known = true, error }: { name: string; value: LiftDraft; onChange: (d: LiftDraft) => void; known?: boolean; error?: string }) {
  const max = value.how === 'max'
  return (
    <div className="py-1.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{name}</div>
          <button className="-my-1 flex min-h-11 items-center gap-1 text-left text-sm text-blue" aria-label={`${name}: ${max ? 'my max' : 'a recent set'}. Tap to switch.`} onClick={() => onChange({ how: max ? 'set' : 'max', weight: value.weight, reps: null })}>{max ? 'My max' : 'A recent set'} <ArrowLeftRight size={13} /></button>
        </div>
        <div className={`flex shrink-0 items-center gap-1 ${max ? 'w-[7.6rem]' : ''}`}>
          <NumberField label={`${name}, ${max ? 'most you can lift once' : 'weight of the set'}, in pounds`} placeholder="lb" className={`text-center !px-1 ${max ? '' : '!w-16'}`} max={9999} value={value.weight} onChange={weight => onChange({ ...value, weight })} />
          {!max && <><span className="text-dim">×</span><NumberField label={`${name}, reps of the set`} placeholder="reps" decimal={false} max={999} className="!w-12 text-center !px-1" value={value.reps} onChange={reps => onChange({ ...value, reps })} /></>}
        </div>
        {known && <div className="w-[4.6rem] shrink-0"><DontKnow name={name} on={isEmpty(value)} onClick={() => onChange({ ...NO_LIFT, how: value.how })} /></div>}
      </div>
      {error && <p role="alert" className="pb-1 text-sm text-bad">{error}</p>}
    </div>
  )
}
