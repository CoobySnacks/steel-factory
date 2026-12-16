import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'

/** Number input that keeps what is being typed and saves on every keystroke. */
export function NumberField({ value, onChange, placeholder, label, decimal = true, className = '', inputRef, min = 0, max = 2000, onEnter }: {
  value: number | null; onChange: (n: number | null) => void; placeholder?: string; label: string; decimal?: boolean
  className?: string; inputRef?: RefObject<HTMLInputElement | null>; min?: number; max?: number; onEnter?: () => void
}) {
  const show = (n: number | null) => (n == null ? '' : String(Math.round(n * 100) / 100))
  const [text, setText] = useState(show(value))
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setText(show(value)) }, [value])
  return (
    <input
      ref={inputRef} aria-label={label} placeholder={placeholder} value={text} inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off" enterKeyHint="done"
      className={`field ${className}`}
      onFocus={e => { focused.current = true; e.target.select() }}
      onBlur={() => { focused.current = false; setText(show(value)) }}
      onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur(); onEnter?.() } }}
      onChange={e => {
        const t = e.target.value.replace(',', '.').replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '')
        setText(t)
        if (t === '') return onChange(null)
        const n = Number(t)
        if (Number.isFinite(n) && n >= min && n <= max) onChange(n)
      }}
    />
  )
}

/** Minutes and seconds, stored as seconds. */
export function TimeField({ seconds, onChange, label }: { seconds: number | null; onChange: (s: number | null) => void; label: string }) {
  const m = seconds == null ? null : Math.floor(seconds / 60)
  const s = seconds == null ? null : Math.round(seconds % 60)
  const set = (mm: number | null, ss: number | null) => onChange(mm == null && ss == null ? null : (mm ?? 0) * 60 + (ss ?? 0))
  return (
    <div className="flex items-center gap-1.5">
      <NumberField label={`${label}, minutes`} placeholder="min" decimal={false} max={600} value={m} onChange={v => set(v, s)} className="text-center !px-1" />
      <span className="text-dim">:</span>
      <NumberField label={`${label}, seconds`} placeholder="sec" decimal={false} max={59} value={s} onChange={v => set(m, v)} className="text-center !px-1" />
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; name: string }[]; value: T | null; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-ink p-1">
      {options.map(o => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-11 flex-1 rounded-lg px-2 font-medium ${value === o.id ? 'bg-hot text-onhot' : 'text-dim'}`}>{o.name}</button>
      ))}
    </div>
  )
}

/** Panel that slides over the bottom of the screen. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto w-full max-w-[34rem] rounded-t-2xl bg-plate text-text backdrop:bg-black/70">
      <div className="max-h-[85dvh] overflow-y-auto p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="row mb-3">
          <h2 className="section">{title}</h2>
          <button className="chip !px-3" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, body, yes, no = 'Cancel', danger, onYes, onClose }: { title: string; body: ReactNode; yes: string; no?: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mb-4 text-dim">{body}</p>
      <div className="grid gap-2">
        <button className={`btn ${danger ? '!bg-bad !text-ink' : 'btn-hot'}`} onClick={onYes}>{yes}</button>
        <button className="btn" onClick={onClose}>{no}</button>
      </div>
    </Sheet>
  )
}

export const Check = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
    <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} className="size-6 shrink-0 accent-hot" />
    <span>{children}</span>
  </label>
)

export const Labeled = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <div className="mb-4">
    <div className="mb-1.5 font-medium">{label}</div>
    {children}
    {hint && <div className="mt-1.5 text-sm text-dim">{hint}</div>}
  </div>
)

export const Heat = ({ value, label }: { value: number; label: string }) => (
  <div className="heat" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
  </div>
)

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 2400); return () => clearTimeout(t) } }, [msg])
  const node = <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-40 flex justify-center">{msg && <span className="rounded-lg bg-text px-4 py-2 font-medium text-ink">{msg}</span>}</div>
  return [setMsg, node] as const
}

export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try { await navigator.clipboard.writeText(text); return 'copied' } catch { /* fall through */ }
  try { await navigator.share({ text }); return 'shared' } catch { return 'failed' }
}
