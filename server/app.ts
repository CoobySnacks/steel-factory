/**
 * Online saving: sign in with a code by email, then keep one person's log in step across phones.
 * No passwords, no tracking. Everything here is plain logic, so it can be tested without Cloudflare.
 */

export interface Statement {
  bind(...v: unknown[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface Database { prepare(sql: string): Statement; batch(s: Statement[]): Promise<{ results: unknown[] }[]> }

export interface Env {
  DB: Database
  /** Secret that codes are hashed with. */
  PEPPER: string
  /** The person who hands out invites. */
  OWNER_EMAIL: string
  /** Comma-separated addresses of the app. */
  ORIGINS: string
}
export type Mailer = (to: string, code: string) => Promise<void>

const MIN = 60_000, DAY = 86_400_000
export const LIMITS = { codeLife: 15 * MIN, tries: 5, triesInAll: 15, between: MIN, perPair: 10, perEmail: 20, perAddress: 30, perDay: 150, newPerDay: 30, guessesPerAddress: 60, tokenLife: 400 * DAY, rows: 200, pull: 25, body: 1_500_000, value: 400_000, devices: 10 }

class Refuse extends Error { constructor(public status: number, public code: string) { super(code) } }

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
async function hmac(secret: string, s: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(s)))
}
/** Compares without giving away how much matched. */
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0 }

function random(n: number, letters: string): string {
  const out: string[] = [], top = 256 - (256 % letters.length)
  while (out.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < top && out.length < n) out.push(letters[x % letters.length])
  return out.join('')
}
const newCode = () => random(6, '0123456789')
const newToken = () => random(43, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789')
/** No letters or digits that look alike. */
const newInvite = () => random(10, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789')

/** One home or phone has billions of IPv6 addresses, so those count by their network (the first four groups). */
export function network(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.toLowerCase().split('::')
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : []
  const all = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b]
  return all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':')
}

const cleanEmail = (v: unknown) => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (e.length > 200 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e)) throw new Refuse(400, 'email')
  return e
}
const cleanInvite = (v: unknown) => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '')

/** k = table and id, j = the record as JSON text (null = deleted), t = when the phone changed it, b = the version it changed. */
interface Row { k: string; j: string | null; t: number; b?: number }
interface User { id: number; email: string; rev: number; hash: string }

export async function handle(req: Request, env: Env, mail: Mailer, now = Date.now()): Promise<Response> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ORIGINS.split(',').map(s => s.trim()).includes(origin)
  const headers: Record<string, string> = {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin',
    ...(allowed ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400' } : {}),
  }
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  try {
    if (req.method !== 'POST') throw new Refuse(404, 'missing')
    if (!allowed) throw new Refuse(403, 'origin')
    if (Number(req.headers.get('Content-Length') ?? 0) > LIMITS.body) throw new Refuse(413, 'size')
    const text = await req.text()
    if (text.length > LIMITS.body) throw new Refuse(413, 'size')
    let body: Record<string, unknown>
    try { body = JSON.parse(text || '{}') } catch { throw new Refuse(400, 'json') }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refuse(400, 'json')
    const path = new URL(req.url).pathname
    const address = network(req.headers.get('CF-Connecting-IP') ?? 'unknown')
    switch (path) {
      case '/code': return reply(await sendCode(body, env, mail, now, address))
      case '/verify': return reply(await verify(body, env, now, address))
    }
    const user = await signedIn(req, env, now)
    switch (path) {
      case '/sync': return reply(await sync(body, user, env, now))
      case '/signout': await env.DB.prepare('DELETE FROM tokens WHERE hash = ?1').bind(user.hash).run(); return reply({ ok: true })
      case '/delete-account': await removeUser(user.id, env); return reply({ ok: true })
      case '/owner': return reply(await owner(body, user, env))
    }
    throw new Refuse(404, 'missing')
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.code }, e.status)
    console.error('failed', e instanceof Error ? e.message : 'unknown')
    return reply({ error: 'server' }, 500)
  }
}

