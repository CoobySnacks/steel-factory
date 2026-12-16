import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ISODate, Profile } from '../types'
import { addDays, localToday, weekOf } from '../engine/calendar'
import type { Ctx } from '../engine/plan'
import { previewDays } from './preview'
import { readAll, type AllData } from './db'

export interface Store extends Omit<AllData, 'profile'> {
  profile: Profile
  ctx: Ctx
  today: ISODate
  /** The day this year began for this person: the day they signed up. */
  begun: ISODate
  /** Program week today. Below 1 = not started, above 52 = year finished. */
  week: number
}
/** Week 1 is a whole calendar week, so its Monday can be a few days before the sign-up. */
const begunOn = (start: ISODate, firstUse: unknown) => (typeof firstUse === 'string' && firstUse > start && weekOf(firstUse, start) === 1 ? firstUse : start)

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
      ...data, profile: data.profile, today, begun: begunOn(data.profile.startDate, data.kv.firstUse), week: weekOf(today, data.profile.startDate),
      ctx: { profile: data.profile, settings: data.settings, sessions: data.sessions, bodyWeight: latest?.weight ?? data.profile.bodyWeight },
    }
  }, [data, today])
  if (!data) return <>{loading}</>
  if (!store) return <>{empty}</>
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
