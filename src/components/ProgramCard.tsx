import { useState } from 'react'
import { deleteProgram, generateProgram, getProgram, nextProgramSession, programProgress } from '../lib/program'
import { getSettings } from '../lib/settings'
import type { Session } from '../types/session'

/** Carte d'accueil : créer un programme Claude, puis enchaîner ses séances dans l'ordre */
export function ProgramCard({ onStart }: { onStart: (s: Session) => void }) {
  const [, refresh] = useState(0)
  const [form, setForm] = useState(false)
  const [goal, setGoal] = useState('')
  const [weeks, setWeeks] = useState(4)
  const [perWeek, setPerWeek] = useState(() => getSettings().weekGoal)
  const [minutes, setMinutes] = useState(30)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const program = getProgram()
  const next = nextProgramSession(program)
  const progress = programProgress(program)

  async function create() {
    setBusy(true)
    setError(null)
    try {
      await generateProgram(goal.trim(), weeks, perWeek, minutes)
      setForm(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Création impossible.')
    } finally {
      setBusy(false)
    }
  }

  if (program) {
    return (
      <div className="panel program">
        <div className="program-top">
          <p className="section-label" style={{ margin: 0 }}>
            Programme · {program.title}
          </p>
          <span className="program-count">
            {progress.done}/{progress.total}
          </span>
        </div>
        <div className="week-goal-bar" aria-hidden="true">
          {program.weeks.map((w, i) => {
            const doneInWeek = w.sessions.filter((s) => program.done.includes(s.id)).length
            return <span key={i} className={doneInWeek === w.sessions.length ? 'on' : doneInWeek ? 'half' : ''} />
          })}
        </div>
        {next ? (
          <>
            <p className="program-next">
              Semaine {next.week} · séance {next.index}/{next.perWeek} · {next.focus}
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => onStart(next.session)}>
              {next.session.title} · {next.session.durationMin} min
            </button>
          </>
        ) : (
          <p className="program-next">Programme terminé. Bravo.</p>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-block program-delete"
          onClick={() => {
            if (confirm(next ? 'Arrêter ce programme ?' : 'Effacer ce programme ?')) {
              deleteProgram()
              refresh((n) => n + 1)
            }
          }}
        >
          {next ? 'Arrêter le programme' : 'Effacer'}
        </button>
      </div>
    )
  }

  if (!form) {
    return (
      <button type="button" className="btn btn-block program-open" onClick={() => setForm(true)}>
        Créer un programme sur plusieurs semaines
      </button>
    )
  }

  const chips = (values: number[], current: number, set: (n: number) => void, unit = '') =>
    values.map((v) => (
      <button key={v} type="button" className={`chip${current === v ? ' chip-on' : ''}`} onClick={() => set(v)}>
        {v}
        {unit}
      </button>
    ))

  return (
    <div className="panel program">
      <p className="section-label" style={{ marginTop: 0 }}>
        Nouveau programme
      </p>
      <label className="field">
        <span>Objectif</span>
        <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex. plus de force au swing, perdre 3 kg" />
      </label>
      <p className="hint">Semaines</p>
      <div className="chips">{chips([3, 4, 6, 8], weeks, setWeeks)}</div>
      <p className="hint">Séances par semaine</p>
      <div className="chips">{chips([2, 3, 4, 5], perWeek, setPerWeek)}</div>
      <p className="hint">Durée</p>
      <div className="chips">{chips([20, 30, 40, 50], minutes, setMinutes, ' min')}</div>
      <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void create()}>
        {busy ? 'Claude prépare le programme… (1 à 3 min)' : 'Créer le programme'}
      </button>
      {error && <p className="error-text">{error}</p>}
      {!busy && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setForm(false)}>
          Annuler
        </button>
      )}
    </div>
  )
}