/** Counts something once and says no when there was too much of it today. */
async function count(key: string, limit: number, env: Env, now: number) {
  const day = Math.floor(now / DAY)
  const r = await env.DB.prepare('INSERT INTO hits (key, n, day) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET n = CASE WHEN hits.day = ?2 THEN hits.n + 1 ELSE 1 END, day = ?2 RETURNING n').bind(key, day).first<{ n: number }>()
  if ((r?.n ?? 1) > limit) throw new Refuse(429, 'limit')
}

/** Takes a count back when what it counted did not happen. */
const uncount = (keys: string[], env: Env) => env.DB.batch(keys.map(k => env.DB.prepare('UPDATE hits SET n = n - 1 WHERE key = ?1 AND n > 0').bind(k)))
const print = async (env: Env, s: string) => (await hmac(env.PEPPER, s)).slice(0, 24)

/** The current invite. Made the first time it is needed. */
async function inviteCode(env: Env): Promise<string> {
  await env.DB.prepare("INSERT INTO config (key, value) VALUES ('invite', ?1) ON CONFLICT(key) DO NOTHING").bind(newInvite()).run()
  return (await env.DB.prepare("SELECT value FROM config WHERE key = 'invite'").first<{ value: string }>())!.value
}

/** known = has an account. new = has the invite. */
async function mayJoin(email: string, invite: unknown, env: Env): Promise<'known' | 'new' | null> {
  if (isOwner(email, env) || (await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first())) return 'known'
  const given = cleanInvite(invite)
  return given && same(given, await inviteCode(env)) ? 'new' : null
}

async function sendCode(body: Record<string, unknown>, env: Env, mail: Mailer, now: number, address: string) {
  const email = cleanEmail(body.email)
  // The address is stored only as a fingerprint.
  await count(`ip:${await print(env, address)}`, LIMITS.perAddress, env, now)
  const who = await mayJoin(email, body.invite, env)
  if (!who) throw new Refuse(403, 'invite')
  const last = await env.DB.prepare('SELECT sent FROM codes WHERE email = ?1').bind(email).first<{ sent: number }>()
  if (last && now - last.sent < LIMITS.between) throw new Refuse(429, 'wait')
  // Per email and network first, so a stranger can't use up someone else's tries. New emails have a
  // small pool of their own, so people with an account can always get in.
  const counted: [string, number][] = [[`pair:${await print(env, `${address} ${email}`)}`, LIMITS.perPair], [`mail:${await print(env, email)}`, LIMITS.perEmail], who === 'new' ? ['mail-new', LIMITS.newPerDay] : ['mail', LIMITS.perDay]]
  for (const [key, limit] of counted) await count(key, limit, env, now)
  const code = newCode()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM codes WHERE expires < ?1').bind(now - DAY),
    env.DB.prepare('DELETE FROM hits WHERE day < ?1').bind(Math.floor(now / DAY) - 1),
    env.DB.prepare('INSERT INTO codes (email, hash, expires, tries, sent) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT(email) DO UPDATE SET hash = ?2, expires = ?3, tries = 0, sent = ?4')
      .bind(email, await hmac(env.PEPPER, `${email}:${code}`), now + LIMITS.codeLife, now),
  ])
  try { await mail(email, code) } catch (e) {
    console.error('mail', e instanceof Error ? e.message : 'failed')
    await env.DB.prepare('DELETE FROM codes WHERE email = ?1').bind(email).run() // so they can try again at once
    await uncount(counted.map(c => c[0]), env)
    throw new Refuse(502, 'mail')
  }
  return { ok: true }
}

