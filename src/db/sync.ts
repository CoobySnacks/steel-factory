import type { Table } from 'dexie'
import type { Profile, Session, SetLog } from '../types'
import { diffDays, moveStart } from '../engine/calendar'
import { runDone } from '../engine/runs'
import type { Cloud, Shadow, SteelDB } from './db'

/**
 * Keeps this phone and the online copy the same. The phone is always usable without a connection:
 * changes wait here and go up later. Each change says which version it was made from, so a change from
 * another phone in between is always noticed: two versions of a workout are put together set by set, and
 * of anything else the newest one stays.
 */
const SYNCED = ['profile', 'settings', 'sessions', 'weighins', 'waist', 'bodyFat', 'protein', 'adjustments', 'kv'] as const
/** What this version saves. When it changes, the next sync reads the whole online copy once more. */
const TABLES = `${SYNCED.join()},skip`
/**
 * Small notes that follow the person. The rest of kv is about this phone only.
 * skip: is not written any more, but phones and the online copy can still hold some. A record that is online has to stay known here.
 */
const follows = (key: string) => key === 'firstUse' || key === 'discoveryHello' || key.startsWith('sunday:') || key.startsWith('skip:')
const CHUNK_ROWS = 100, CHUNK_CHARS = 60_000

export class ApiError extends Error { constructor(public code: string) { super(code) } }
export type Api = (path: string, body: unknown, token?: string | null) => Promise<any>
/** b = the time of the online version a change was made from. 0 = there was none. */
export interface Row { k: string; j: string | null; t: number; b?: number }

const split = (k: string): [string, string] => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)] }
const known = (k: string) => { const [t, id] = split(k); return (SYNCED as readonly string[]).includes(t) && (t !== 'kv' || follows(id)) }
const spot = (d: SteelDB, k: string): [Table, string | number] => { const [t, id] = split(k); return [d.table(t), t === 'profile' || t === 'settings' ? 1 : id] }
const everything = (d: SteelDB) => [...SYNCED.map(t => d.table(t)), d.shadow, d.cloud]

/** Every record on the phone that belongs online, as text. */
async function snapshot(d: SteelDB): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const t of SYNCED) {
    const key = d.table(t).schema.primKey.keyPath as string
    for (const row of await d.table(t).toArray()) if (t !== 'kv' || follows(row.key)) out.set(`${t}:${row[key]}`, JSON.stringify(row))
  }
  return out
}
async function write(d: SteelDB, k: string, j: string | null) {
  const [table, id] = spot(d, k)
  if (j === null) await table.delete(id); else await table.put(JSON.parse(j))
}

const changed = (k: string, j: string | null, s: Shadow | undefined, now: number): Shadow =>
  ({ k, j, t: Math.max(now, (s?.t ?? 0) + 1), dirty: 1, b: baseOf(s) })
/** The online version a record on this phone comes from. */
const baseOf = (s: Shadow | undefined) => (s?.dirty ? s.b ?? 0 : s?.t ?? 0)

const finished = (j: string) => (JSON.parse(j) as Session).entries.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0)

/** Two versions of one workout: everything finished in either stays. Where both have an answer, the newer one counts. */
export function combine(newer: Session, older: Session): Session {
  const sets = (a: SetLog[], b: SetLog[]) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i]?.done || !b[i]?.done ? a[i] ?? b[i] : b[i]))
  const entries = newer.entries.map(e => { const o = older.entries.find(x => x.id === e.id); return o ? { ...e, sets: sets(e.sets, o.sets) } : e })
  const extra = older.entries.filter(o => o.sets.some(x => x.done) && !newer.entries.some(e => e.id === o.id))
  return {
    ...newer, entries: [...entries, ...extra], run: runDone(newer.run) || !runDone(older.run) ? newer.run : older.run,
    startedAt: Math.min(newer.startedAt, older.startedAt), finishedAt: newer.finishedAt ?? older.finishedAt,
  }
}

