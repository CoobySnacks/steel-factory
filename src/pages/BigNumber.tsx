import { LIFTS, type LiftKey } from '../engine/setup'
import { Sheet } from '../ui/kit'

/** A second look at a number that is unusually high. It never blocks. */
export function BigNumber({ lift, max, onYes, onFix }: { lift: LiftKey; max: number; onYes: () => void; onFix: () => void }) {
  return (
    <Sheet title="Is that right?" onClose={onFix}>
      <p className="mb-4">That’s a very big {LIFTS.find(l => l.id === lift)!.name.toLowerCase()} for your body weight. Is {Math.round(max)} lb right?</p>
      <div className="grid gap-2">
        <button className="btn btn-hot" onClick={onYes}>Yes, that’s right</button>
        <button className="btn" onClick={onFix}>Let me fix it</button>
      </div>
    </Sheet>
  )
}
