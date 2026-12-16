import { useEffect, useRef, useState } from 'react'
import { Check as Tick, Ellipsis, History, Link2, Shuffle, Star, Timer, TriangleAlert, X } from 'lucide-react'
import type { Entry, ISODate, RunLog, Session } from '../types'
import { exercise } from '../data/exercises'
import { DAYS, SLOTS } from '../data/sessions'
import { CROSS_TRAINING, INTERVALS, ROPES } from '../data/runs'
import { shortDate } from '../engine/calendar'
import { groupPairs, hasGear, newEntry, nextOption, painful, recordsFor, resolveSlot, restAfter, slotOptions } from '../engine/plan'
import { doneSets, num } from '../engine/progression'
import { platesText, warmUps } from '../engine/plates'
import { currentMax } from '../engine/stats'
import { runDone } from '../engine/runs'
import { db, editSession } from '../db/db'
import { useStore } from '../db/store'
import { Confirm, Heat, NumberField, Segmented, Sheet, TimeField } from '../ui/kit'
import { go } from '../ui/router'
import { repRange, rirText, SAFETY_NOTE, setsText, stackNote, unitName, weightText } from '../ui/format'
import { armSound, IntervalTimer, RestBar, useWakeLock, type Rest } from '../ui/timer'
import { RunGuide } from './Overview'

/** The next unchecked set. Pairs alternate: A set 1, B set 1, A set 2… */
function nextSet(entries: Entry[]): { entry: Entry; i: number } | null {
  for (const g of groupPairs(entries.filter(e => !e.pain), e => SLOTS[e.slotId])) {
    const rounds = Math.max(...g.map(e => e.sets.length))
    for (let i = 0; i < rounds; i++) for (const e of g) if (e.sets[i] && !e.sets[i].done) return { entry: e, i }
  }
  return null
}

/** Replace an exercise. Finished sets stay logged under the exercise they were done with. */
function swapIn(s: Session, from: Entry, to: Entry, pain: boolean) {
  const at = s.entries.findIndex(e => e.id === from.id)
  const cur = s.entries[at]
  if (!cur) return
  const done = cur.sets.filter(x => x.done)
  const left = Math.max(1, cur.scheme.sets - done.length)
  const keep = pain || done.length > 0
  if (keep) cur.sets = done
  if (pain) cur.pain = true
  const back = s.entries.find(e => e.id === to.id)
  if (back) { // swapping back to one already in the list
    delete back.pain
    while (back.sets.length < back.scheme.sets) back.sets.push({ weight: back.sets[back.sets.length - 1]?.weight ?? back.target, reps: null, done: false })
  } else s.entries.splice(at + 1, 0, { ...to, sets: to.sets.slice(0, left) })
  if (!keep) s.entries.splice(at, 1)
}

function SetRow({ entry, i, active, onSave, onToggle }: { entry: Entry; i: number; active: boolean; onSave: (p: { weight?: number | null; reps?: number | null }) => void; onToggle: () => boolean }) {
  const set = entry.sets[i], ex = exercise(entry.exerciseId)
  const reps = useRef<HTMLInputElement>(null)
  const [nudge, setNudge] = useState(false)
  const amrap = entry.scheme.amrap && i === entry.scheme.sets - 1
  return (
    <div className={`relative -mx-4 px-4 py-1.5 ${active ? 'bg-hot/12' : ''}`}>
      {active && <span className="absolute inset-y-0 left-0 w-1 bg-hot" />}
      {amrap && <p className="pb-1 text-sm font-medium text-amber">Rep-max check: as many clean reps as you can, stop one short of failure.</p>}
      <div className={`grid items-center gap-2 ${ex.load === 'none' ? 'grid-cols-[1.75rem_1fr_3.25rem]' : 'grid-cols-[1.75rem_1fr_1fr_3.25rem]'}`}>
        <span className="text-center font-semibold text-dim">{i + 1}</span>
        {ex.load !== 'none' && <NumberField label={`Set ${i + 1} weight`} value={set.weight} min={0} max={2000} placeholder={ex.load === 'added' ? '+ lb' : 'lb'} onChange={n => onSave({ weight: n })} className={`text-center ${set.done ? '!border-transparent !bg-plate2' : ''}`} />}
        <NumberField inputRef={reps} label={`Set ${i + 1} ${unitName(entry.scheme).toLowerCase()}`} value={set.reps} decimal={false} max={999} placeholder={amrap ? 'max' : repRange(entry.scheme)} onChange={n => onSave({ reps: n })} className={`text-center ${nudge ? 'nudge !border-hot' : ''} ${set.done ? '!border-transparent !bg-plate2' : ''}`} />
        <button aria-label={`${set.done ? 'Uncheck' : 'Check'} set ${i + 1}`} aria-pressed={set.done}
          className={`grid h-[50px] place-items-center rounded-[10px] ${set.done ? 'bg-hot text-onhot' : 'border border-seam text-dim'}`}
          onClick={() => { armSound(); if (!onToggle()) { setNudge(true); setTimeout(() => setNudge(false), 600); reps.current?.focus() } }}><Tick size={24} strokeWidth={3} /></button>
      </div>
    </div>
  )
}