/** This phone and the online copy both changed the same record. */
function settle(mine: Shadow, r: Row): Shadow {
  const kept: Shadow = { k: r.k, j: mine.j, t: Math.max(mine.t, r.t + 1), dirty: 1, b: r.t }
  if (mine.j === r.j) return { ...r, dirty: 0 }
  const first = mine.t > r.t
  if (r.k.startsWith('sessions:') && mine.j !== null && r.j !== null) {
    const a = JSON.parse(mine.j) as Session, b = JSON.parse(r.j) as Session
    const j = JSON.stringify(first ? combine(a, b) : combine(b, a))
    return j === r.j ? { ...r, dirty: 0 } : { ...kept, j }
  }
  if (r.k === 'profile:1' && mine.j !== null && r.j !== null) {
    const a = JSON.parse(mine.j) as Profile, b = JSON.parse(r.j) as Profile
    const j = JSON.stringify(first ? withMoves(a, b) : withMoves(b, a))
    return j === r.j ? { ...r, dirty: 0 } : { ...kept, j }
  }
  return first ? kept : { ...r, dirty: 0 }
}

/** Two phones moved the start date: the workouts from both have to follow the one that stays. A new year is not a move. */
function withMoves(newer: Profile, older: Profile): Profile {
  if (Math.abs(diffDays(newer.startDate, older.startDate)) >= 364) return newer
  const moved = [...new Set([...(newer.moved ?? []), ...(older.moved ?? []), older.startDate])].filter(x => x !== newer.startDate)
  return moved.some(x => !newer.moved?.includes(x)) ? { ...newer, moved } : newer
}

/** Workouts saved under a start date that has since been moved go along with it. */
async function followStart(d: SteelDB) {
  const p = await d.profile.get(1)
  if (!p?.moved?.length) return
  const old = p.moved.filter(x => x !== p.startDate)
  if (await d.sessions.filter(s => old.includes(s.programStart)).count()) {
    await d.sessions.toCollection().modify(s => { if (old.includes(s.programStart)) moveStart(s, p.startDate) })
  }
  if (await d.adjustments.filter(a => old.includes(a.programStart)).count()) {
    await d.adjustments.toCollection().modify(a => { if (old.includes(a.programStart)) a.programStart = p.startDate })
  }
}

/** Marks what changed on this phone since the last look. */
export const scan = (d: SteelDB, now: number) => d.transaction('rw', everything(d), async () => {
  if (!(await d.cloud.get(1))?.merged) return
  const local = await snapshot(d), seen = new Map((await d.shadow.toArray()).map(s => [s.k, s]))
  const out: Shadow[] = []
  const mark = (k: string, j: string | null) => {
    const s = seen.get(k)
    // Always later than the version it replaces, even if this phone's clock runs behind.
    if ((s?.j ?? null) !== j) out.push(changed(k, j, s, now))
  }
  for (const [k, j] of local) mark(k, j)
  for (const k of seen.keys()) if (!local.has(k)) mark(k, null)
  await d.shadow.bulkPut(out)
})

const sameUser = async (d: SteelDB, token: string) => {
  const c = await d.cloud.get(1)
  if (c?.token !== token) throw new ApiError('stopped') // signed out in the meantime
  return c
}

/** Takes in what the service sent, without losing what was changed here in the meantime. */
const take = (d: SteelDB, token: string, rows: Row[], patch: Partial<Cloud>, now: number) => d.transaction('rw', everything(d), async () => {
  const c = await sameUser(d, token)
  for (const r of rows) {
    if (!known(r.k)) continue
    const [table, id] = spot(d, r.k)
    const here = await table.get(id), j = here === undefined ? null : JSON.stringify(here)
    const seen = await d.shadow.get(r.k)
    let s = seen
    if ((s?.j ?? null) !== j) s = changed(r.k, j, s, now) // edited a moment ago
    const next: Shadow = !s?.dirty ? { ...r, dirty: 0 }
      // What came back is what this phone sent, or what the change here was made from: nobody else touched it.
      : s.j !== r.j && (seen?.j === r.j || s.b === r.t) ? { ...s, t: Math.max(s.t, r.t + 1), b: r.t }
      : settle(s, r)
    if (j !== next.j) await write(d, r.k, next.j)
    await d.shadow.put(next)
  }
  if (rows.length) await followStart(d)
  await d.cloud.put({ ...c, ...patch })
})

