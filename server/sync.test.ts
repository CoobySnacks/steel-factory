import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db, eraseAll, makeBackup, restoreBackup, saveProfile, SteelDB } from '../src/db/db'
import { weekOf } from '../src/engine/calendar'
import { ApiError, belongsToOther, deleteAccount, forgetSignIn, inviteIn, scan, signIn, signOut, sync, unsaved, type Api } from '../src/db/sync'
import { did, run, session } from '../src/engine/testkit'
import type { Profile } from '../src/types'
import { testService } from './testdb'

/** Phones against the real service code, with real browser storage rules. */
let n = 0
async function world(email = 'sam@example.com') {
  const s = testService(), invite = await s.invite()
  let cut: number | null = null // the connection drops after this many answers
  const api: Api = async (path, body, token) => {
    if (!s.state.online || cut === 0) throw new ApiError('offline')
    const r = await s.call(path, body, { token: token ?? undefined })
    if (cut != null) cut--
    if (r.status !== 200) throw new ApiError(r.body.error)
    return r.body
  }
  const now = () => (s.state.now += 1000)
  const phone = () => new SteelDB(`phone-${++n}`)
  const join = async (d: SteelDB, who = email) => { await signIn(d, { token: await s.signIn(who, invite), email: who, owner: false }); await sync(d, api, now) }
  const save = (d: SteelDB) => sync(d, api, now)
  return { s, api, now, phone, join, save, invite, dropAfter: (x: number | null) => { cut = x } }
}
const profile = (o: Partial<Profile> = {}) => ({ id: 1 as const, name: 'Sam', bodyWeight: 180, maxes: { squat: 300, bench: 225, press: 135 }, startDate: '2027-01-04', ...o })
const bench = (week: number, weight: number, reps: (number | null)[]) => did('U1', week, weight, reps)
const dump = async (d: SteelDB) => JSON.stringify(await Promise.all([d.profile, d.settings, d.sessions, d.weighins, d.adjustments].map(t => (t as any).toArray())))

describe('A lost phone', () => {
  it('gives the whole log back to a new one', async () => {
    const w = await world(), old = w.phone()
    await old.profile.put(profile())
    await old.sessions.bulkPut(Array.from({ length: 260 }, (_, i) => ({ ...bench(1, 160, [8, 8, 8]), id: `x${String(i).padStart(3, '0')}` })))
    await old.weighins.bulkPut(Array.from({ length: 300 }, (_, i) => ({ date: `d${i}`, weight: 180 })))
    await old.kv.bulkPut([{ key: 'splash', value: 'today' }, { key: 'sunday:2027-01-10', value: { prep: true } }])
    await w.join(old)
    const fresh = w.phone()
    await w.join(fresh)
    expect(await dump(fresh)).toBe(await dump(old))
    expect(await fresh.kv.toArray()).toEqual([{ key: 'sunday:2027-01-10', value: { prep: true } }]) // notes about one phone stay there
    expect(await unsaved(fresh)).toBe(0)
  })
  it('takes a skipped workout along, also to a phone that updates later', async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile())
    await w.join(a); await w.join(b)
    await a.kv.put({ key: 'skip:2027-01-04', value: true })
    await w.save(a); await w.save(b)
    expect(await b.kv.get('skip:2027-01-04')).toBeTruthy()
    // b ran the version before skips existed: it read past that record without keeping it.
    await b.kv.clear(); await b.shadow.delete('kv:skip:2027-01-04')
    await b.cloud.update(1, { tables: 'profile,settings,sessions,weighins,waist,bodyFat,protein,adjustments,kv' })
    await w.save(b)
    expect(await b.kv.get('skip:2027-01-04')).toBeTruthy()
    expect([await unsaved(a), await unsaved(b)]).toEqual([0, 0])
  })
  it('goes on with the year of the phone that trained most, whichever signed in first', async () => {
    const finished = async (d: SteelDB) => (await d.sessions.toArray()).map(s => [s.id, s.week, s.programStart])
    const meet = async (here: number, there: number) => {
      const w = await world(), phone = w.phone(), account = w.phone()
      await phone.profile.put(profile({ name: 'Old' }))
      await phone.sessions.bulkPut(Array.from({ length: here }, (_, i) => bench(i + 1, 160, [8, 8, 8])))
      await account.profile.put(profile({ startDate: '2027-02-01' }))
      await account.sessions.bulkPut(Array.from({ length: there }, (_, i) => ({ ...bench(i + 5, 170, [8, 8, 8]), week: i + 1, programStart: '2027-02-01' })))
      await w.join(account); await w.join(phone); await w.save(account); await w.save(phone)
      expect(await dump(account)).toBe(await dump(phone))
      expect([await unsaved(phone), await unsaved(account)]).toEqual([0, 0])
      expect(await phone.sessions.count()).toBe(here + there)
      expect((await phone.profile.get(1))!.name).toBe('Sam')
      const all = await finished(phone)
      expect(new Set(all.map(x => x[2])).size).toBe(1)
      return { start: (await phone.profile.get(1))!.startDate, weeks: all.map(x => x[1]) }
    }
    expect(await meet(4, 1)).toEqual({ start: '2027-01-04', weeks: [1, 2, 3, 4, 5] })
    expect(await meet(1, 3)).toEqual({ start: '2027-02-01', weeks: [-3, 1, 2, 3] }) // tried once, long ago
  })
  it('survives a connection that drops halfway, both ways', async () => {
    const w = await world(), old = w.phone(), fresh = w.phone()
    await old.profile.put(profile())
    await old.weighins.bulkPut(Array.from({ length: 450 }, (_, i) => ({ date: `d${i}`, weight: 180 + i })))
    w.dropAfter(3)
    await expect(w.join(old)).rejects.toThrow('offline')
    w.dropAfter(null)
    await w.save(old)
    w.dropAfter(2)
    const token = await w.s.signIn('sam@example.com')
    await signIn(fresh, { token, email: 'sam@example.com', owner: false })
    await expect(w.save(fresh)).rejects.toThrow('offline')
    expect(await fresh.weighins.count()).toBe(0) // all or nothing the first time
    w.dropAfter(null)
    await w.save(fresh)
    expect(await fresh.weighins.count()).toBe(450)
  })
})

