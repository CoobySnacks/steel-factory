import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, CircleCheck, CloudOff, Copy, RefreshCw } from 'lucide-react'
import { db } from '../db/db'
import { askCode, checkCode, explain, finishSignIn, invite, leave, online, otherEmail, ownerCall, removeAccount, saveNow, useCloud, useSaving, waiting } from '../db/cloud'
import { ApiError, belongsToOther, unsaved } from '../db/sync'
import { Confirm, Labeled, shareText, useToast } from '../ui/kit'
import { Mark } from '../ui/art'
import { go } from '../ui/router'

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

const Wrong = ({ children }: { children: ReactNode }) => <p role="alert" className="mt-2 text-bad">{children}</p>

/** Email, then a six-digit code. The same form for joining and for coming back. */
export function SignIn({ known, hasLog }: { known?: string; hasLog: boolean }) {
  const pending = waiting.get()
  const [email, setEmail] = useState(pending ?? known ?? '')
  const [sent, setSent] = useState(!!pending)
  const [code, setCode] = useState('')
  const [card, setCard] = useState(invite.get())
  const [askCard, setAskCard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [held, setHeld] = useState<Awaited<ReturnType<typeof checkCode>> | null>(null)
  const [combine, setCombine] = useState<Awaited<ReturnType<typeof checkCode>> | null>(null)
  // An invite link tapped while this page is open.
  useEffect(() => {
    const f = () => { if (invite.get() && invite.get() !== card) { setCard(invite.get()); setAskCard(false); setError(null) } }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [card])
  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null)
    try { await fn() } catch (e) {
      if (e instanceof ApiError && e.code === 'invite') { setAskCard(true); setSent(false) }
      setError(explain(e))
    } finally { setBusy(false) }
  }
  const send = () => attempt(async () => {
    if (await belongsToOther(db, email)) throw new ApiError('other')
    if (askCard && card.trim()) invite.set(card)
    await askCode(email.trim())
    waiting.set(email.trim()); setCode(''); setHeld(null); setSent(true)
  })
  const check = (c: string) => attempt(async () => {
    if (held) return setCombine(held) // the code is used up, but it already said who this is
    const who = await checkCode(email.trim(), c)
    if (hasLog && who.hasLog && !known) { setHeld(who); setCombine(who) }
    else await finishSignIn(who)
  })
  return sent ? (
    <form onSubmit={e => { e.preventDefault(); if (code.length === 6 && !busy) void check(code) }}>
      <Labeled label="Six-digit code" hint={<>Sent to {email}. It can take a minute. Look in spam too.</>}>
        <input className="field text-center text-2xl tracking-[0.4em]" aria-label="Six-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} autoFocus onChange={e => {
          const c = e.target.value.replace(/\D/g, '').slice(0, 6)
          setCode(c)
          if (c.length === 6 && c !== code && !busy) void check(c)
        }} />
      </Labeled>
      <button className="btn btn-hot w-full" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
      {error && <Wrong>{error}</Wrong>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void send()}>New code</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { waiting.set(null); setSent(false); setError(null); setHeld(null) }}>Change email</button>
      </div>
      {combine && <Confirm title="You already have a log online" yes="Put them together" no="Cancel" onClose={() => setCombine(null)} onYes={() => { const who = combine; setCombine(null); void attempt(() => finishSignIn(who)) }}
        body="The workouts and weigh-ins on this phone are added to it. Your name and settings come from the online log, and your year goes on from where you trained most. If both have a workout on the same day, every finished set from both stays." />}
    </form>
  ) : (
    <form onSubmit={e => { e.preventDefault(); if (!busy) void send() }}>
      <Labeled label="Email" hint="You get a code by email. There is no password."><input className="field" type="email" aria-label="Email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={200} value={email} onChange={e => setEmail(e.target.value)} /></Labeled>
      {askCard && error && <div className="mb-3"><Wrong>{error}</Wrong></div>}
      {askCard && <Labeled label="Invite link" hint="It does not come by email. Ask the person who told you about the app, then tap their invite link or paste it here."><input className="field" aria-label="Invite link" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={500} value={card} onChange={e => setCard(e.target.value)} /></Labeled>}
      <button className="btn btn-hot w-full" disabled={busy || !email.trim() || (askCard && !card.trim())}>{busy ? 'Sending…' : 'Email me a code'}</button>
      {!askCard && error && <Wrong>{error}</Wrong>}
      {!askCard && !known && !hasLog && !card && <p className="mt-4 text-dim">New people need an invite link from a friend who has the app.</p>}
    </form>
  )
}

