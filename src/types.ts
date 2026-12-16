export type ISODate = string // 'YYYY-MM-DD', always the phone's local calendar day

export interface Maxes { squat: number; bench: number; press: number }

export interface Profile {
  name: string
  bodyWeight: number
  maxes: Maxes
  startDate: ISODate
  /** Earlier start dates of this same year, so workouts from a phone that had not heard of the move follow along. */
  moved?: ISODate[]
  /** Fastest mile, in seconds. Optional. Keeps fast and hard runs realistic. */
  mileSec?: number | null
  /** The recent set a max was worked out from, when that is how it was typed. */
  sets?: Partial<Record<keyof Maxes, { weight: number; reps: number }>>
  /** Lifts answered with "I don't know". They and what follows them start by finding weights. done = the day the baseline was confirmed. */
  discovery?: { unknown: (keyof Maxes)[]; done?: ISODate }
  /** Pull-ups in a row. null = doesn't know. Missing in profiles made before it was asked. */
  pullups?: number | null
  /** Can't run 1.5 miles yet, or doesn't know: two weeks of easy 20 minutes, then shorter distances. */
  newRunner?: boolean
}

export interface ClockRow { id: string; time: string; what: string; note?: string }

export interface Settings {
  equipment: string[]
  steps: Record<string, number> // exercise id -> custom weight step
  rdlCap: number
  clock: Record<string, string> // clock row id -> custom time
  /** The person's own daily schedule, once they edit it. */
  schedule?: ClockRow[]
  /** equipment id -> heaviest weight on that machine's stack */
  stackMax: Record<string, number>
  /** Strength levels set by hand, by exercise id. */
  levelEdits?: { lift: string; level: number; date: ISODate; at: number }[]
  /** Accessory working weights set by hand, by exercise id. */
  weightEdits?: { id: string; weight: number; date: ISODate; at: number }[]
  /** false = fewer than five pull-ups, so Monday uses the lat pulldown. */
  pullups?: boolean
  /** Answers to "make this a deload or a maintenance week?", by the Monday of that week. */
  weeks?: Record<ISODate, WeekChoice>
  /** Thursday's easy session. by: 'fall' = only for that fall block, 'me' = until changed. */
  thursday?: { mode: 'run' | 'bike'; by: 'fall' | 'me'; year?: ISODate }
  /** The year (by its start date) in which the fall bike question was answered. */
  fallAsked?: ISODate
  /** Which version of the equipment list this was saved with. */
  gearVersion?: number
}

/** deload and maintain change the week. normal means the person said no. */
export type WeekChoice = 'deload' | 'maintain' | 'normal'

export type Unit = 'reps' | 'sec' | 'yd' | 'rounds'

/** What the program asks for on one exercise on one day. Stored with the log so history never shifts. */
export interface Scheme {
  sets: number
  lo: number
  hi: number
  rir: [number, number] | null
  unit: Unit
  main: boolean
  deload: boolean
  /** Discovery: ramp = looking for a weight. confirm = a second look at the weight found. */
  find?: 'ramp' | 'confirm'
  /** Last set is the rep-max check. */
  amrap: boolean
  /** Last set is a plus set: as many clean reps as possible, to check a jump in level. */
  plus?: boolean
  /** A deload week swapped for last week's weights and reps. */
  maintain?: boolean
  /** First two weeks of a phase: the fast-start rule applies. */
  fastWindow: boolean
  /** Spring cut: misses drop 5% instead of 10%. */
  cut: boolean
}

export interface SetLog {
  weight: number | null
  reps: number | null
  done: boolean
  /** Reps left: how many more could have been done. 0–4, where 4 means 4 or more. Missing = not rated. */
  rir?: number
}

export type Move = 'estimate' | 'up' | 'up2' | 'same' | 'down' | 'range' | 'deload' | 'away' | 'hold' | 'bodyweight' | 'stack' | 'find'

export interface Entry {
  id: string
  slotId: string
  exerciseId: string
  scheme: Scheme
  target: number | null
  move: Move
  why: string
  sets: SetLog[]
  pain?: boolean
  /** ★ lifts: the strength level this target came from. */
  level?: number
  /** One side at a time because the two-sided version passed the weight stack. */
  stack?: StackSwitch
}

export interface StackSwitch { from: string; max: number }

export type RunFeel = 'easy' | 'okay' | 'hard'
export type RunType = 'easy' | 'interval' | 'long' | '5k'

export interface RunPlan {
  type: RunType
  miles: number | null // intervals have no set distance
  milesMax?: number
  interval?: string
  /** An easy ride in place of Thursday's run. */
  bike?: boolean
  /** Discovery: run for this long instead of a set distance. */
  minutes?: number
  label: string
  optional?: boolean
}

export interface RunLog {
  plan: RunPlan
  miles: number | null
  seconds: number | null
  where: 'treadmill' | 'outside'
  feel: RunFeel | null
  rounds: number | null
  cross: { machine: string; minutes: number | null } | null
}

export type DayKind = 'A' | 'tue' | 'B' | 'thu' | 'C' | 'sat' | 'sun'

export interface Session {
  id: ISODate // the day the program planned it for
  kind: DayKind
  /** What the workout was called that day. Missing = logged in the first layout, three full-body days. */
  name?: string
  week: number
  programStart: ISODate
  /** Done inside the year before the start date moved past it, so it is not practice. */
  real?: true
  performedOn: ISODate
  startedAt: number
  finishedAt: number | null
  bodyWeight: number
  entries: Entry[]
  run: RunLog | null
}

export interface WeighIn { date: ISODate; weight: number }
export interface WaistLog { date: ISODate; inches: number }
export interface BodyFatLog { date: ISODate; percent: number }
export interface ProteinLog { date: ISODate }
export interface Adjustment { id: string; date: ISODate; blockId: string; programStart: ISODate; kcal: number; accepted: boolean }
export interface KV { key: string; value: unknown }
