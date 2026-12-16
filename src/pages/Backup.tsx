import { useState } from 'react'
import { Download } from 'lucide-react'
import { diffDays, shortDate } from '../engine/calendar'
import { makeBackup, setKV } from '../db/db'
import { useStore } from '../db/store'
import { online } from '../db/cloud'

/** Saves the backup file. On phones the share sheet comes first, so it can go to Files or Drive. */
export function useExport() {
  const { today } = useStore()
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    setError(null)
    try {
      const file = new File([await makeBackup()], `steel-factory-${today}.json`, { type: 'application/json' })
      let saved = false
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); saved = true } catch (e) { if ((e as Error).name === 'AbortError') return }
      }
      if (!saved) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(file)
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      }
      await setKV('lastExport', today)
    } catch { setError('The backup could not be saved. Nothing was changed. Try again.') }
  }
  return { run, error }
}

export function BackupReminder() {
  const s = useStore()
  const { run, error } = useExport()
  const last = s.kv.lastExport as string | undefined
  const snoozed = s.kv.backupSnooze as string | undefined
  const first = s.sessions.map(x => x.performedOn).sort()[0]
  const since = last ?? first
  if (online) return null // saved online, or the card to set that up is already showing
  if (!since || diffDays(s.today, since) < 30 || (snoozed && diffDays(s.today, snoozed) < 7)) return null
  return (
    <div className="card mt-4">
      <div className="font-semibold">Back up your log</div>
      <p className="mb-3 mt-1 text-dim">{last ? `Your last backup was ${shortDate(last)}.` : 'You have not made a backup yet.'} Your log exists only on this phone. Losing it or clearing browser data erases everything.</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-hot" onClick={() => void run()}><Download size={18} /> Export</button>
        <button className="btn" onClick={() => void setKV('backupSnooze', s.today)}>Next week</button>
      </div>
      {error && <p role="alert" className="mt-2 text-bad">{error}</p>}
    </div>
  )
}