async function verify(body: Record<string, unknown>, env: Env, now: number, address: string) {
  const email = cleanEmail(body.email)
  await count(`try:${await print(env, address)}`, LIMITS.guessesPerAddress, env, now)
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''
  // Tries are counted before the code is looked at, so many guesses at once can't slip through. Five per
  // network for each code, so a stranger's guesses don't use up the real person's.
  const sent = await env.DB.prepare('SELECT sent FROM codes WHERE email = ?1').bind(email).first<{ sent: number }>()
  if (!sent) throw new Refuse(400, 'expired')
  try { await count(`guess:${await print(env, `${address} ${email} ${sent.sent}`)}`, LIMITS.tries, env, now) } catch { throw new Refuse(400, 'expired') }
  const row = await env.DB.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ?1 AND expires > ?2 AND tries < ?3 RETURNING hash').bind(email, now, LIMITS.triesInAll).first<{ hash: string }>()
  if (!row) throw new Refuse(400, 'expired')
  if (!same(row.hash, await hmac(env.PEPPER, `${email}:${code}`))) throw new Refuse(400, 'code')
  if (!(await mayJoin(email, body.invite, env))) throw new Refuse(403, 'invite')
  // A code works once, even if it arrives twice at the same moment.
  const used = await env.DB.prepare('DELETE FROM codes WHERE email = ?1 AND hash = ?2 RETURNING email').bind(email, row.hash).first()
  if (!used) throw new Refuse(400, 'expired')
  await env.DB.prepare('INSERT INTO users (email, created, seen) VALUES (?1, ?2, ?2) ON CONFLICT(email) DO UPDATE SET seen = ?2').bind(email, now).run()
  const user = (await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first<{ id: number }>())!
  const token = newToken()
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tokens (hash, user_id, seen) VALUES (?1, ?2, ?3)').bind(await sha(token), user.id, now),
    env.DB.prepare('DELETE FROM tokens WHERE user_id = ?1 AND hash NOT IN (SELECT hash FROM tokens WHERE user_id = ?1 ORDER BY seen DESC LIMIT ?2)').bind(user.id, LIMITS.devices),
  ])
  const has = await env.DB.prepare("SELECT 1 AS yes FROM entries WHERE user_id = ?1 AND key = 'profile:1' AND json IS NOT NULL").bind(user.id).first()
  return { token, email, owner: isOwner(email, env), hasLog: !!has }
}

const isOwner = (email: string, env: Env) => same(email, env.OWNER_EMAIL.trim().toLowerCase())

async function signedIn(req: Request, env: Env, now: number): Promise<User> {
  const token = /^Bearer ([A-Za-z0-9]{20,100})$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) throw new Refuse(401, 'signin')
  const hash = await sha(token)
  const u = await env.DB.prepare('SELECT u.id, u.email, u.rev, t.seen FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ?1 AND t.seen > ?2').bind(hash, now - LIMITS.tokenLife).first<{ id: number; email: string; rev: number; seen: number }>()
  if (!u) throw new Refuse(401, 'signin')
  if (now - u.seen > DAY) await env.DB.batch([
    env.DB.prepare('UPDATE tokens SET seen = ?2 WHERE hash = ?1').bind(hash, now),
    env.DB.prepare('UPDATE users SET seen = ?2 WHERE id = ?1').bind(u.id, now),
  ])
  return { id: u.id, email: u.email, rev: u.rev, hash }
}

/**
 * Takes this phone's changes and gives back everything other phones changed since the last time.
 * A change only counts when it was made from the version that is here now. Otherwise the phone gets the
 * version it had not seen, puts the two together and sends the result.
 * The cursor is "rev" when a phone has everything up to that save, or "rev|key" in the middle of a long list.
 */
