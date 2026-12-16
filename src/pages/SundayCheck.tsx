import { db } from '../db/db'
import { useStore } from '../db/store'
import type { Suggestion } from '../engine/food'
import { ADJUST_CARBS, ADJUST_KCAL } from '../data/food'

export function SundayCheck({ s: sug }: { s: Suggestion }) {
  const s = useStore()
  const answer = (accepted: boolean) =>
    void db.adjustments.put({ id: crypto.randomUUID(), date: s.today, blockId: sug.blockId, programStart: s.profile.startDate, kcal: sug.kcal, accepted })
  const kcal = Math.abs(sug.kcal)
  const verb = sug.kcal > 0 ? 'Add' : 'Cut'
  return (
    <div className="card border border-hot/50">
      <h2 className="section">Sunday check</h2>
      <p className="mt-2">{sug.reason}</p>
      <p className="mb-3 mt-1 text-dim">{verb} {kcal} kcal a day, about {Math.round((kcal / ADJUST_KCAL) * ADJUST_CARBS)} g of carbs. Protein stays the same.</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-hot" onClick={() => answer(true)}>{verb} {kcal} kcal</button>
        <button className="btn" onClick={() => answer(false)}>Not this week</button>
      </div>
    </div>
  )
}