/** The account's profile on this phone's earlier start date. Its own workouts follow through "moved". */
function earlierStart(profile: string, startDate: string): string {
  const p = JSON.parse(profile) as Profile
  return JSON.stringify({ ...p, startDate, moved: [...new Set([...(p.moved ?? []), p.startDate])].filter(x => x !== startDate) })
}

/** The first time after signing in: puts this phone's log and the account's log together, losing neither. */
async function merge(d: SteelDB, token: string, api: Api, now: () => number) {
  const online = new Map<string, Row>()
  let since = '0'
  for (;;) {
    const r = await api('/sync', { since }, token)
    for (const x of r.rows as Row[]) if (known(x.k)) online.set(x.k, x)
    since = r.since
    if (!r.more) break
  }
  await d.transaction('rw', everything(d), async () => {
    const c = await sameUser(d, token), at = now()
    // Both have a program: this phone's workouts move onto the account's calendar.
    const mine = await d.profile.get(1), theirs = online.get('profile:1')?.j
    const start = theirs ? (JSON.parse(theirs) as Profile).startDate : null
    const returning = new Map((await d.shadow.toArray()).map(s => [s.k, s]))
    // The year goes on where most of the training is: never back to week 1 because the account was made later, on another phone.
    const done = (of: Session[], from: string) => of.filter(s => s.programStart === from && s.finishedAt).length
    const keepStart = !!mine && !!start && !returning.size && mine.startDate < start && diffDays(start, mine.startDate) < 364
      && done(await d.sessions.toArray(), mine.startDate) > done([...online].flatMap(([k, r]) => (k.startsWith('sessions:') && r.j !== null ? [JSON.parse(r.j) as Session] : [])), start)
    if (mine && start && mine.startDate !== start && !returning.size && !keepStart) {
      await d.sessions.toCollection().modify(s => { if (s.programStart === mine.startDate) moveStart(s, start) })
    }
    const local = await snapshot(d)
    await d.shadow.clear()
    for (const k of new Set([...local.keys(), ...online.keys(), ...returning.keys()])) {
      const j = local.get(k) ?? null, r = online.get(k), s = returning.get(k)
      if (!r) { if (j !== null) await d.shadow.put({ k, j, t: at, dirty: 1, b: 0 }); continue }
      const mine: Shadow = s && s.j === j ? s : { k, j, t: at, dirty: 1, b: baseOf(s) }
      const next: Shadow = keepStart && k === 'profile:1' ? { k, j: earlierStart(r.j!, (JSON.parse(j!) as Profile).startDate), t: Math.max(at, r.t + 1), dirty: 1, b: r.t }
        : j === r.j ? { ...r, dirty: 0 }
        // Signed in here before: only what changed on this phone since then counts.
        : s ? (!mine.dirty ? { ...r, dirty: 0 } : mine.b === r.t ? { ...mine, t: Math.max(mine.t, r.t + 1) } : settle(mine, r))
        // First time: the account's version stays, except for what it does not have.
        : j === null || (r.j !== null && !k.startsWith('sessions:')) ? { ...r, dirty: 0 }
        : r.j === null ? { ...mine, t: Math.max(at, r.t + 1), b: r.t } : settle({ ...mine, t: finished(j) > finished(r.j) ? r.t + 1 : 0 }, r) // the fuller one counts as the newer
      if (next.j !== j) await write(d, k, next.j)
      await d.shadow.put(next)
    }
    await followStart(d)
    await d.cloud.put({ ...c, since, merged: true, tables: TABLES })
  })
}

/** The invite code in whatever someone pasted: the whole link, a message around it, or the code alone. */
export const inviteIn = (text: string) => (/join\/([\w-]+)/i.exec(text)?.[1] ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)

export const unsaved = async (d: SteelDB) => (await d.shadow.toArray()).filter(s => s.dirty).length