/** A phone with no log and no sign-in. */
export function Welcome({ known }: { known?: string }) {
  return (
    <main data-busy className="page page-fixed flex min-h-dvh flex-col justify-center">
      <Mark size={132} />
      <h1 className="big mt-5 text-[4.6rem] uppercase">The Steel Factory</h1>
      <p className="big mb-6 mt-3 text-2xl uppercase text-amber">Where iron turns muscle into steel.</p>
      <p className="mb-5 text-lg">{known ? 'Sign in again to open your log.' : 'New here or coming back, start with your email. Your log is saved online, so a lost phone or a cleared browser loses nothing.'}</p>
      <SignIn known={known} hasLog={false} />
      {isIOS() && !standalone() && <p className="card mt-5 text-dim">Want it as an app? After signing in here, tap Share, then Add to Home Screen. Open it from there and sign in with the same email. Your log comes with you.</p>}
    </main>
  )
}

/** A way out for someone who signed in with the wrong one of their emails. */
export function SignedInAs() {
  const cloud = useCloud()
  const [error, setError] = useState<string | null>(null)
  if (!online || !cloud?.token) return null
  return <div className="mt-5 text-dim">Signed in as <span className="break-all text-text">{cloud.email}</span>. <button className="min-h-11 text-blue underline underline-offset-4" onClick={() => { setError(null); otherEmail().catch(e => setError(explain(e))) }}>Use another email</button>{error && <Wrong>{error}</Wrong>}</div>
}

/** Signed in, and the log is on its way. */
export function Fetching() {
  const saving = useSaving()
  const stuck = saving === 'offline' || saving === 'error'
  return (
    <main data-busy className="page grid min-h-dvh place-content-center justify-items-center text-center">
      <Mark size={72} />
      <p className="mt-4 font-medium" role="status">{stuck ? 'Your log could not be opened.' : 'Opening your log…'}</p>
      {stuck && <><p className="mt-1 text-dim">{saving === 'offline' ? 'Check your connection.' : 'It is still safe online.'}</p><button className="btn btn-hot mt-4" onClick={() => void saveNow()}><RefreshCw size={18} /> Try again</button></>}
      <SignedInAs />
    </main>
  )
}

const ago = (t: number) => {
  const m = Math.floor((Date.now() - t) / 60_000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} ${m < 2880 ? 'day' : 'days'} ago`
}

/** One line that says whether everything is safe. */
export function SaveStatus() {
  const cloud = useCloud(), saving = useSaving()
  const waitingRows = useLiveQuery(() => unsaved(db)) ?? 0
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30_000); return () => clearInterval(t) }, [])
  if (!cloud) return null
  if (!cloud.token) return <p className="flex items-center gap-2"><CloudOff size={18} className="shrink-0 text-bad" /> Not saving online. Sign in again.</p>
  if (saving === 'offline' || saving === 'error') return <p className="flex items-center gap-2"><CloudOff size={18} className="shrink-0 text-amber" /> {waitingRows ? 'Saved on this phone. ' : ''}{saving === 'offline' ? 'It goes online when you have a connection.' : 'Online saving is having trouble. The app keeps trying.'}</p>
  return <p className="flex items-center gap-2"><CircleCheck size={18} className="shrink-0 text-blue" /> {saving === 'saving' || waitingRows ? 'Saving…' : `Saved online${cloud.saved ? ` ${ago(cloud.saved)}` : ''}`}</p>
}

function Owner({ me }: { me: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof ownerCall>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ask, setAsk] = useState<'invite' | { id: number; email: string } | null>(null)
  const [toast, toastNode] = useToast()
  const call = async (body?: object) => { setError(null); try { setData(await ownerCall(body)) } catch (e) { setError(explain(e)) } }
  useEffect(() => { void call() }, [])
  const link = data && `${location.origin}${location.pathname}#/join/${data.invite}`
  return (
    <section className="card mb-4">
      <h2 className="section mb-2">Invite people</h2>
      {error && <Wrong>{error}</Wrong>}
      {data && link && <>
        <p className="mb-3 text-dim">Send this link, not the plain address of the app: only people with it can make an account. Invite code: <strong className="text-text">{data.invite}</strong></p>
        <div className="grid gap-2">
          <button className="btn btn-hot" onClick={async () => { const r = await shareText(link); toast(r === 'copied' ? 'Link copied' : r === 'shared' ? 'Link shared' : 'Could not copy') }}><Copy size={18} /> Copy the invite link</button>
          <button className="btn" onClick={() => setAsk('invite')}>Make a new link</button>
        </div>
        <h3 className="mb-1 mt-5 font-medium">{data.people.length} {data.people.length === 1 ? 'person' : 'people'}</h3>
        <div className="divide">
          {data.people.map(p => (
            <div key={p.id} className="row py-2">
              <span className="min-w-0"><span className="block truncate">{p.email}</span><span className="text-sm text-dim">Here {ago(p.seen)}</span></span>
              {p.email !== me && <button className="chip shrink-0" aria-label={`Remove ${p.email}`} onClick={() => setAsk(p)}>Remove</button>}
            </div>
          ))}
        </div>
      </>}
      {ask === 'invite' && <Confirm title="Make a new link?" yes="Make a new link" onClose={() => setAsk(null)} onYes={() => { setAsk(null); void call({ action: 'new-invite' }) }} body="The old link stops working. People who already joined keep their accounts." />}
      {ask && ask !== 'invite' && <Confirm title={`Remove ${ask.email}?`} danger yes="Remove them" onClose={() => setAsk(null)} onYes={() => { const { id } = ask; setAsk(null); void call({ action: 'remove', id }) }} body="This deletes their account and their online log. What is on their phone stays there. The invite link changes too, so they can’t come back with the old one. It can’t be undone." />}
      {toastNode}
    </section>
  )
}

