/**
 * The address of the online saving service. Empty = online saving is off and logs stay on the phone.
 * The published address is in .env.production. For testing on this computer, put
 * VITE_SERVICE=http://localhost:8787 in a file named .env.development.local.
 */
export const SERVICE: string = (import.meta.env.VITE_SERVICE ?? '').replace(/\/$/, '')
