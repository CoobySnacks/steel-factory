import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ISODate, Profile } from '../types'
import { addDays, localToday, weekOf } from '../engine/calendar'
import type { Ctx } from '../engine/plan'
import { previewDays } from './preview'
import { readAll, skippedDays, type AllData } from './db'

export interface Store extends Omit<AllData, 'profile'> {
  profile: Profile
  ctx: Ctx
  today: ISODate
  /** Program week today. Below 1 = not started, above 52 = year finished. */
  week: number
}
const StoreContext = createContext<Store | null>(null)
export const useStore = () => useContext(StoreContext)!

/** Today's date on this phone. Rolls over at midnight and when the app comes back to the front. */
export function useToday(): ISODate {
  // While developing only: ?today=2027-02-01 pretends it is another day.
  const fake = import.meta.env.DEV ? new URLSearchParams(location.search).get('today') : null
  const [today, setToday] = useState(localToday())
  useEffect(() => {
    const check = () => setToday(localToday())
    const t = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check) }
  }, [])
  return addDays(fake ?? today, previewDays)
}

export function StoreProvider({ children, loading, empty }: { children: ReactNode; loading: ReactNode; empty: ReactNode }) {
  const data = useLiveQuery(readAll)
  const today = useToday()
  const store = useMemo<Store | null>(() => {
    if (!data?.profile) return null
    const latest = [...data.weighins].sort((a, b) => a.date.localeCompare(b.date)).pop()
    return {
      ...data, profile: data.profile, today, week: weekOf(today, data.profile.startDate),
      ctx: { profile: data.profile, settings: data.settings, sessions: data.sessions, bodyWeight: latest?.weight ?? data.profile.bodyWeight, skipped: skippedDays(data.kv) },
    }
  }, [data, today])
  if (!data) return <>{loading}</>
  if (!store) return <>{empty}</>
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