/** Sends what changed here, takes in what changed elsewhere, until both are the same. */
export async function sync(d: SteelDB, api: Api, now: () => number = Date.now): Promise<void> {
  let c = await d.cloud.get(1)
  const token = c?.token
  if (!c || !token) throw new ApiError('signin')
  try {
    if (!c.merged) await merge(d, token, api, now)
    // An update that saves more kinds of records reads the whole online copy once more.
    else if (c.tables !== TABLES) await d.cloud.update(1, { since: '0', tables: TABLES })
    await scan(d, now())
    for (let more = false, round = 0; round < 500; round++) {
      c = await sameUser(d, token)
      const rows: Row[] = []
      if (!more) {
        let size = 0
        for (const { dirty, ...r } of await d.shadow.toArray()) if (dirty) {
          size += r.j?.length ?? 0
          if (rows.length && (size > CHUNK_CHARS || rows.length >= CHUNK_ROWS)) break
          rows.push(r)
        }
      }
      const r = await api('/sync', { since: c.since, rows }, token)
      await take(d, token, r.rows, { since: r.since, owner: !!r.owner, ...(r.more ? {} : { saved: now() }) }, now())
      more = r.more
      if (!more) { await scan(d, now()); if (!(await unsaved(d))) return }
    }
    throw new ApiError('server')
  } catch (e) {
    if (e instanceof ApiError && e.code === 'signin') await d.cloud.where('id').equals(1).modify(x => { if (x.token === token) x.token = null })
    throw e
  }
}

// ---------- signing in and out ----------

/** Someone else's log is on this phone. Theirs must be saved and signed out first. */
export async function belongsToOther(d: SteelDB, email: string) {
  const c = await d.cloud.get(1)
  return !!c && c.email !== email.trim().toLowerCase() && !!(await d.profile.get(1))
}

export const signIn = (d: SteelDB, who: { token: string; email: string; owner: boolean }, now = Date.now()) => d.transaction('rw', everything(d), async () => {
  if (await belongsToOther(d, who.email)) throw new ApiError('other')
  await scan(d, now) // what was edited while signed out counts from now, not from after the download
  if ((await d.cloud.get(1))?.email !== who.email) await d.shadow.clear()
  await d.cloud.put({ id: 1, token: who.token, email: who.email, owner: who.owner, since: '0', merged: false, saved: null, tables: TABLES })
})

/** Saves everything online first, then takes the log off this phone. Nothing goes if saving fails. */
export async function signOut(d: SteelDB, api: Api, now: () => number = Date.now) {
  await sync(d, api, now)
  const token = (await d.cloud.get(1))!.token
  await d.transaction('rw', everything(d), async () => {
    await sameUser(d, token!)
    const local = await snapshot(d), seen = new Map((await d.shadow.toArray()).map(s => [s.k, s]))
    if ([...local].some(([k, j]) => seen.get(k)?.j !== j || seen.get(k)?.dirty)) throw new ApiError('busy')
    for (const t of everything(d)) await t.clear()
  })
  await api('/signout', {}, token).catch(() => {})
}

/** Signed in with the wrong email before there was a log: start again with another one. */
export async function forgetSignIn(d: SteelDB, api: Api, now: () => number = Date.now) {
  const c = await d.cloud.get(1), token = c?.token
  if (token && c.merged && !(await d.profile.get(1))) return signOut(d, api, now) // after erasing: that goes online first
  await d.transaction('rw', everything(d), async () => {
    if (await d.profile.get(1)) throw new ApiError('busy')
    for (const t of everything(d)) await t.clear()
  })
  if (token) await api('/signout', {}, token).catch(() => {})
}

/** Deletes the account and the online copy. The log on this phone stays. */
export async function deleteAccount(d: SteelDB, api: Api) {
  await api('/delete-account', {}, (await d.cloud.get(1))?.token)
  await d.transaction('rw', d.cloud, d.shadow, async () => { await d.cloud.clear(); await d.shadow.clear() })
}

export const syncedTables: readonly string[] = SYNCED
