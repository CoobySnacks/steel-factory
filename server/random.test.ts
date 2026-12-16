import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { SteelDB } from '../src/db/db'
import { addDays, moveStart, weekOf } from '../src/engine/calendar'
import { ApiError, scan, signIn, sync, type Api } from '../src/db/sync'
import { did } from '../src/engine/testkit'
import { testService } from './testdb'

/** Three phones of one person doing random things in a random order, mostly without a connection. */
const random = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const ROUNDS = Number(process.env.ROUNDS ?? 12), START = '2027-01-04'

it.each(Array.from({ length: ROUNDS }, (_, i) => i + 1))('loses no finished set, and all phones agree (round %i)', async seed => {
  const r = random(seed), pick = <T,>(x: T[]) => x[Math.floor(r() * x.length)]
  const s = testService(), email = 'owner@example.com'
  let cut: number | null = null
  const api: Api = async (path, body, token) => {
    if (cut === 0) throw new ApiError('offline')
    const x = await s.call(path, body, { token: token ?? undefined })
    if (cut != null) cut--
    if (x.status !== 200) throw new ApiError(x.body.error)
    return x.body
  }
  const phones = [0, 1, 2].map(i => ({ d: new SteelDB(`random-${seed}-${i}`), skew: i === 2 ? Math.round((r() - 0.5) * 1e8) : 0, joined: false }))
  type Phone = (typeof phones)[number]
  const clock = (p: Phone) => () => s.state.now + p.skew
  const join = async (p: Phone) => { await signIn(p.d, { token: await s.signIn(email), email, owner: true }, clock(p)()); p.joined = true }
  const finished = new Set<string>(), weighed = new Set<string>()
  await phones[0].d.profile.put({ id: 1, name: 'Sam', bodyWeight: 180, maxes: { squat: 300, bench: 225, press: 135 }, startDate: START })
  await join(phones[0]); await sync(phones[0].d, api, clock(phones[0]))

  for (let step = 0; step < 70; step++) {
    s.state.now += Math.round(r() * 3_600_000)
    const p = pick(phones), x = r(), profile = await p.d.profile.get(1)
    if (!p.joined) { if (x < 0.4) { await join(p); await sync(p.d, api, clock(p)) } continue }
    if (!profile) continue
    if (x < 0.45) { // finish a set
      const week = 1 + Math.floor(r() * 4), slot = pick(['U1', 'U3']), k = Math.floor(r() * 4)
      const blank = did(slot, week, 165, [null, null, null, null]), start = profile.startDate
      const now = (await p.d.sessions.get(blank.id)) ?? { ...blank, programStart: start, week: weekOf(blank.id, start) }
      let e = now.entries.find(v => v.id === blank.entries[0].id)
      if (!e) now.entries.push((e = blank.entries[0]))
      e.sets[k] = { weight: 165, reps: 1 + Math.floor(r() * 10), done: true }
      finished.add(`${blank.id} ${e.id} ${k}`)
      await p.d.sessions.put(now)
    } else if (x < 0.55) { const date = addDays(START, Math.floor(r() * 20)); weighed.add(date); await p.d.weighins.put({ date, weight: 170 + Math.floor(r() * 20) }) }
    else if (x < 0.6) await p.d.profile.put({ ...profile, name: `Sam ${step}` })
    else if (x < 0.66) { // move the start date, as saveProfile does
      const startDate = addDays(START, 7 * (Math.floor(r() * 7) - 3))
      if (startDate !== profile.startDate) {
        await p.d.profile.put({ ...profile, startDate, moved: [...new Set([...(profile.moved ?? []), profile.startDate])] })
        await p.d.sessions.toCollection().modify(v => { if (v.programStart === profile.startDate) moveStart(v, startDate) })
      }
    } else if (x < 0.7) { await p.d.cloud.update(1, { token: null }); p.joined = false } // signed out by the service
    else if (x < 0.78) await scan(p.d, clock(p)())
    else { cut = r() < 0.3 ? Math.floor(r() * 3) : null; await sync(p.d, api, clock(p)).catch(e => { if (!(e instanceof ApiError) || e.code !== 'offline') throw e }); cut = null }
  }
  for (const p of phones) if (!p.joined) await join(p)
  for (let i = 0; i < 3; i++) for (const p of phones) { s.state.now += 1000; await sync(p.d, api, clock(p)) }

  const all = await Promise.all(phones.map(async p => JSON.stringify([await p.d.profile.toArray(), await p.d.sessions.toArray(), await p.d.weighins.toArray()])))
  expect(all[1]).toBe(all[0]); expect(all[2]).toBe(all[0])
  const d = phones[0].d, start = (await d.profile.get(1))!.startDate, sessions = await d.sessions.toArray()
  const there = new Set(sessions.flatMap(v => v.entries.flatMap(e => e.sets.flatMap((q, k) => (q.done ? [`${v.id} ${e.id} ${k}`] : [])))))
  expect([...finished].filter(k => !there.has(k))).toEqual([])
  expect((await d.weighins.toArray()).map(w => w.date)).toEqual([...weighed].sort())
  expect(sessions.filter(v => v.programStart !== start || v.week !== weekOf(v.id, start)).map(v => [v.id, v.programStart, start])).toEqual([])
})