describe('Two phones', () => {
  const pair = async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile())
    await a.sessions.put(bench(1, 160, [8, 8, 8]))
    await w.join(a); await w.join(b)
    return { ...w, a, b }
  }
  it('see each other’s workouts, changes and deletions', async () => {
    const { a, b, save } = await pair()
    await b.sessions.put(bench(2, 165, [8, 8, 8]))
    await b.profile.put(profile({ name: 'Sammy' }))
    await save(b); await save(a)
    expect(await a.sessions.count()).toBe(2)
    expect((await a.profile.get(1))!.name).toBe('Sammy')
    await a.sessions.delete(bench(2, 165, []).id)
    await save(a); await save(b)
    expect(await b.sessions.count()).toBe(1)
    expect(await dump(a)).toBe(await dump(b))
  })
  it('keep working without a connection and catch up later', async () => {
    const { s, a, b, save } = await pair()
    s.state.online = false
    await a.sessions.put(bench(2, 165, [8]))
    await expect(save(a)).rejects.toThrow('offline')
    expect(await unsaved(a)).toBe(1)
    await b.weighins.put({ date: '2027-01-12', weight: 181 })
    await expect(save(b)).rejects.toThrow('offline')
    s.state.online = true
    await save(a); await save(b); await save(a)
    expect(await dump(a)).toBe(await dump(b))
    expect(await a.weighins.count()).toBe(1)
  })
  it('agree on the newest change to the same record, whoever connects first', async () => {
    const { s, a, b, save } = await pair()
    s.state.online = false
    await a.profile.put(profile({ name: 'Older' })); await expect(save(a)).rejects.toThrow()
    await b.profile.put(profile({ name: 'Newer' })); await expect(save(b)).rejects.toThrow()
    s.state.online = true
    await save(b); await save(a); await save(b)
    expect([(await a.profile.get(1))!.name, (await b.profile.get(1))!.name]).toEqual(['Newer', 'Newer'])
  })
  it('never lose an edit made while an answer is on its way', async () => {
    const { a, b, api, now, save } = await pair()
    await b.profile.put(profile({ name: 'From b' })); await save(b)
    let first = true
    await sync(a, async (p, body, t) => { const r = await api(p, body, t); if (first) { first = false; await a.profile.put(profile({ name: 'Typed just now' })) } return r }, now)
    await save(b)
    expect([(await a.profile.get(1))!.name, (await b.profile.get(1))!.name]).toEqual(['Typed just now', 'Typed just now'])
  })
  it('cope with a clock that is wrong', async () => {
    const { s, a, b, api, save } = await pair()
    const behind = () => s.state.now - 5 * 86_400_000
    await b.profile.put(profile({ name: 'Right clock' })); await save(b)
    await sync(a, api, behind)
    await a.profile.put(profile({ name: 'Slow clock' })); await sync(a, api, behind)
    await save(b)
    expect((await b.profile.get(1))!.name).toBe('Slow clock')
    const ahead = () => s.state.now + 9 * 86_400_000
    await a.profile.put(profile({ name: 'Fast clock' })); await sync(a, api, ahead)
    await save(b)
    s.state.now += 10 * 60_000
    await b.profile.put(profile({ name: 'Last word' })); await save(b); await sync(a, api, ahead)
    expect((await a.profile.get(1))!.name).toBe('Last word')
  })
  it('erase everywhere when the owner of the log erases everything', async () => {
    const { a, b, save } = await pair()
    for (const t of [a.profile, a.settings, a.sessions, a.weighins] as any[]) await t.clear()
    await save(a); await save(b)
    expect([await b.profile.count(), await b.sessions.count()]).toEqual([0, 0])
  })
  it('do nothing more once they are the same', async () => {
    const { s, a, save } = await pair()
    await save(a)
    const before = s.state.calls
    await save(a)
    expect(s.state.calls - before).toBe(1)
  })
})

