import { describe, expect, it } from 'vitest'
import { LIMITS, network } from './app'
import { testService } from './testdb'

describe('Signing in', () => {
  it('needs the invite for a new email, and not for a known one', async () => {
    const s = testService()
    expect(await s.call('/code', { email: 'sam@example.com' })).toMatchObject({ status: 403, body: { error: 'invite' } })
    expect(await s.call('/code', { email: 'sam@example.com', invite: 'WRONG' })).toMatchObject({ status: 403 })
    expect(s.mailbox).toHaveLength(0)
    const invite = await s.invite()
    const token = await s.signIn('Sam@Example.com ', invite.toLowerCase())
    expect(token).toMatch(/^[A-Za-z0-9]{43}$/)
    await s.signIn('sam@example.com')
  })
  it('closes the door when the invite is replaced, without touching anyone inside', async () => {
    const s = testService(), old = await s.invite()
    await s.signIn('sam@example.com', old)
    const t = await s.signIn('owner@example.com')
    const fresh = (await s.call('/owner', { action: 'new-invite' }, { token: t })).body.invite
    expect(fresh).not.toBe(old)
    expect((await s.call('/code', { email: 'kim@example.com', invite: old })).status).toBe(403)
    await s.signIn('sam@example.com')
    await s.signIn('kim@example.com', fresh)
  })
  it('accepts a code once, for 15 minutes, with five tries', async () => {
    const s = testService()
    const code = async () => { s.state.now += 61_000; await s.call('/code', { email: 'owner@example.com' }); return s.mailbox[s.mailbox.length - 1].code }
    const check = (c: string) => s.call('/verify', { email: 'owner@example.com', code: c })
    let c = await code()
    expect((await check(c)).status).toBe(200)
    expect((await check(c)).body.error).toBe('expired')
    c = await code()
    s.state.now += LIMITS.codeLife + 1
    expect((await check(c)).body.error).toBe('expired')
    c = await code()
    const wrong = c === '000000' ? '000001' : '000000'
    for (let i = 0; i < 5; i++) expect((await check(wrong)).body.error).toBe('code')
    expect((await check(c)).body.error).toBe('expired')
  })
  it('does not send floods of mail', async () => {
    const s = testService()
    expect((await s.call('/code', { email: 'owner@example.com' })).status).toBe(200)
    expect((await s.call('/code', { email: 'owner@example.com' })).body.error).toBe('wait')
    for (let i = 0; i < LIMITS.perPair - 1; i++) { s.state.now += 61_000; expect((await s.call('/code', { email: 'owner@example.com' })).status).toBe(200) }
    s.state.now += 61_000
    expect((await s.call('/code', { email: 'owner@example.com' })).body.error).toBe('limit') // this network, not everyone
    for (let i = 0; i < LIMITS.perEmail - LIMITS.perPair; i++) { s.state.now += 61_000; expect((await s.call('/code', { email: 'owner@example.com' }, { ip: `2.2.2.${i}` })).status).toBe(200) }
    s.state.now += 61_000
    expect((await s.call('/code', { email: 'owner@example.com' }, { ip: '9.9.9.9' })).body.error).toBe('limit')
    s.state.now += 86_400_000
    expect((await s.call('/code', { email: 'owner@example.com' }, { ip: '9.9.9.9' })).status).toBe(200)
  })
  it('does not let a stranger lock someone out', async () => {
    const s = testService()
    await s.call('/code', { email: 'owner@example.com' })
    const { code } = s.mailbox[s.mailbox.length - 1], wrong = code === '000000' ? '000001' : '000000'
    for (let i = 0; i < 9; i++) await s.call('/verify', { email: 'owner@example.com', code: wrong }, { ip: '6.6.6.6' })
    expect((await s.call('/verify', { email: 'owner@example.com', code }, { ip: '6.6.6.6' })).body.error).toBe('expired')
    expect((await s.call('/verify', { email: 'owner@example.com', code })).status).toBe(200)
  })
  it('stops a code after 15 wrong guesses from anywhere', async () => {
    const s = testService()
    await s.call('/code', { email: 'owner@example.com' })
    const { code } = s.mailbox[s.mailbox.length - 1], wrong = code === '000000' ? '000001' : '000000'
    for (let i = 0; i < LIMITS.triesInAll; i++) await s.call('/verify', { email: 'owner@example.com', code: wrong }, { ip: `6.6.6.${i}` })
    expect((await s.call('/verify', { email: 'owner@example.com', code })).body.error).toBe('expired')
  })
  it('keeps room for people with an account when a leaked invite is abused', async () => {
    const s = testService(), invite = await s.invite()
    const ask = (i: number) => s.call('/code', { email: `x${i}@example.com`, invite }, { ip: `5.5.5.${i}` })
    for (let i = 0; i < LIMITS.newPerDay; i++) expect((await ask(i)).status).toBe(200)
    expect((await ask(99)).body.error).toBe('limit')
    expect((await s.call('/code', { email: 'owner@example.com' })).status).toBe(200)
  })
  it('counts IPv6 by network', async () => {
    expect([network('1.2.3.4'), network('2001:0db8:0:1::5'), network('2001:db8:0:1:ffff:1:2:3'), network('::1')]).toEqual(['1.2.3.4', '2001:db8:0:1', '2001:db8:0:1', '0:0:0:0'])
    const s = testService()
    for (let i = 0; i < LIMITS.perAddress; i++) await s.call('/code', { email: 'x@example.com', invite: 'A' }, { ip: `2001:db8:1:2::${i}` })
    expect((await s.call('/code', { email: 'x@example.com', invite: 'A' }, { ip: '2001:db8:1:2:9::' })).status).toBe(429)
  })
  it('stops one address from guessing invites', async () => {
    const s = testService()
    for (let i = 0; i < LIMITS.perAddress; i++) expect((await s.call('/code', { email: `x${i}@example.com`, invite: 'A' })).status).toBe(403)
    expect((await s.call('/code', { email: 'y@example.com', invite: 'A' })).status).toBe(429)
  })
  it('lets someone try again at once when the mail did not go out', async () => {
    const s = testService()
    s.state.mailFails = true
    for (let i = 0; i < LIMITS.perPair + 2; i++) expect((await s.call('/code', { email: 'owner@example.com' })).body.error).toBe('mail')
    s.state.mailFails = false
    expect((await s.call('/code', { email: 'owner@example.com' })).status).toBe(200)
  })
  it.each(['', 'nope', 'a@b', 'a b@c.com', 'a@b.com\r\nBcc: x@y.com', '<a@b.com>', 5])('refuses %j as an email', async e => {
    expect((await testService().call('/code', { email: e })).body.error).toBe('email')
  })
  it('keeps no codes, keys or addresses in readable form', async () => {
    const s = testService()
    const token = await s.signIn('owner@example.com')
    s.state.now += 61_000
    await s.call('/code', { email: 'owner@example.com' })
    const dump = JSON.stringify(await Promise.all(['codes', 'tokens', 'hits', 'users'].map(t => s.env.DB.prepare(`SELECT * FROM ${t}`).all())))
    for (const secret of [token, '1.1.1.1', `"${s.mailbox[s.mailbox.length - 1].code}"`]) expect(dump).not.toContain(secret)
  })
})

