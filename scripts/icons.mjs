// Draws the app icon from src/ui/logo.ts and saves every size phones ask for.
import sharp from 'sharp'
import { writeFileSync } from 'node:fs'
import { CUTS, HALF, HEAD } from '../src/ui/logo.ts'
const both = s => `${s}<g transform="matrix(-1 0 0 1 512 0)">${s}</g>`
const body = `<path d="${HEAD}"/>${both(`<path d="${HALF}"/>`)}`
const lines = both(CUTS.map(d => `<path d="${d}"/>`).join(''))
const art = (scale, round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><clipPath id="c"><rect width="512" height="512" rx="${round}"/></clipPath>
<linearGradient id="h" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="512"><stop offset="0" stop-color="#ffd27a"/><stop offset=".45" stop-color="#ff8a24"/><stop offset="1" stop-color="#a33a05"/></linearGradient></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#h)"/>
<g transform="translate(256 ${scale < 0.9 ? 262 : 266}) scale(${scale}) translate(-256 -256)"><g fill="#0d0f11" stroke="#0d0f11" stroke-width="3" stroke-linejoin="round">${body}${scale < 1 ? '<path d="M160 505h192v200H160z"/>' : ''}</g>
<g fill="none" stroke="#ff9a3c" stroke-width="5.5" stroke-linecap="round">${lines}</g></g></g></svg>`
writeFileSync('public/favicon.svg', art(0.94, 96))
const png = (svg, size, name) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/${name}`)
await png(art(0.94, 0), 192, 'icon-192.png')
await png(art(0.94, 0), 512, 'icon-512.png')
await png(art(0.8, 0), 512, 'icon-maskable-512.png')
await png(art(0.92, 0), 180, 'apple-touch-icon.png')
