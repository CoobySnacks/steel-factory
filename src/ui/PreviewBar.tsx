import { Eye } from 'lucide-react'
import { endPreview, previewing, skipDays } from '../db/preview'

/** Always in sight while previewing, so nobody mistakes the throwaway log for their own. */
export function PreviewBar({ ready }: { ready: boolean }) {
  if (!previewing) return null
  return (
    <div className="border-b border-blue/40 bg-bluebg px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] text-sm">
      <div className="mx-auto max-w-[34rem]">
        <p className="mb-1.5 flex items-center gap-1.5"><Eye size={16} className="shrink-0 text-blue" /> Preview. Your own log is safe and untouched.</p>
        <div className="flex gap-1.5">
          {ready && <><button className="chip flex-1 justify-center" onClick={() => skipDays(1)}>Next day</button><button className="chip flex-1 justify-center" onClick={() => skipDays(7)}>Next week</button></>}
          <button className="chip flex-1 justify-center !bg-blue !text-ink" onClick={endPreview}>Exit</button>
        </div>
      </div>
    </div>
  )
}
