import type { ISODate } from '../types'
import { addDays, fullDate, mondayOf, nextMonday, shortDate } from '../engine/calendar'

export function StartPicker({ value, onChange, today }: { value: ISODate; onChange: (d: ISODate) => void; today: ISODate }) {
  const coming = nextMonday(today)
  const picks = [...new Set([mondayOf(today), coming, addDays(coming, 7), addDays(coming, 14)])].slice(0, 4)
  return (
    <div>
      <div className="mb-2 grid grid-cols-2 gap-2">
        {picks.map(d => (
          <button key={d} aria-pressed={value === d} onClick={() => onChange(d)} className={`btn ${value === d ? 'btn-hot' : ''}`}>
            {d === mondayOf(today) && d !== coming ? `This week (${shortDate(d)})` : shortDate(d)}
          </button>
        ))}
      </div>
      <label className="block text-sm text-dim">Or pick another week
        <input type="date" className="field mt-1" value={value} onChange={e => e.target.value && onChange(mondayOf(e.target.value))} />
      </label>
      <p className="mt-2">Starts Monday, <strong>{fullDate(value)}</strong>.</p>
    </div>
  )
}