async function sync(body: Record<string, unknown>, user: User, env: Env, now: number) {
  const rows = body.rows === undefined ? [] : body.rows
  if (!Array.isArray(rows) || rows.length > LIMITS.rows) throw new Refuse(400, 'rows')
  const clean = rows.map((r: Row) => {
    if (!r || typeof r.k !== 'string' || !/^[a-zA-Z]{1,30}:.{1,120}$/.test(r.k) || !Number.isFinite(r.t) || (r.b !== undefined && !Number.isFinite(r.b)) || (r.j !== null && typeof r.j !== 'string')) throw new Refuse(400, 'rows')
    if (r.j !== null) {
      if (r.j.length > LIMITS.value) throw new Refuse(413, 'size')
      try { JSON.parse(r.j) } catch { throw new Refuse(400, 'rows') }
    }
    // A phone with a wrong clock can't lock a row in the future.
    return { k: r.k, j: r.j, t: Math.min(Math.floor(r.t), now + 5 * MIN), b: Math.floor(r.b ?? 0) }
  })
  const [, revText = '0', after] = /^(\d{1,15})(?:\|(.{1,160}))?$/.exec(typeof body.since === 'string' ? body.since : '0') ?? []
  const since = Number(revText)

  const db = env.DB, pushing = clean.length > 0
  const read = after == null
    ? db.prepare('SELECT key, json, changed, rev FROM entries WHERE user_id = ?1 AND rev > ?2 AND rev < ?3 ORDER BY rev, key LIMIT ?4')
    : db.prepare('SELECT key, json, changed, rev FROM entries WHERE user_id = ?1 AND (rev > ?2 OR (rev = ?2 AND key > ?5)) AND rev < ?3 ORDER BY rev, key LIMIT ?4')
  const bound = (top: number) => (after == null ? read.bind(user.id, since, top, LIMITS.pull + 1) : read.bind(user.id, since, top, LIMITS.pull + 1, after))
  // One transaction: no other phone can slip a change in between.
  const out = await db.batch([
    ...(pushing ? [
      db.prepare('UPDATE users SET rev = rev + 1 WHERE id = ?1').bind(user.id),
      db.prepare(`INSERT INTO entries (user_id, key, json, changed, rev)
        SELECT ?1, n.value ->> '$.k', n.value ->> '$.j', max(n.value ->> '$.t', coalesce(e.changed, 0) + 1), (SELECT rev FROM users WHERE id = ?1)
        FROM json_each(?2) n LEFT JOIN entries e ON e.user_id = ?1 AND e.key = n.value ->> '$.k'
        WHERE e.key IS NULL OR e.changed = n.value ->> '$.b'
        ON CONFLICT(user_id, key) DO UPDATE SET json = excluded.json, changed = excluded.changed, rev = excluded.rev`).bind(user.id, JSON.stringify(clean)),
    ] : []),
    bound(Number.MAX_SAFE_INTEGER),
    db.prepare('SELECT rev FROM users WHERE id = ?1').bind(user.id),
  ])
  const found = out[out.length - 2].results as { key: string; json: string | null; changed: number; rev: number }[]
  const rev = (out[out.length - 1].results as { rev: number }[])[0]?.rev ?? 0
  const more = found.length > LIMITS.pull, page = found.slice(0, LIMITS.pull)
  const end = page[page.length - 1]
  return {
    rows: page.map(r => ({ k: r.key, j: r.json, t: r.changed })),
    since: more ? `${end.rev}|${end.key}` : String(rev), more, owner: isOwner(user.email, env),
  }
}

const removeUser = (id: number, env: Env) => env.DB.batch([
  env.DB.prepare('DELETE FROM entries WHERE user_id = ?1').bind(id),
  env.DB.prepare('DELETE FROM tokens WHERE user_id = ?1').bind(id),
  env.DB.prepare('DELETE FROM codes WHERE email = (SELECT email FROM users WHERE id = ?1)').bind(id),
  env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(id),
])

/** The owner sees who has an account and when they were last here. Never what they logged. */
async function owner(body: Record<string, unknown>, user: User, env: Env) {
  if (!isOwner(user.email, env)) throw new Refuse(403, 'owner')
  // Someone who was removed can't come back with the link they still have.
  if (body.action === 'remove' && Number.isInteger(body.id) && body.id !== user.id) await removeUser(body.id as number, env)
  else if (body.action === 'remove') throw new Refuse(400, 'id')
  if (body.action === 'new-invite' || body.action === 'remove') await env.DB.prepare("INSERT INTO config (key, value) VALUES ('invite', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(newInvite()).run()
  const people = await env.DB.prepare('SELECT id, email, created, seen FROM users ORDER BY created').all<{ id: number; email: string; created: number; seen: number }>()
  return { invite: await inviteCode(env), people: people.results }
}
