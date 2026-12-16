export interface Equip { id: string; name: string; inDefaultGym: boolean }

export const EQUIPMENT: Equip[] = [
  { id: 'rack', name: 'Half rack with safety arms and an Olympic bar', inDefaultGym: true },
  { id: 'pullup', name: 'Multi-grip pull-up bar with neutral handles', inDefaultGym: true },
  { id: 'fixedbars', name: 'Fixed-weight straight barbells', inDefaultGym: true },
  { id: 'smith', name: 'Smith machine', inDefaultGym: true },
  { id: 'ezbar', name: 'EZ-bar with a preacher curl bench', inDefaultGym: true },
  { id: 'benches', name: 'Adjustable benches', inDefaultGym: true },
  { id: 'legcombo', name: 'Combined leg extension / seated leg curl machine', inDefaultGym: true },
  { id: 'legpress', name: 'Weight-stack leg press', inDefaultGym: true },
  { id: 'dumbbells', name: 'Dumbbells up to 120 lb, in 5 lb steps', inDefaultGym: true },
  { id: 'kettlebells', name: 'Kettlebells, pairs up to 45 lb and singles above that', inDefaultGym: true },
  { id: 'pulldown', name: 'Lat pulldown with bar attachments', inDefaultGym: true },
  { id: 'lowrow', name: 'Chest-supported low row machine', inDefaultGym: true },
  { id: 'chestpress', name: 'Chest press machine', inDefaultGym: true },
  { id: 'hip', name: 'Hip adduction / abduction machine', inDefaultGym: true },
  { id: 'fly', name: 'Chest fly / reverse fly machine', inDefaultGym: true },
  { id: 'cable', name: 'Dual adjustable cable station', inDefaultGym: true },
  { id: 'rower', name: 'Rower', inDefaultGym: true },
  { id: 'bike', name: 'Bikes', inDefaultGym: true },
  { id: 'skierg', name: 'SkiErg', inDefaultGym: true },
  { id: 'treadmill', name: 'Treadmills', inDefaultGym: true },
  { id: 'stairmaster', name: 'Stairmaster', inDefaultGym: true },
  { id: 'medball', name: 'Medicine balls up to 20 lb', inDefaultGym: true },
  { id: 'abwheel', name: 'Ab wheels', inDefaultGym: true },
  { id: 'ropes', name: 'Battle ropes', inDefaultGym: true },
  { id: 'plyobox', name: '20-inch plyo box', inDefaultGym: true },
]

/** Bump when items are added, and list them below. */
export const GEAR_VERSION = 2
/** Added after the first release. Someone who set up before then never had the chance to untick them, so they start ticked. */
export const ADDED_IN_2 = ['fixedbars', 'benches', 'skierg', 'plyobox']

/** Machines with a weight stack that can run out. */
export const STACKS = ['legpress', 'legcombo', 'pulldown', 'lowrow', 'chestpress', 'fly', 'cable']

export const DEFAULT_EQUIPMENT = EQUIPMENT.filter(e => e.inDefaultGym).map(e => e.id)
