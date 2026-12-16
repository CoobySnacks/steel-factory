import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { restoreBackup } from '../db/db'
import { online, useCloud } from '../db/cloud'
import { Confirm } from '../ui/kit'

/** Pick a backup file and load it. Asks first when there is something to overwrite. */
export function Restore({ overwrite, onDone }: { overwrite: boolean; onDone?: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cloud = useCloud()
  const load = async (text: string) => {
    setPending(null)
    try { await restoreBackup(text); setError(null); onDone?.() } catch (e) { setError(e instanceof Error ? e.message : 'The backup could not be loaded. Nothing was changed.') }
  }
  return (
    <>
      <button className="btn w-full" onClick={() => input.current?.click()}><Upload size={18} /> Import backup</button>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={async e => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        const text = await f.text()
        if (overwrite) setPending(text); else void load(text)
      }} />
      {error && <p role="alert" className="mt-2 text-bad">{error}</p>}
      {pending && <Confirm title="Replace everything?" danger yes="Replace with the backup" body={`The backup replaces the profile, log and settings ${online && cloud?.token ? 'on this phone, online and on your other phones' : 'on this phone'}. Anything logged since that backup is lost.`} onYes={() => void load(pending)} onClose={() => setPending(null)} />}
    </>
  )
}