describe('Who may do what', () => {
  it('only answers the app itself', async () => {
    const s = testService()
    const r = await s.call('/code', { email: 'owner@example.com' }, { origin: 'https://evil.test' })
    expect(r.status).toBe(403)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
  it('needs a key for everything but signing in', async () => {
    const s = testService()
    for (const p of ['/sync', '/signout', '/delete-account', '/owner', '/anything']) {
      expect((await s.call(p)).status).toBe(401)
      expect((await s.call(p, {}, { token: 'A'.repeat(43) })).status).toBe(401)
    }
    expect((await s.call('/sync', 'not json')).status).toBe(400)
  })
  it('keeps the people list to the owner, and lets the owner remove someone', async () => {
    const s = testService(), invite = await s.invite()
    const sam = await s.signIn('sam@example.com', invite), boss = await s.signIn('owner@example.com')
    expect((await s.call('/owner', {}, { token: sam })).status).toBe(403)
    await s.call('/sync', { since: '0', rows: [{ k: 'weighins:2027-01-01', j: '{"weight":1}', t: 1 }] }, { token: sam })
    const list = (await s.call('/owner', {}, { token: boss })).body.people
    expect(list.map((p: any) => p.email)).toEqual(['owner@example.com', 'sam@example.com'])
    expect(JSON.stringify(list)).not.toContain('weight')
    expect((await s.call('/owner', { action: 'remove', id: list[0].id }, { token: boss })).status).toBe(400)
    const after = (await s.call('/owner', { action: 'remove', id: list[1].id }, { token: boss })).body
    expect(after.invite).not.toBe(invite)
    expect((await s.call('/code', { email: 'sam@example.com', invite })).status).toBe(403) // can't come back with the old link
    expect((await s.call('/sync', {}, { token: sam })).status).toBe(401)
    expect((await s.env.DB.prepare('SELECT count(*) AS n FROM entries').first<{ n: number }>())!.n).toBe(0)
  })
  it('signs out one phone, deletes a whole account, and forgets phones after 400 days', async () => {
    const s = testService()
    const a = await s.signIn('owner@example.com'), b = await s.signIn('owner@example.com')
    await s.call('/signout', {}, { token: a })
    expect((await s.call('/sync', {}, { token: a })).status).toBe(401)
    expect((await s.call('/sync', {}, { token: b })).status).toBe(200)
    s.state.now += 399 * 86_400_000
    expect((await s.call('/sync', {}, { token: b })).status).toBe(200) // being used keeps it alive
    s.state.now += 399 * 86_400_000
    expect((await s.call('/sync', {}, { token: b })).status).toBe(200)
    s.state.now += 401 * 86_400_000
    expect((await s.call('/sync', {}, { token: b })).status).toBe(401)
    const c = await s.signIn('owner@example.com')
    await s.call('/delete-account', {}, { token: c })
    expect((await s.call('/sync', {}, { token: c })).status).toBe(401)
  })
})

describe('Saving', () => {
  const setup = async () => {
    const s = testService(), invite = await s.invite()
    const token = await s.signIn('sam@example.com', invite)
    const text = (v: unknown) => (v === null ? null : JSON.stringify(v))
    const sync = async (since: string, rows: { k: string; v: unknown; t: number; b?: number }[] = [], t = token) => {
      const { body } = await s.call('/sync', { since, rows: rows.map(r => ({ k: r.k, j: text(r.v), t: r.t, b: r.b })) }, { token: t })
      return { ...body, rows: body.rows.map((r: any) => ({ k: r.k, v: r.j === null ? null : JSON.parse(r.j), t: r.t })) }
    }
    return { s, invite, token, sync }
  }
  it('gives one phone what the other saved, once', async () => {
    const { s, sync } = await setup()
    const two = await s.signIn('sam@example.com')
    const a = await sync('0', [{ k: 'sessions:1', v: { x: 'é“”' }, t: 10 }])
    const b = await sync('0', [], two)
    expect(b.rows).toEqual([{ k: 'sessions:1', v: { x: 'é“”' }, t: 10 }])
    expect((await sync(b.since, [], two)).rows).toEqual([])
    expect(b.since).toBe(a.since)
  })
  it('only takes a change made from the version that is there, and shows the phone what it missed', async () => {
    const { sync } = await setup()
    const first = await sync('0', [{ k: 'a:1', v: 1, t: 100 }])
    const late = await sync('0', [{ k: 'a:1', v: 2, t: 50 }])
    expect(late.rows).toEqual([{ k: 'a:1', v: 1, t: 100 }])
    expect((await sync('0', [{ k: 'a:1', v: 3, t: 900, b: 99 }])).rows).toEqual([{ k: 'a:1', v: 1, t: 100 }])
    await sync(first.since, [{ k: 'a:1', v: null, t: 200, b: 100 }])
    expect((await sync('0')).rows).toEqual([{ k: 'a:1', v: null, t: 200 }])
  })
  it('hands a long log over in parts, without gaps or repeats', async () => {
    const { sync } = await setup()
    for (let p = 0; p < 3; p++) await sync('0', Array.from({ length: 150 }, (_, i) => ({ k: `w:${p}-${i}`, v: i, t: 1 })))
    const seen: string[] = []
    let since = '0', more = true, n = 0
    while (more && n++ < 20) { const r = await sync(since); seen.push(...r.rows.map((x: any) => x.k)); since = r.since; more = r.more }
    expect(new Set(seen).size).toBe(450)
    expect(seen).toHaveLength(450)
  })
  it('never mixes up two people', async () => {
    const { s, invite, sync } = await setup()
    const kim = await s.signIn('kim@example.com', invite)
    await sync('0', [{ k: 'profile:1', v: 'sam', t: 1 }])
    expect((await sync('0', [{ k: 'profile:1', v: 'kim', t: 1 }], kim)).rows.map((r: any) => r.v)).toEqual(['kim'])
    expect((await sync('0')).rows.map((r: any) => r.v)).toEqual(['sam'])
  })
  it('does not let a wrong clock lock a row', async () => {
    const { s, sync } = await setup()
    await sync('0', [{ k: 'a:1', v: 'future', t: s.state.now * 2 }])
    s.state.now += 10 * 60_000
    const { t } = (await sync('0')).rows[0]
    expect(t).toBeLessThan(s.state.now)
    await sync('0', [{ k: 'a:1', v: 'now', t: s.state.now, b: t }])
    expect((await sync('0')).rows[0].v).toBe('now')
  })
  it('refuses rubbish', async () => {
    const { s, token } = await setup()
    const bad = async (rows: unknown) => (await s.call('/sync', { since: '0', rows }, { token })).status
    expect(await bad('x')).toBe(400)
    expect(await bad([{ k: 'nokey', j: '1', t: 1 }])).toBe(400)
    expect(await bad([{ k: 'a:1', t: 1 }])).toBe(400)
    expect(await bad([{ k: 'a:1', j: '{broken', t: 1 }])).toBe(400)
    expect(await bad([{ k: 'a:1', j: '1', t: 'x' }])).toBe(400)
    expect(await bad(Array.from({ length: 201 }, (_, i) => ({ k: `a:${i}`, j: '1', t: 1 })))).toBe(400)
    expect(await bad([{ k: 'a:1', j: `"${'x'.repeat(LIMITS.value)}"`, t: 1 }])).toBe(413)
  })
})
