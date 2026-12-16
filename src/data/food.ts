import type { Block } from './program'

export interface Macros { kcal: number; protein: number; carbs: number; fat: number }
export interface BlockFood {
  weekday: Macros
  weekend?: Macros
  /** Where the 7-day average should go, lb per week. */
  move: string
  meals: [protein: number, carbs: number, fat: number][]
}

/** The gram targets below are written at this body weight. Everyone is scaled from it. */
export const REFERENCE_WEIGHT = 173

export const MEALS = ['Before training', 'Breakfast', 'Lunch', 'Snack', 'Dinner']

const fall: BlockFood = {
  weekday: { kcal: 2500, protein: 180, carbs: 275, fat: 75 },
  move: '0 to +0.25 lb a week',
  meals: [[1, 43, 0], [50, 62, 15], [50, 70, 26], [29, 30, 8], [50, 70, 26]],
}

export const FOOD: Record<Block['id'], BlockFood> = {
  winter: {
    weekday: { kcal: 2450, protein: 180, carbs: 265, fat: 75 },
    weekend: { kcal: 2650, protein: 180, carbs: 300, fat: 80 },
    move: '+0.25 to +0.5 lb a week',
    meals: [[1, 43, 0], [50, 60, 15], [50, 66, 26], [29, 30, 8], [50, 66, 26]],
  },
  spring: {
    weekday: { kcal: 2100, protein: 190, carbs: 190, fat: 65 },
    move: '−0.5 to −0.75 lb a week',
    meals: [[1, 27, 0], [50, 45, 13], [55, 49, 22], [29, 20, 8], [55, 49, 22]],
  },
  summer: {
    weekday: { kcal: 2400, protein: 180, carbs: 250, fat: 75 },
    move: 'within 1.5 lb of the block-start weight',
    meals: [[1, 43, 0], [50, 55, 15], [50, 62, 26], [29, 28, 8], [50, 62, 26]],
  },
  fall,
  strength: fall,
}

export const ADJUST_KCAL = 150
export const ADJUST_CARBS = 38
export const CUT_FLOOR = 2000
export const ALWAYS = '30–35 g fiber and 3 liters of water, every block.'
