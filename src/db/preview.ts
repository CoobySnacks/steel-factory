/**
 * "Preview as a new user": a second, throwaway log beside the real one. The choice lives in this tab
 * only, so closing the app always brings the real log back.
 */
const KEY = 'sf-preview', DAYS = 'sf-preview-days'
const store = typeof sessionStorage === 'undefined' ? null : sessionStorage

export const previewing = store?.getItem(KEY) === '1'
export const PREVIEW_DB = 'steel-factory-preview'
/** Days skipped ahead while previewing. */
export const previewDays = previewing ? Number(store?.getItem(DAYS)) || 0 : 0

const reopen = () => { location.hash = '/train'; location.reload() }
export function startPreview() { store?.setItem(KEY, '1'); store?.removeItem(DAYS); indexedDB.deleteDatabase(PREVIEW_DB); reopen() }
export function skipDays(n: number) { store?.setItem(DAYS, String(previewDays + n)); reopen() }
export function endPreview() { store?.removeItem(KEY); store?.removeItem(DAYS); reopen() }
