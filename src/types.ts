export type ISODate = string // 'YYYY-MM-DD', always the phone's local calendar day

export interface Maxes { squat: number; bench: number; press: number }

export interface Profile {
  name: string
  bodyWeight: number
  maxes: Maxes
  startDate: ISODate
  /** Fastest mile, in seconds. Optional. Keeps fast and hard runs realistic. */
  mileSec?: number | null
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
  /** Which version of the equipment list this was saved with. */
  gearVersion?: number
}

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
  /** Last set is the rep-max check. */
  amrap: boolean
  /** First two weeks of a phase: the fast-start rule applies. */
  fastWindow: boolean
  /** Spring cut: misses drop 5% instead of 10%. */
  cut: boolean
}

export interface SetLog { weight: number | null; reps: number | null; done: boolean }

export type Move = 'estimate' | 'up' | 'up2' | 'same' | 'down' | 'range' | 'deload' | 'away' | 'hold' | 'bodyweight' | 'stack'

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
  week: number
  programStart: ISODate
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
