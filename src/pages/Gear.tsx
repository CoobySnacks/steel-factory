import { EQUIPMENT } from '../data/equipment'
import { Check } from '../ui/kit'

export function Gear({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      <div className="mb-1 flex gap-2">
        <button className="chip" onClick={() => onChange(EQUIPMENT.map(e => e.id))}>Tick all</button>
        <button className="chip" onClick={() => onChange([])}>Clear all</button>
      </div>
      <div className="divide">
        {EQUIPMENT.map(e => <Check key={e.id} on={value.includes(e.id)} onChange={on => onChange(on ? [...value, e.id] : value.filter(x => x !== e.id))}>{e.name}</Check>)}
      </div>
    </div>
  )
}
