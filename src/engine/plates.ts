import { roundDown5 } from './progression'

export const BAR = 45
const PLATES = [45, 25, 10, 5, 2.5]

/** Plates for one side of a 45 lb bar. null = lighter than the bar. */
export function platesPerSide(total: number): number[] | null {
  if (total < BAR) return null
  let left = (total - BAR) / 2
  const plates: number[] = []
  for (const p of PLATES) while (left >= p - 1e-9) { plates.push(p); left -= p }
  return plates
}

export function platesText(total: number): string {
  const p = platesPerSide(total)
  if (!p) return 'Lighter than a 45 lb bar. Use a lighter bar or dumbbells.'
  return p.length ? `${p.join(' + ')} per side` : 'Empty bar'
}

export interface WarmUp { weight: number; reps: number }

/** 40% × 8, 60% × 5, 80% × 2, never lighter than the bar itself on barbell lifts. */
export function warmUps(weight: number, barbell: boolean): WarmUp[] {
  const least = barbell ? Math.min(BAR, weight) : 5
  return ([[0.4, 8], [0.6, 5], [0.8, 2]] as const).map(([pct, reps]) => ({ weight: Math.max(least, roundDown5(weight * pct)), reps }))
}