const doneSets = async (d: SteelDB, id: string) => (await d.sessions.get(id))!.entries.map(e => e.sets.filter(x => x.done).map(x => x.reps))
describe('One workout on two phones', () => {
  const start = async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile()); await w.join(a); await w.join(b)
    return { ...w, a, b, id: bench(2, 165, []).id }
  }
  const agree = async (w: { save: (d: SteelDB) => Promise<void> }, a: SteelDB, b: SteelDB) => { await w.save(a); await w.save(b); await w.save(a); expect(await dump(a)).toBe(await dump(b)) }
  it('keeps a full one when the other phone only tapped Start, whoever connects first', async () => {
    for (const order of ['ab', 'ba']) {
      const w = await start(), { a, b, id } = w
      w.s.state.online = false
      await a.sessions.put(bench(2, 165, [8, 8, 8])); await expect(w.save(a)).rejects.toThrow()
      await b.sessions.put({ ...bench(2, 165, [null, null, null]), finishedAt: null }); await expect(w.save(b)).rejects.toThrow()
      w.s.state.online = true
      await w.save(order === 'ab' ? a : b); await w.save(order === 'ab' ? b : a)
      await agree(w, a, b)
      expect(await doneSets(b, id)).toEqual([[8, 8, 8]])
      expect((await a.sessions.get(id))!.finishedAt).toBe(2)
    }
  })
  it('puts sets from both together, with the newer answer where they differ', async () => {
    const w = await start(), { a, b, id } = w
    await a.sessions.put(bench(2, 165, [8, null, null])); await w.save(a); await w.save(b)
    await b.sessions.put(bench(2, 165, [8, 7, 6])); await w.save(b)
    await a.sessions.put(bench(2, 165, [9, null, null])); await agree(w, a, b) // an older copy with one set corrected
    expect(await doneSets(a, id)).toEqual([[9, 7, 6]])
  })
  it('keeps a run and exercises that only one of them has', async () => {
    const w = await start(), { a, b } = w
    const tue = session('tue', 2, { run: run({ miles: 3.1 }) })
    w.s.state.online = false
    await a.sessions.bulkPut([tue, bench(2, 165, [8])]); await expect(w.save(a)).rejects.toThrow()
    await b.sessions.bulkPut([{ ...tue, run: run({ miles: null, seconds: null }) }, did('U1', 2, 60, [10], { ex: 'db-bench' })]); await expect(w.save(b)).rejects.toThrow()
    w.s.state.online = true
    await agree(w, a, b)
    expect((await b.sessions.get(tue.id))!.run!.miles).toBe(3.1)
    expect((await doneSets(a, bench(2, 165, []).id)).flat().sort()).toEqual([10, 8])
  })
  it('keeps offline sets and the calendar when the other phone moves the start date', async () => {
    const w = await start(), { a, b, id } = w
    const move = async (d: SteelDB, startDate: string) => {
      const p = (await d.profile.get(1))!
      await d.profile.put({ ...p, startDate, moved: [p.startDate] })
      await d.sessions.toCollection().modify(s => { s.programStart = startDate; s.week = weekOf(s.id, startDate) })
    }
    await a.sessions.put(bench(2, 165, [8, null, null])); await w.save(a); await w.save(b)
    w.s.state.online = false
    await b.sessions.put(bench(2, 165, [8, 8, 8])); await b.sessions.put(bench(3, 170, [8])); await expect(w.save(b)).rejects.toThrow()
    w.s.state.online = true
    await move(a, '2026-12-28'); await w.save(a); await w.save(b)
    await agree(w, a, b)
    expect(await doneSets(b, id)).toEqual([[8, 8, 8]])
    expect((await a.sessions.toArray()).map(s => [s.programStart, s.week])).toEqual([['2026-12-28', 3], ['2026-12-28', 4]])
  })
})