function ExerciseCard({ entry, session, active, onRest, onTimer, showWarm }: { entry: Entry; session: Session; active: number | null; onRest: (e: Entry[], entry: Entry) => void; onTimer: () => void; showWarm: boolean }) {
  const s = useStore()
  const ex = exercise(entry.exerciseId), slot = SLOTS[entry.slotId]
  const [sheet, setSheet] = useState<'swap' | 'history' | 'pain' | null>(null)
  const others = s.sessions.filter(x => x.id !== session.id)
  const before = others.filter(x => x.performedOn <= session.performedOn)
  const records = recordsFor(ex.id, before).filter(r => doneSets(r.sets).length)
  const last = records[records.length - 1]
  const max = ex.load === 'none' ? null : currentMax(ex.id, [...before, session], s.profile, session.performedOn)
  const own = entry.stack?.from ?? ex.id
  const skip = new Set([...painful(slot.id, s.sessions), ...(ex.alsoHurts ?? []), own])
  const alt = nextOption(slot, own, s.settings.equipment, skip)

  const build = (exId: string): Entry => {
    const r = resolveSlot(slot, exId, session.week, session.performedOn, { ...s.ctx, sessions: before })
    return newEntry(slot.id, r.exerciseId, r.scheme, r.target, r.stack)
  }
  const swap = (exId: string, pain = false) => { void editSession(session.id, d => swapIn(d, entry, build(exId), pain)); setSheet(null) }
  const edit = (fn: (e: Entry, all: Entry[]) => void) => editSession(session.id, d => { const e = d.entries.find(x => x.id === entry.id); if (e) fn(e, d.entries) })

  if (entry.pain) {
    return (
      <div className="card row">
        <div><div className="font-medium">{ex.name}</div><div className="text-sm text-dim">Stopped for pain{entry.sets.length ? ` after ${entry.sets.length} ${entry.sets.length === 1 ? 'set' : 'sets'}` : ''}. Not counted as a miss.</div></div>
        <button className="chip" onClick={() => void edit(e => { delete e.pain; while (e.sets.length < e.scheme.sets) e.sets.push({ weight: e.sets[e.sets.length - 1]?.weight ?? e.target, reps: null, done: false }) })}>Undo</button>
      </div>
    )
  }

  const toggle = (i: number): boolean => {
    const set = entry.sets[i]
    if (set.done) { void edit(e => { e.sets[i].done = false }); return true }
    // Fixed targets (10 per side, 40 yards) fill themselves in. Anything with a range needs a real number.
    const reps = set.reps ?? (entry.scheme.lo === entry.scheme.hi && !entry.scheme.main ? entry.scheme.hi : null)
    if (reps == null) return false
    void edit((e, all) => { e.sets[i] = { ...e.sets[i], reps, done: true }; onRest(all, e) })
    return true
  }
  const save = (i: number, p: { weight?: number | null; reps?: number | null }) => void edit(e => {
    Object.assign(e.sets[i], p)
    if (e.sets[i].reps == null) e.sets[i].done = false
    if (i === 0 && 'weight' in p) e.sets.forEach((x, k) => { if (k > 0 && !x.done) x.weight = p.weight! })
  })
  const load = entry.sets.find(x => !x.done)?.weight ?? entry.sets[0]?.weight ?? null
  const warm = showWarm && ex.load === 'weight' && load ? warmUps(load, !!ex.barbell) : null

  return (
    <div className="card" id={`ex-${entry.slotId}`}>
      {ex.safety && <p className="mb-2 font-medium text-amber">{SAFETY_NOTE}</p>}
      <h2 className="section !text-[1.7rem]">{ex.name}{entry.scheme.main && <Star size={18} className="ml-1.5 inline fill-hot text-hot" aria-label="Main lift" />}</h2>
      <p className="mt-1 text-lg"><strong>{weightText(ex, entry.target)}</strong> <span className="text-dim">· {setsText(entry.scheme, ex)}{rirText(entry.scheme) ? ` · ${rirText(entry.scheme)}` : ''}</span></p>
      <p className="text-dim">{entry.why}</p>
      {entry.stack && entry.move !== 'stack' && <p className="text-blue">{stackNote(entry.stack)}</p>}
      {ex.cue && <p className="text-dim">{ex.cue}</p>}
      <dl className="my-3 grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-dim">Last time</dt><dd className="font-medium">{last ? `${ex.sprint ? '' : `${weightText(ex, doneSets(last.sets)[0].weight)} × `}${doneSets(last.sets).map(x => x.reps).join(', ')}${ex.sprint ? ' rounds' : ''}` : 'First time'}</dd></div>
        {max && entry.scheme.unit === 'reps' && <div><dt className="text-dim">{max.entered ? 'Your max at setup' : 'Estimated max'}{ex.load === 'added' ? ', with body weight' : ''}</dt><dd className="font-medium">{Math.round(max.value)} lb</dd></div>}
      </dl>
      {warm && <div className="mb-3 rounded-lg bg-plate2 px-3 py-2 text-sm"><div className="font-medium">Warm up first</div>{warm.map(w => <div key={w.reps} className="row"><span>{w.weight} lb × {w.reps}</span>{ex.barbell && <span className="text-dim">{platesText(w.weight)}</span>}</div>)}</div>}
      <div className="mb-2 flex flex-wrap gap-2">
        {slotOptions(slot, s.settings.equipment).length > 1 && <button className="chip" onClick={() => setSheet('swap')}><Shuffle size={16} /> Swap</button>}
        <button className="chip" onClick={() => setSheet('history')}><History size={16} /> History</button>
        {entry.scheme.unit === 'rounds' && <button className="chip !bg-hot !text-onhot" onClick={onTimer}><Timer size={16} /> Timer</button>}
        <button className="chip" onClick={() => setSheet('pain')}><TriangleAlert size={16} /> Pain above 3/10</button>
      </div>
      <div className={`grid gap-2 pb-1 text-center text-sm text-dim ${ex.load === 'none' ? 'grid-cols-[1.75rem_1fr_3.25rem]' : 'grid-cols-[1.75rem_1fr_1fr_3.25rem]'}`}>
        <span>Set</span>{ex.load !== 'none' && <span>{ex.load === 'added' ? 'Added lb' : ex.perHand ? 'lb per hand' : 'lb'}</span>}<span>{unitName(entry.scheme)}{ex.per ? ` / ${ex.per}` : ''}</span><span>Done</span>
      </div>
      {entry.sets.map((_, i) => <SetRow key={i} entry={entry} i={i} active={active === i} onSave={p => save(i, p)} onToggle={() => toggle(i)} />)}
      {ex.barbell && load != null && <p className="mt-2 text-sm text-dim">{num(load)} lb is {platesText(load).replace(/^[A-Z]/, c => c.toLowerCase())}</p>}

      {sheet === 'swap' && (
        <Sheet title="Swap exercise" onClose={() => setSheet(null)}>
          <p className="mb-3 text-dim">Just for today. Each exercise keeps its own history.</p>
          <div className="grid gap-2">
            {slotOptions(slot, s.settings.equipment).filter(o => o !== own).map(o => {
              const to = build(o), e = exercise(to.exerciseId), ok = hasGear(e, s.settings.equipment)
              return <button key={o} className="btn !justify-between !py-3 text-left" onClick={() => swap(o)}><span>{e.name}{!ok && <span className="block text-sm font-normal text-dim">Not on your gym list</span>}</span><span className="shrink-0 text-amber">{weightText(e, to.target)}</span></button>
            })}
          </div>
        </Sheet>
      )}
      {sheet === 'pain' && (
        <Sheet title="Pain above 3/10?" onClose={() => setSheet(null)}>
          <p className="mb-4 text-dim">Stop this exercise for today. {alt ? `${exercise(alt).name} takes its place and comes up first next time.` : 'There is no pain-free swap for it, so it is left out today.'} It never counts as a failed session.</p>
          <div className="grid gap-2">
            {alt && <button className="btn btn-hot" onClick={() => swap(alt, true)}>Swap to {exercise(alt).name}</button>}
            <button className="btn" onClick={() => { void edit(e => { e.pain = true; e.sets = e.sets.filter(x => x.done) }); setSheet(null) }}>Stop it, no swap</button>
            <button className="btn" onClick={() => setSheet(null)}>Cancel</button>
          </div>
        </Sheet>
      )}
      {sheet === 'history' && (
        <Sheet title={ex.name} onClose={() => setSheet(null)}>
          {records.length ? <div className="divide">{[...records].reverse().slice(0, 20).map((r, k) => (
            <div key={k} className="row py-2.5"><span className="text-dim">{shortDate(r.date)}{r.scheme.deload ? ', deload' : ''}{r.pain ? ', pain' : ''}</span><span className="text-right font-medium">{doneSets(r.sets).map(x => (x.weight == null ? x.reps : `${num(x.weight)} × ${x.reps}`)).join(', ')}</span></div>
          ))}</div> : <p className="text-dim">Nothing logged yet. Your first session shows up here next time.</p>}
        </Sheet>
      )}
    </div>
  )
}

