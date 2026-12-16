import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { BookOpen, CalendarRange, Clock as ClockIcon, Dumbbell, Footprints, Utensils } from 'lucide-react'
import { StoreProvider, useStore } from './db/store'
import { makeBackup, setKV } from './db/db'
import { useRoute } from './ui/router'
import { Mark } from './ui/art'
import { PreviewBar } from './ui/PreviewBar'
import { Onboarding } from './pages/Onboarding'
import { backToToday, Home } from './pages/Home'
import { Overview } from './pages/Overview'
import { Log } from './pages/Log'
import { Summary } from './pages/Summary'
import { Baseline } from './pages/Baseline'
import { Year } from './pages/Year'
import { Runs } from './pages/Runs'
import { Clock } from './pages/Clock'
import { Food } from './pages/Food'
import { Why } from './pages/Why'
import { ProfilePage } from './pages/Profile'
import { Settings } from './pages/Settings'
import { Account, Fetching, Welcome } from './pages/Account'
import { online, useCloud } from './db/cloud'
const Progress = lazy(() => import('./pages/Progress'))
const Recap = lazy(() => import('./pages/Recap'))

const TABS = [
  { id: 'train', name: 'Train', Icon: Dumbbell }, { id: 'year', name: 'Year', Icon: CalendarRange }, { id: 'runs', name: 'Runs', Icon: Footprints },
  { id: 'clock', name: 'Clock', Icon: ClockIcon }, { id: 'food', name: 'Food', Icon: Utensils }, { id: 'why', name: 'Why', Icon: BookOpen },
]

const Tabs = ({ page }: { page: string }) => (
  <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-seam bg-plate/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
    <div className="mx-auto grid max-w-[34rem] grid-cols-6">
      {TABS.map(({ id, name, Icon }) => {
        const on = page === id
        return <a key={id} href={`#/${id}`} onClick={id === 'train' ? backToToday : undefined} aria-current={on ? 'page' : undefined} className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? 'text-amber' : 'text-dim'}`}>{on && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-hot" />}<Icon size={22} />{name}</a>
      })}
    </div>
  </nav>
)

/** Name and tagline, the first time the app is opened each day. */
function Splash() {
  const s = useStore()
  const [show] = useState(s.kv.splash !== s.today)
  const [gone, setGone] = useState(false)
  useEffect(() => { if (show) { void setKV('splash', s.today); const t = setTimeout(() => setGone(true), 2400); return () => clearTimeout(t) } }, []) // eslint-disable-line
  if (!show || gone) return null
  return (
    <button className="splash fixed inset-0 z-50 flex flex-col items-start justify-center bg-ink px-7 text-left" onClick={() => setGone(true)} aria-label="Continue">
      <Mark size={150} />
      <span className="big mt-5 block text-[5rem] uppercase">The Steel Factory</span>
      <i className="my-5 h-2 w-full rounded bg-gradient-to-r from-[#7a2b06] via-hot to-amber" />
      <span className="big block text-2xl uppercase text-amber">Where iron turns muscle into steel.</span>
    </button>
  )
}

function Pages() {
  const { page, arg } = useRoute()
  useEffect(() => { scrollTo(0, 0) }, [page, arg])
  switch (page) {
    case 'day': return <Overview key={arg} id={arg} />
    case 'log': return <Log key={arg} id={arg} />
    case 'done': return <Summary key={arg} id={arg} />
    case 'baseline': return <Baseline />
    case 'year': return <Year />
    case 'runs': return <Runs />
    case 'clock': return <Clock />
    case 'food': return <Food />
    case 'why': return <Why />
    case 'progress': return <Suspense fallback={<main className="page text-dim">Loading charts…</main>}><Progress /></Suspense>
    case 'recap': return <Suspense fallback={null}><Recap key={arg} year={Number(arg)} /></Suspense>
    case 'profile': return <ProfilePage />
    case 'settings': return <Settings />
    case 'account': return <Account />
    default: return <Home />
  }
}

function Shell() {
  const { page } = useRoute()
  const full = ['day', 'log', 'done', 'recap', 'baseline'].includes(page) // these have their own main button at the bottom
  return <><PreviewBar ready /><Pages />{!full && <Tabs page={TABS.some(t => t.id === page) ? page : 'train'} />}<Splash /></>
}

/** No log on this phone: sign in, wait for the log, or set one up. */
function NoLog() {
  const cloud = useCloud()
  if (!online) return <><PreviewBar ready={false} /><Onboarding /></>
  if (cloud === undefined) return null
  if (!cloud?.token) return <Welcome known={cloud?.email} />
  return cloud.merged ? <Onboarding /> : <Fetching />
}

/** If a screen breaks, the log is still safe and can still be saved. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  save = async () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([await makeBackup()], { type: 'application/json' }))
    a.download = 'steel-factory-backup.json'
    a.click()
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page">
        <h1 className="title mb-3">Something jammed</h1>
        <p className="mb-5">This screen could not open. Your log is still saved on this phone.</p>
        <div className="grid gap-2"><button className="btn btn-hot" onClick={() => { location.hash = '/train'; location.reload() }}>Reopen the app</button><button className="btn" onClick={() => void this.save()}>Export a backup</button></div>
      </main>
    )
  }
}

export const App = () => (
  <Guard>
    <StoreProvider loading={<div className="grid min-h-dvh place-items-center"><Mark size={56} /></div>} empty={<NoLog />}><Shell /></StoreProvider>
  </Guard>
)