export function Account() {
  const cloud = useCloud()
  const [ask, setAsk] = useState<'out' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const attempt = async (fn: () => Promise<unknown>, done: () => void) => { setAsk(null); setBusy(true); setError(null); try { await fn(); done() } catch (e) { setError(explain(e)) } finally { setBusy(false) } }
  useEffect(() => { if (!online) go('settings', { replace: true }) }, [])
  if (!online) return null
  if (cloud === undefined) return <main data-busy className="page" />
  return (
    <main data-busy className="page">
      <button className="chip mb-4 !px-2.5" aria-label="Back to settings" onClick={() => go('settings')}><ChevronLeft size={22} /></button>
      <h1 className="title mb-4">{cloud?.token ? 'Your account' : 'Save your log online'}</h1>
      {!cloud?.token ? <>
        <p className="mb-5">{cloud ? 'This phone was signed out. Sign in again to keep saving online. Nothing on the phone is lost.' : 'Right now your log exists only on this phone. Sign in and it is also saved online: a new phone or a cleared browser gets everything back.'}</p>
        <SignIn known={cloud?.email} hasLog />
      </> : <>
        <section className="card mb-4">
          <p className="truncate font-semibold">{cloud.email}</p>
          <div className="my-2"><SaveStatus /></div>
          <p className="mb-3 text-dim">Sign in with this email on any phone to get your log there.</p>
          <button className="btn w-full" disabled={busy} onClick={() => setAsk('out')}>{busy ? 'One moment…' : 'Sign out'}</button>
          {error && <Wrong>{error}</Wrong>}
        </section>
        {cloud.owner && <Owner me={cloud.email} />}
        <section className="card">
          <h2 className="section mb-2">Privacy</h2>
          <p className="mb-3 text-dim">The service keeps your email, your log, and when you were last here. No tracking, no ads, and nothing is sold. The person who runs this copy of the app manages the database, so they could technically look inside it.</p>
          <button className="btn w-full text-bad" disabled={busy} onClick={() => setAsk('delete')}>Delete my account</button>
        </section>
      </>}
      {ask === 'out' && <Confirm title="Sign out?" yes="Sign out" onClose={() => setAsk(null)} onYes={() => void attempt(leave, () => go('train', { replace: true }))} body="Everything is saved online first, then taken off this phone. Sign in again to get it back." />}
      {ask === 'delete' && <Confirm title="Delete your account?" danger yes="Delete it" no="Keep it" onClose={() => setAsk(null)} onYes={() => void attempt(removeAccount, () => {})} body="Your email and your whole online log are deleted for good. The log on this phone stays here, and only here." />}
    </main>
  )
}

/** For people who started before there were accounts. */
export function SaveOnlineCard({ big }: { big?: boolean }) {
  const cloud = useCloud()
  if (!online || cloud === undefined || cloud?.token) return null
  return (
    <div className={big ? '' : 'card mb-4 border border-hot/50'}>
      <p className="font-semibold">{cloud ? 'Sign in again' : 'Save your log online'}</p>
      <p className="mb-3 mt-1 text-dim">{cloud ? 'This phone stopped saving online.' : 'Right now it exists only on this phone.'} It takes a minute and needs no password.</p>
      <button className="btn btn-hot w-full" onClick={() => go('account')}>{cloud ? 'Sign in' : 'Set it up'}</button>
    </div>
  )
}
