import { useSyncExternalStore } from 'react'
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { SERVICE } from '../data/service'
import { db } from './db'
import { previewing } from './preview'
import { ApiError, deleteAccount, forgetSignIn, scan, signIn, signOut, sync, syncedTables, type Api } from './sync'

/** Online saving is part of this build. A preview never touches it. */
export const online = !!SERVICE && !previewing

export const api: Api = async (path, body, token) => {
  let res: Response
  try {
    res = await fetch(SERVICE + path, {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
  } catch { throw new ApiError('offline') }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new ApiError(data?.error ?? 'server')
  return data
}

// ---------- saving by itself ----------

type State = 'idle' | 'saving' | 'offline' | 'error'
let state: State = 'idle'
const watchers = new Set<() => void>()
const set = (s: State) => { if (s !== state) { state = s; watchers.forEach(f => f()) } }
export const useSaving = () => useSyncExternalStore(cb => { watchers.add(cb); return () => watchers.delete(cb) }, () => state)
/** undefined = still reading, null = never signed in here. */
export const useCloud = () => useLiveQuery(async () => (await db.cloud.get(1)) ?? null)

/** One at a time, also when the app is open twice. */
const alone = <T,>(fn: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('steel-factory-sync', fn) as Promise<T> : fn())
let running: Promise<void> | null = null, again = false, timer: ReturnType<typeof setTimeout> | undefined, fails = 0

export function saveNow(): Promise<void> {
  if (!online) return Promise.resolve()
  if (running) { again = true; return running }
  clearTimeout(timer)
  running = (async () => {
    const c = await db.cloud.get(1)
    if (!c?.token) { if (c?.merged) await scan(db, Date.now()); return } // signed out: remember when things changed
    set('saving')
    try { await alone(() => sync(db, api)); fails = 0; set('idle') } catch (e) {
      const code = e instanceof ApiError ? e.code : 'server'
      if (!(e instanceof ApiError)) console.error(e)
      if (code === 'signin' || code === 'stopped') return set('idle')
      set(code === 'offline' ? 'offline' : 'error')
      // Waits longer each time: 15 seconds, then 30, up to 10 minutes.
      timer = setTimeout(() => void saveNow(), Math.min(600_000, 15_000 * 2 ** fails++))
    }
  })().finally(() => { running = null; if (again) { again = false; soon(1000) } })
  return running
}
const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void saveNow(), ms) }

export function startSaving() {
  if (!online) return
  const mine = syncedTables.map(t => `idb://${db.name}/${t}/`)
  Dexie.on('storagemutated', parts => { if (Object.keys(parts).some(p => mine.some(m => p.startsWith(m)))) soon(3000) })
  addEventListener('online', () => { fails = 0; void saveNow() })
  document.addEventListener('visibilitychange', () => { fails = 0; void saveNow() }) // going away and coming back
  setInterval(() => { if (!document.hidden) void saveNow() }, 5 * 60_000)
  void saveNow()
}

// ---------- the invite and an unfinished sign-in survive a trip to the mail app ----------

const keep = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private window */ } },
}
export const invite = { get: () => keep.get('sf-invite') ?? '', set: (v: string) => keep.set('sf-invite', v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) || null) }
export const waiting = {
  get: () => { const [email, at] = (keep.get('sf-code-for') ?? '').split('|'); return email && Date.now() - Number(at) < 15 * 60_000 ? email : null },
  set: (email: string | null) => keep.set('sf-code-for', email && `${email}|${Date.now()}`),
}

/** An invite link looks like …/#/join/CODE. Remembers the code and opens the app. */
export function takeInvite() {
  const m = /^#\/?join\/([\w-]+)/.exec(location.hash)
  if (!m) return
  invite.set(m[1])
  history.replaceState(null, '', '#/account')
  dispatchEvent(new HashChangeEvent('hashchange'))
}

// ---------- what the screens call ----------

export const askCode = (email: string) => api('/code', { email, invite: invite.get() })
export const checkCode = (email: string, code: string): Promise<{ token: string; email: string; owner: boolean; hasLog: boolean }> => api('/verify', { email, code, invite: invite.get() })
export async function finishSignIn(who: { token: string; email: string; owner: boolean }) {
  await signIn(db, who)
  waiting.set(null)
  await saveNow()
}
/** Wrong email at the start. Nothing is logged yet, so there is nothing to save first. */
export const otherEmail = () => alone(() => forgetSignIn(db, api))
export const leave = () => alone(() => signOut(db, api))
export const removeAccount = () => alone(() => deleteAccount(db, api))
export const ownerCall = async (body: object = {}): Promise<{ invite: string; people: { id: number; email: string; created: number; seen: number }[] }> => api('/owner', body, (await db.cloud.get(1))?.token)

const TEXT: Record<string, string> = {
  offline: 'No connection. Check your internet and try again.',
  email: 'That does not look like an email address.',
  invite: 'This app is private. Type the invite code. It is the last part of the link you were sent.',
  wait: 'A code was just sent. Wait a minute before asking for another.',
  limit: 'Too many tries today. Try again tomorrow.',
  mail: 'The email could not be sent. Try again in a minute.',
  code: 'That code is not right. Check the newest email.',
  expired: 'That code has run out. Ask for a new one.',
  signin: 'Sign in again.',
  other: 'This phone holds someone else’s log. Sign in with their email, then sign out, before you use it.',
  busy: 'Something was still being saved. Try again.',
}
export const explain = (e: unknown) => (e instanceof ApiError && TEXT[e.code]) || 'Something went wrong on our side. Try again in a minute.'
