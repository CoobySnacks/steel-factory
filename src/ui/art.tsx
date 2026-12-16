import type { DayKind } from '../types'
import { CUTS, HALF, HEAD } from './logo'

/** Poster art for each day, drawn in code: cold steel with one hot edge. */
function Plate({ x, y, r, hot }: { x: number; y: number; r: number; hot?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="url(#steel)" stroke="#0a0c0e" strokeWidth="3" />
      <circle r={r * 0.93} fill="none" stroke={hot ? 'url(#hot)' : '#4a545e'} strokeWidth={hot ? 5 : 2} />
      {hot && <circle r={r * 0.93} fill="none" stroke="#ff8a24" strokeWidth="12" opacity=".35" filter="url(#glow)" />}
      <circle r={r * 0.66} fill="none" stroke="#0c0f12" strokeWidth={r * 0.06} opacity=".6" />
      <circle r={r * 0.36} fill="#15191d" stroke="#3a434c" strokeWidth="2" />
      <circle r={r * 0.13} fill="#59646f" stroke="#0a0c0e" strokeWidth="3" />
    </g>
  )
}

const wave = (y: number, a: number) => `M-20 ${y} ${Array.from({ length: 7 }, (_, i) => `q 34 ${i % 2 ? a : -a} 68 0`).join(' ')}`

export function DayArt({ kind }: { kind: DayKind }) {
  return (
    <svg viewBox="0 0 360 420" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a313a" /><stop offset=".6" stopColor="#171b20" /><stop offset="1" stopColor="#101316" /></linearGradient>
        <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#57626d" /><stop offset=".45" stopColor="#2b323a" /><stop offset="1" stopColor="#1a1f24" /></linearGradient>
        <linearGradient id="hot" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#a33a05" /><stop offset=".5" stopColor="#ff8a24" /><stop offset="1" stopColor="#ffd27a" /></linearGradient>
        <radialGradient id="sun"><stop offset="0" stopColor="#ffd27a" /><stop offset=".35" stopColor="#ff8a24" /><stop offset="1" stopColor="#ff8a24" stopOpacity="0" /></radialGradient>
        <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stopColor="#0d0f11" stopOpacity="0" /><stop offset=".78" stopColor="#0d0f11" stopOpacity=".9" /></linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>
      <rect width="360" height="420" fill="url(#bg)" />
      {kind === 'A' && <><rect x="-10" y="141" width="260" height="13" fill="#59646f" /><Plate x={268} y={148} r={138} hot /></>}
      {kind === 'B' && <><rect x="-10" y="141" width="200" height="13" fill="#59646f" /><Plate x={318} y={148} r={142} /><Plate x={216} y={148} r={110} hot /></>}
      {kind === 'C' && <><rect x="-10" y="141" width="140" height="13" fill="#59646f" /><Plate x={332} y={148} r={142} /><Plate x={242} y={148} r={112} /><Plate x={160} y={148} r={82} hot /></>}
      {kind === 'tue' && (
        <g fill="none" strokeLinecap="square">
          {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M${-40 + i * 12} ${330 - i * 44} C 150 ${330 - i * 44}, 190 ${70 + i * 10}, 400 ${20 - i * 44}`} stroke={i === 2 ? 'url(#hot)' : '#4a545e'} strokeWidth={i === 2 ? 9 : 5} />)}
          <path d="M-16 242 C 150 242, 190 90, 400 -68" stroke="#ff8a24" strokeWidth="22" opacity=".35" filter="url(#glow)" />
        </g>
      )}
      {kind === 'thu' && (
        <g fill="none" strokeLinecap="round">
          <path d={wave(80, 60)} stroke="#4a545e" strokeWidth="18" /><path d={wave(150, 80)} stroke="#ff8a24" strokeWidth="30" opacity=".3" filter="url(#glow)" />
          <path d={wave(150, 80)} stroke="url(#hot)" strokeWidth="18" /><path d={wave(222, 60)} stroke="#333b44" strokeWidth="18" />
        </g>
      )}
      {kind === 'sat' && (
        <g>
          <circle cx="180" cy="150" r="170" fill="url(#sun)" opacity=".55" /><circle cx="180" cy="150" r="52" fill="#ffb84a" />
          <rect y="150" width="360" height="270" fill="#14181c" /><path d="M172 150 L188 150 L330 420 L30 420 Z" fill="#2b323a" />
          <path d="M179 158h2l3 24h-8zM175 200h10l5 40h-20zM167 262h26l9 62h-44z" fill="url(#hot)" />
        </g>
      )}
      {kind === 'sun' && (
        <g stroke="#8fb4d1" strokeWidth="2" strokeOpacity=".55">
          {[[236, 150], [106, 150], [171, 98], [301, 98], [236, 46]].map(([x, y], i) => <path key={i} d={`M${x - 46} ${y + 42} L${x - 32} ${y} H${x + 66} L${x + 80} ${y + 42} Z`} fill="url(#steel)" />)}
        </g>
      )}
      <rect width="360" height="420" fill="url(#shade)" />
    </svg>
  )
}

/** The mark: a bodybuilder mid-flex, glowing like hot steel. */
export const Mark = ({ size = 32 }: { size?: number }) => {
  const half = <><path d={HALF} />{size >= 48 && <g fill="none" stroke="#14181c" strokeWidth="8" strokeLinecap="round">{CUTS.map(d => <path key={d} d={d} />)}</g>}</>
  return (
    <svg width={size} height={size} viewBox="10 12 492 492" aria-hidden="true">
      <defs><linearGradient id="mark" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="500"><stop offset="0" stopColor="#ffd27a" /><stop offset=".5" stopColor="#ff8a24" /><stop offset="1" stopColor="#c2410c" /></linearGradient></defs>
      <g fill="url(#mark)"><path d={HEAD} />{half}<g transform="matrix(-1 0 0 1 512 0)">{half}</g></g>
    </svg>
  )
}