describe('A phone the service signed out', () => {
  const out = async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile()); await a.sessions.put(bench(1, 160, [8, 8, 8])); await a.weighins.put({ date: '2027-01-05', weight: 180 })
    await w.join(a); await w.join(b)
    await a.cloud.update(1, { token: null })
    return { ...w, a, b }
  }
  it('does not win with an old edit over a newer one', async () => {
    const w = await out(), { a, b } = w, day = 86_400_000
    await a.profile.put(profile({ name: 'Old edit' })); await scan(a, w.now())
    w.s.state.now += 3 * day
    await b.profile.put(profile({ name: 'New edit' })); await w.save(b)
    w.s.state.now += 3 * day
    await w.join(a); await w.save(b)
    expect([(await a.profile.get(1))!.name, (await b.profile.get(1))!.name]).toEqual(['New edit', 'New edit'])
  })
  it('keeps what was logged meanwhile, also with a slow clock', async () => {
    const w = await out(), { a, b } = w
    await a.sessions.put(bench(1, 160, [8, 8, 8, 8])); await scan(a, w.s.state.now - 86_400_000)
    await signIn(a, { token: await w.s.signIn('sam@example.com'), email: 'sam@example.com', owner: false }, w.s.state.now - 86_400_000)
    await sync(a, w.api, () => w.s.state.now - 86_400_000); await w.save(b)
    expect(await doneSets(b, bench(1, 160, []).id)).toEqual([[8, 8, 8, 8]])
  })
  it('erases or restores itself only, never the online log', async () => {
    for (const how of ['erase', 'restore'] as const) {
      const w = await world(), b = w.phone(), a = db
      for (const t of a.tables) await t.clear()
      await a.profile.put(profile())
      const old = await makeBackup()
      await a.weighins.bulkPut([{ date: '2027-01-05', weight: 180 }, { date: '2027-01-06', weight: 181 }]); await a.sessions.put(bench(1, 160, [8, 8, 8]))
      await w.join(a); await w.join(b)
      await a.cloud.update(1, { token: null })
      if (how === 'erase') await eraseAll(); else await restoreBackup(old)
      expect(await a.sessions.count()).toBe(0)
      await scan(a, w.now())
      await w.join(a); await w.save(b)
      for (const d of [a, b]) expect([await d.profile.count(), await d.weighins.count(), await d.sessions.count()]).toEqual([1, 2, 1])
      await eraseAll(); await w.save(a); await w.save(b) // signed in, it does mean everywhere
      expect([await b.profile.count(), await b.sessions.count()]).toEqual([0, 0])
    }
  })
  it('keeps last year’s workouts where they are when a new year starts', async () => {
    const w = await world(), b = w.phone()
    for (const t of db.tables) await t.clear()
    await db.profile.put(profile()); await db.sessions.put(bench(1, 160, [8]))
    await w.join(db); await w.join(b)
    await saveProfile(profile({ startDate: '2027-01-11' })); await w.save(db); await w.save(b)
    expect((await b.sessions.toArray()).map(s => s.programStart)).toEqual(['2027-01-11'])
    await saveProfile({ ...(await db.profile.get(1))!, startDate: '2028-01-10' }, { newYear: true }); await w.save(db); await w.save(b)
    expect((await b.sessions.toArray()).map(s => s.programStart)).toEqual(['2027-01-11'])
    expect((await b.profile.get(1))!.startDate).toBe('2028-01-10')
  })
  it('lets someone with the wrong email start again, but only before there is a log', async () => {
    const w = await world(), a = w.phone()
    await w.join(a)
    await forgetSignIn(a, w.api)
    expect(await a.cloud.count()).toBe(0)
    await a.profile.put(profile())
    await expect(forgetSignIn(a, w.api)).rejects.toThrow('busy')
    const b = w.phone()
    await w.join(a); await w.join(b)
    for (const t of [a.profile, a.sessions, a.weighins]) await t.clear()
    w.s.state.online = false
    await expect(forgetSignIn(a, w.api, w.now)).rejects.toThrow('offline')
    w.s.state.online = true
    await forgetSignIn(a, w.api, w.now); await w.save(b)
    expect(await b.profile.count()).toBe(0) // erased everywhere, not just here
  })
})

