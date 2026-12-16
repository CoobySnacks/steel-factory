import Dexie, { type Table } from 'dexie'
import type { Adjustment, BodyFatLog, DayKind, ISODate, KV, Profile, ProteinLog, Session, Settings, WaistLog, WeighIn } from '../types'
import { ADDED_IN_2, DEFAULT_EQUIPMENT, GEAR_VERSION } from '../data/equipment'
import { newEntry, planDay, type Ctx } from '../engine/plan'
import { weekOf } from '../engine/calendar'
import { runFor } from '../engine/runs'

/** Everything lives here, in this browser, on this device. There is no server. */
class SteelDB extends Dexie {
  profile!: Table<Profile & { id: 1 }, number>
  settings!: Table<Settings & { id: 1 }, number>
  sessions!: Table<Session, ISODate>
  weighins!: Table<WeighIn, ISODate>
  waist!: Table<WaistLog, ISODate>
  bodyFat!: Table<BodyFatLog, ISODate>
  protein!: Table<ProteinLog, ISODate>
  adjustments!: Table<Adjustment, string>
  kv!: Table<KV, string>
  constructor() {
    super('steel-factory')
    this.version(1).stores({ profile: 'id', settings: 'id', sessions: 'id', weighins: 'date', waist: 'date', protein: 'date', adjustments: 'id', kv: 'key' })
    this.version(2).stores({ bodyFat: 'date' }) // added later; everything already on the phone stays
  }
}
export const db = new SteelDB()

export const DEFAULT_SETTINGS: Settings = { equipment: DEFAULT_EQUIPMENT, steps: {}, rdlCap: 225, clock: {}, stackMax: {} }

/** Fills in anything a settings record saved by an older version does not have yet. */
export function readSettings(saved?: Partial<Settings>): Settings {
  const s = { ...DEFAULT_SETTINGS, ...saved }
  if (saved?.equipment && (saved.gearVersion ?? 1) < 2) s.equipment = [...new Set([...saved.equipment, ...ADDED_IN_2])]
  return { ...s, gearVersion: GEAR_VERSION }
}

export async function readAll() {
  const [profile, settings, sessions, weighins, waist, bodyFat, protein, adjustments, kv] = await Promise.all([
    db.profile.get(1), db.settings.get(1), db.sessions.toArray(), db.weighins.toArray(), db.waist.toArray(), db.bodyFat.toArray(),
    db.protein.toArray(), db.adjustments.toArray(), db.kv.toArray(),
  ])
  return {
    profile: profile ?? null, settings: readSettings(settings), sessions, weighins, waist, bodyFat, protein, adjustments,
    kv: Object.fromEntries(kv.map(r => [r.key, r.value])) as Record<string, unknown>,
  }
}
export type AllData = Awaited<ReturnType<typeof readAll>>

export const setKV = (key: string, value: unknown) => db.kv.put({ key, value })
export const saveSettings = async (patch: Partial<Settings>) => {
  await db.transaction('rw', db.settings, async () => {
    const now = await db.settings.get(1)
    await db.settings.put({ ...readSettings(now), ...patch, id: 1 })
  })
}

/** Saves the profile. A moved start date re-labels this year's sessions so weeks still line up. */
export async function saveProfile(p: Profile, opts: { newYear?: boolean } = {}) {
  await db.transaction('rw', db.profile, db.sessions, async () => {
    const before = await db.profile.get(1)
    await db.profile.put({ ...p, id: 1 })
    if (before && !opts.newYear && before.startDate !== p.startDate) {
      await db.sessions.toCollection().modify(s => {
        if (s.programStart === before.startDate) { s.programStart = p.startDate; s.week = weekOf(s.id, p.startDate) }
      })
    }
  })
}

export async function startSession(id: ISODate, kind: DayKind, week: number, performedOn: ISODate, ctx: Ctx) {
  if (await db.sessions.get(id)) return
  const items = planDay(kind, week, performedOn, ctx)
  const plan = runFor(kind, week, ctx.profile.startDate, ctx.sessions, performedOn)
  await db.sessions.add({
    id, kind, week, programStart: ctx.profile.startDate, performedOn, startedAt: Date.now(), finishedAt: null, bodyWeight: ctx.bodyWeight,
    // Exercises with no matching equipment are left out: they can't be done here.
    entries: items.filter(i => !i.missingGear).map(i => newEntry(i.slot.id, i.exerciseId, i.scheme, i.target, i.stack)),
    run: plan ? { plan, miles: null, seconds: null, where: 'treadmill', feel: null, rounds: null, cross: null } : null,
  })
}

/** Every tap in a workout goes through here, so closing the app loses nothing. */
export const editSession = (id: ISODate, fn: (s: Session) => void) =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    if (!s) return
    fn(s)
    await db.sessions.put(s)
  })

/** Workouts done before the year starts. */
export const clearPractice = (start: ISODate) => db.sessions.where('id').below(start).filter(s => s.programStart === start).delete()

export const logWeight = (date: ISODate, weight: number | null) => (weight ? db.weighins.put({ date, weight }) : db.weighins.delete(date))
export const logWaist = (date: ISODate, inches: number | null) => (inches ? db.waist.put({ date, inches }) : db.waist.delete(date))
export const logBodyFat = (date: ISODate, percent: number | null) => (percent ? db.bodyFat.put({ date, percent }) : db.bodyFat.delete(date))

// ---------- backup ----------

const TABLES = ['profile', 'settings', 'sessions', 'weighins', 'waist', 'bodyFat', 'protein', 'adjustments', 'kv'] as const
/** Not in backups made before these existed. */
const NEWER: string[] = ['bodyFat']

export async function makeBackup(): Promise<string> {
  const data = Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await db.table(t).toArray()])))
  return JSON.stringify({ app: 'steel-factory', version: 1, exportedAt: new Date().toISOString(), data })
}

export async function restoreBackup(text: string) {
  let parsed: { app?: string; version?: number; data?: Record<string, unknown> }
  try { parsed = JSON.parse(text) } catch { throw new Error('That file is not a Steel Factory backup.') }
  const data = parsed?.data
  const profile = Array.isArray(data?.profile) ? (data.profile[0] as Profile | undefined) : undefined
  if (parsed?.app !== 'steel-factory' || !data || !TABLES.every(t => Array.isArray(data[t]) || (NEWER.includes(t) && data[t] === undefined)) || !profile?.startDate || !profile.maxes) {
    throw new Error('That file is not a Steel Factory backup.')
  }
  if ((parsed.version ?? 1) > 1) throw new Error('This backup comes from a newer version of the app. Close the app, open it again, then retry.')
  // All or nothing: if any part fails, the phone keeps what it had.
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) { await db.table(t).clear(); await db.table(t).bulkPut((data[t] ?? []) as object[]) }
  })
}

export const eraseAll = () => db.transaction('rw', TABLES.map(t => db.table(t)), async () => { for (const t of TABLES) await db.table(t).clear() })
