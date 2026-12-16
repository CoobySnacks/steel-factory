import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { handle, type Database, type Env, type Statement } from './app'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')

/** Cloudflare's database, played by the SQLite that ships with Node. For tests only. */
export function testDatabase(): Database {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  const make = (sql: string, args: unknown[] = []): Statement & { go: () => unknown[] } => {
    const go = () => db.prepare(sql).all(...(args as never[])) as unknown[]
    return {
      go, bind: (...v) => make(sql, v),
      first: async <T>() => (go()[0] as T) ?? null,
      all: async <T>() => ({ results: go() as T[] }),
      run: async () => go(),
    }
  }
  return {
    prepare: sql => make(sql),
    batch: async list => {
      db.exec('BEGIN')
      try { const r = (list as ReturnType<typeof make>[]).map(s => ({ results: s.go() })); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
    },
  }
}

/** A whole service in memory, with a mailbox that can be read. */
export function testService() {
  const env: Env = { DB: testDatabase(), PEPPER: 'test-pepper', OWNER_EMAIL: 'Owner@example.com', ORIGINS: 'https://app.test' }
  const mailbox: { to: string; code: string }[] = []
  const state = { now: 1_800_000_000_000, mailFails: false, online: true, calls: 0 }
  const call = async (path: string, body: unknown = {}, o: { token?: string; origin?: string; ip?: string } = {}) => {
    state.calls++
    const res = await handle(new Request(`https://api.test${path}`, {
      method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { Origin: o.origin ?? 'https://app.test', 'CF-Connecting-IP': o.ip ?? '1.1.1.1', ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) },
    }), env, async (to, code) => { if (state.mailFails) throw new Error('no mail'); mailbox.push({ to, code }) }, state.now)
    return { status: res.status, body: await res.json() as any, headers: res.headers }
  }
  const invite = async () => {
    const t = await signIn('owner@example.com')
    return (await call('/owner', {}, { token: t })).body.invite as string
  }
  const signIn = async (email: string, code?: string) => {
    state.now += 61_000
    const sent = await call('/code', { email, invite: code })
    if (sent.status !== 200) throw new Error(sent.body.error)
    const r = await call('/verify', { email, code: mailbox[mailbox.length - 1].code, invite: code })
    if (r.status !== 200) throw new Error(r.body.error)
    return r.body.token as string
  }
  return { env, mailbox, state, call, signIn, invite }
}