function RunCard({ session, run, onTimer }: { session: Session; run: RunLog; onTimer: () => void }) {
  const s = useStore()
  const set = (p: Partial<RunLog>) => void editSession(session.id, d => { if (d.run) Object.assign(d.run, p) })
  const def = run.plan.interval ? INTERVALS[run.plan.interval] : null
  const canCross = run.plan.type === 'easy'
  return (
    <div className="card">
      <h2 className="section !text-[1.7rem]">{run.cross ? 'Cross-training' : run.plan.label}</h2>
      {run.cross ? <>
        <p className="my-2 text-dim">20–25 minutes at an easy effort instead of the run. It counts as today’s session, and stays out of your pace and miles.</p>
        <Segmented label="Machine" options={CROSS_TRAINING.map(c => ({ id: c.id, name: c.name }))} value={run.cross.machine} onChange={m => set({ cross: { machine: m, minutes: run.cross!.minutes } })} />
        <label className="mt-3 block">Minutes<NumberField label="Cross-training minutes" placeholder="20–25" decimal={false} max={300} className="mt-1" value={run.cross.minutes} onChange={n => set({ cross: { machine: run.cross!.machine, minutes: n } })} /></label>
      </> : <>
        <RunGuide plan={run.plan} s={s} />
        {def && <button className="btn btn-hot mt-3 w-full" onClick={onTimer}><Timer size={18} /> Open the interval timer</button>}
        <div className="my-3"><Segmented label="Where" options={[{ id: 'treadmill', name: 'Treadmill' }, { id: 'outside', name: 'Outside' }]} value={run.where} onChange={where => set({ where })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <label>Miles{def ? ', all of it' : ''}<NumberField label="Miles" placeholder={run.plan.miles ? String(run.plan.miles) : 'total'} max={100} className="mt-1" value={run.miles} onChange={miles => set({ miles })} /></label>
          <div>Time<div className="mt-1"><TimeField label="Run time" seconds={run.seconds} onChange={seconds => set({ seconds })} /></div></div>
        </div>
        {def && <label className="mt-3 block">Rounds finished, out of {def.rounds}<NumberField label="Rounds finished" placeholder={String(def.rounds)} decimal={false} max={def.rounds} className="mt-1" value={run.rounds} onChange={rounds => set({ rounds })} /></label>}
      </>}
      <div className="mt-3">How it felt<div className="mt-1"><Segmented label="How it felt" options={[{ id: 'easy', name: 'Easy' }, { id: 'okay', name: 'Okay' }, { id: 'hard', name: 'Hard' }]} value={run.feel} onChange={feel => set({ feel })} /></div></div>
      {canCross && <button className="mt-3 min-h-11 text-left text-blue underline underline-offset-4" onClick={() => set({ cross: run.cross ? null : { machine: (CROSS_TRAINING.find(c => s.settings.equipment.includes(c.id)) ?? CROSS_TRAINING[0]).id, minutes: null } })}>{run.cross ? 'Go back to the run' : 'Cross-train instead'}</button>}
    </div>
  )
}

export function Log({ id }: { id: ISODate }) {
  const s = useStore()
  useWakeLock()
  const session = s.sessions.find(x => x.id === id)
  const [rest, setRest] = useState<Rest | null>(null)
  const [timer, setTimer] = useState<'run' | string | null>(null)
  const [ask, setAsk] = useState<'finish' | 'menu' | 'delete' | null>(null)
  const missing = !session
  useEffect(() => { if (missing) go('train', { replace: true }) }, [missing])
  if (!session) return null

  const sets = session.entries.filter(e => !e.pain).flatMap(e => e.sets)
  const done = sets.filter(x => x.done).length + (runDone(session.run) ? 1 : 0)
  const total = sets.length + (session.run ? 1 : 0)
  const now = nextSet(session.entries)
  const onRest = (all: Entry[], entry: Entry) => {
    const n = nextSet(all)
    if (!n || session.finishedAt) return setRest(null)
    const sec = restAfter(entry, all)
    setRest({ endsAt: Date.now() + sec * 1000, total: sec, next: `${exercise(n.entry.exerciseId).name}, set ${n.i + 1}` })
  }
  const finish = async () => {
    await editSession(id, d => { d.finishedAt ??= Date.now() })
    go(`done/${id}`, { replace: true })
  }
  const timed = timer && timer !== 'run' ? session.entries.find(e => e.id === timer) : null
  const def = session.run?.plan.interval ? INTERVALS[session.run.plan.interval] : null
  const firstMain = session.entries.find(e => e.scheme.main && !e.pain)

  return (
    <main className="page !pb-[calc(env(safe-area-inset-bottom)+15rem)]">
      <div className="row sticky top-0 z-10 -mx-4 mb-4 bg-ink/95 px-4 pb-2 pt-[env(safe-area-inset-top)]">
        <button className="chip !px-2.5" aria-label="Close. Your log is saved" onClick={() => go('train')}><X size={22} /></button>
        <div className="text-center"><div className="font-semibold">{DAYS[session.kind].name}</div><div className="text-sm text-dim">{session.performedOn === id ? shortDate(id) : `Done ${shortDate(session.performedOn)}`}</div></div>
        <button className="chip !px-2.5" aria-label="Workout options" onClick={() => setAsk('menu')}><Ellipsis size={22} /></button>
      </div>

      <div className="grid gap-5">
        {session.run && <RunCard session={session} run={session.run} onTimer={() => setTimer('run')} />}
        {groupPairs(session.entries, e => SLOTS[e.slotId]).map(g => (
          <section key={g[0].id} className="grid gap-2">
            {new Set(g.map(e => e.slotId)).size > 1 && <div className="flex items-center gap-1.5 text-sm font-medium text-blue"><Link2 size={16} /> Pair. One set of each, then rest.</div>}
            {g.map(e => <ExerciseCard key={e.id} entry={e} session={session} active={now?.entry.id === e.id ? now.i : null} onRest={onRest} onTimer={() => setTimer(e.id)} showWarm={e.id === firstMain?.id && !e.sets.some(x => x.done)} />)}
          </section>
        ))}
      </div>

      <div className="dock"><div>
        {rest && <RestBar rest={rest} onChange={setRest} />}
        <div className="mb-2.5 flex items-center gap-3"><div className="flex-1"><Heat value={total ? done / total : 0} label="Workout progress" /></div><span className="text-sm text-dim">{done} of {total}</span></div>
        <button className="btn btn-hot btn-main" onClick={() => (done < total && !session.finishedAt ? setAsk('finish') : void finish())}>{session.finishedAt ? 'Save changes' : 'Finish workout'}</button>
      </div></div>

      {timer === 'run' && def && <IntervalTimer name={def.label} {...def} workLabel={def.effort === 'fast' ? 'Fast' : 'Hard'} restLabel="Jog" onClose={() => setTimer(null)} onRound={n => void editSession(id, d => { if (d.run) d.run.rounds = n })} />}
      {timed && <IntervalTimer name={exercise(timed.exerciseId).name} {...ROPES} workLabel="Go" restLabel="Rest" onClose={() => setTimer(null)} onRound={n => void editSession(id, d => { const e = d.entries.find(x => x.id === timed.id); if (e?.sets[0]) e.sets[0] = { ...e.sets[0], reps: n, done: n >= e.scheme.lo } })} />}

      {ask === 'finish' && <Confirm title={done ? 'Finish early?' : 'Nothing logged yet'} yes="Finish workout" no="Keep going" onYes={() => void finish()} onClose={() => setAsk(null)}
        body={done ? `${total - done} of ${total} are not checked off. Skipped sets never count against you.` : 'This marks the day as done with nothing in the log. You can reopen it later.'} />}
      {ask === 'menu' && (
        <Sheet title="Workout options" onClose={() => setAsk(null)}>
          <label className="mb-4 block">Done on<input type="date" className="field mt-1" value={session.performedOn} max={s.today} onChange={e => e.target.value && void editSession(id, d => { d.performedOn = e.target.value })} /></label>
          <button className="btn w-full text-bad" onClick={() => setAsk('delete')}>Delete this workout</button>
        </Sheet>
      )}
      {ask === 'delete' && <Confirm title="Delete this workout?" danger yes="Delete it" no="Keep it" body="Every set logged here is erased and the next weights are worked out without it. This can’t be undone." onClose={() => setAsk(null)} onYes={() => { void db.sessions.delete(id); go('train', { replace: true }) }} />}
    </main>
  )
}