describe('Signing in with a log already on the phone', () => {
  it('puts both logs together on the account’s calendar', async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile()); await a.sessions.bulkPut([bench(2, 160, [8, 8, 8]), bench(3, 165, [8])])
    await w.join(a)
    await b.profile.put(profile({ name: 'Other', startDate: '2027-01-11' }))
    const own = (week: number, weight: number, reps: number[]) => ({ ...bench(week, weight, reps), programStart: '2027-01-11', week: week - 1 })
    await b.sessions.bulkPut([own(2, 100, [5]), own(3, 170, [8, 8, 8]), own(4, 175, [8])])
    await w.join(b); await w.save(a)
    const s = await a.sessions.toArray()
    expect(s.map(x => x.entries[0].sets.length && x.entries[0].sets[0].weight)).toEqual([160, 170, 175]) // the one with more finished sets
    expect(s.map(x => [x.programStart, x.week])).toEqual([['2027-01-04', 2], ['2027-01-04', 3], ['2027-01-04', 4]])
    expect((await b.profile.get(1))!.name).toBe('Sam')
    expect(await dump(a)).toBe(await dump(b))
  })
  it('picks up where it was after being signed out by the service', async () => {
    const w = await world(), a = w.phone(), b = w.phone()
    await a.profile.put(profile()); await a.sessions.put(bench(1, 160, [8]))
    await w.join(a); await w.join(b)
    await w.s.env.DB.prepare('DELETE FROM tokens').run()
    await a.sessions.put(bench(2, 165, [8]))
    await expect(w.save(a)).rejects.toThrow('signin')
    expect((await a.cloud.get(1))!.token).toBeNull()
    await w.join(b)
    await b.sessions.delete(bench(1, 160, []).id); await b.profile.put(profile({ name: 'Newer' })); await w.save(b)
    await w.join(a); await w.save(b)
    expect((await a.sessions.toArray()).map(x => x.week)).toEqual([2]) // its own new workout stays, the deleted one stays deleted
    expect((await a.profile.get(1))!.name).toBe('Newer')
    expect(await dump(a)).toBe(await dump(b))
  })
  it('fills an account that was deleted and made again', async () => {
    const w = await world(), a = w.phone()
    await a.profile.put(profile()); await a.sessions.put(bench(1, 160, [8]))
    await w.join(a)
    await w.api('/delete-account', {}, (await a.cloud.get(1))!.token)
    await expect(w.save(a)).rejects.toThrow('signin')
    await w.join(a)
    const b = w.phone(); await w.join(b)
    expect(await dump(b)).toBe(await dump(a))
    expect(await b.sessions.count()).toBe(1)
  })
  it('never mixes one person’s log into another’s', async () => {
    const w = await world(), a = w.phone()
    await a.profile.put(profile()); await w.join(a)
    expect(await belongsToOther(a, ' SAM@example.com')).toBe(false)
    expect(await belongsToOther(a, 'kim@example.com')).toBe(true)
    await expect(w.join(a, 'kim@example.com')).rejects.toThrow('other')
    await signOut(a, w.api, w.now)
    expect([await a.profile.count(), await a.cloud.count(), await a.shadow.count()]).toEqual([0, 0, 0])
    await w.join(a, 'kim@example.com')
    expect(await a.profile.count()).toBe(0)
    const b = w.phone(); await w.join(b)
    expect(await b.profile.count()).toBe(1) // signing out deleted nothing online
  })
})

describe('Leaving', () => {
  it('does not sign out while something is unsaved', async () => {
    const w = await world(), a = w.phone()
    await a.profile.put(profile()); await w.join(a)
    await a.weighins.put({ date: '2027-01-05', weight: 180 })
    w.s.state.online = false
    await expect(signOut(a, w.api, w.now)).rejects.toThrow('offline')
    expect(await a.profile.count()).toBe(1)
    w.s.state.online = true
    await signOut(a, w.api, w.now)
    const b = w.phone(); await w.join(b)
    expect(await b.weighins.count()).toBe(1)
  })
  it('deletes the account but keeps the log on the phone', async () => {
    const w = await world(), a = w.phone()
    await a.profile.put(profile()); await w.join(a)
    await deleteAccount(a, w.api)
    expect([await a.profile.count(), await a.cloud.count()]).toEqual([1, 0])
    expect((await w.s.env.DB.prepare("SELECT count(*) AS n FROM users WHERE email = 'sam@example.com'").first<{ n: number }>())!.n).toBe(0)
  })
})

it('finds the invite in a link, a message around it or the code alone', () => {
  for (const t of ['https://x.github.io/steel-factory/#/join/AB2CD3EF4G', 'Join me: https://x.github.io/steel-factory/#/join/AB2CD3EF4G !', 'ab2cd3ef4g', ' AB2CD 3EF4G ']) expect(inviteIn(t)).toBe('AB2CD3EF4G')
  expect(inviteIn('  ')).toBe('')
})
