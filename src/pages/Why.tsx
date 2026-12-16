import { E1RM_NOTE, HOW_WEIGHTS_MOVE, WHY } from '../data/why'

export const Why = () => (
  <main className="page">
    <h1 className="title mb-5">Why it works</h1>
    <div className="grid gap-6">
      {WHY.map(w => <section key={w.title}><h2 className="section">{w.title}</h2><p className="mt-1.5 text-[1.05rem]">{w.body}</p></section>)}
    </div>
    <h2 className="title mb-2 mt-10">How the weights move</h2>
    <p className="mb-2 text-dim">The app works out every weight from what you log. Change any number, in any session, and it recalculates.</p>
    <dl className="divide">
      {HOW_WEIGHTS_MOVE.map(h => <div key={h.when} className="py-3"><dt className="font-semibold">{h.when}</dt><dd className="mt-0.5 text-dim">{h.then}</dd></div>)}
    </dl>
    <p className="mt-4">{E1RM_NOTE}</p>
  </main>
)
