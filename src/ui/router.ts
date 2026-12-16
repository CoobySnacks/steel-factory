import { useSyncExternalStore } from 'react'

/** Addresses live after the # so the site works on any static host and offline. */
const read = () => location.hash.replace(/^#\/?/, '') || 'train'
const subscribe = (cb: () => void) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb) }

export const go = (path: string, opts: { replace?: boolean } = {}) => {
  if (opts.replace) { history.replaceState(null, '', `#/${path}`); dispatchEvent(new HashChangeEvent('hashchange')) }
  else location.hash = `/${path}`
}
export function useRoute(): { page: string; arg: string } {
  const [page, arg = ''] = useSyncExternalStore(subscribe, read).split('/')
  return { page, arg }
}
