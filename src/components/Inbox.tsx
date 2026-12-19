import { useState } from 'react'
import type { GhostSplit, Session } from '../types/session'
import type { PersistedPlayerState } from '../lib/sessionClock'
import { formatMs } from '../lib/format'
import { shortSummary } from '../lib/describe'
import { Browser } from '@capacitor/browser'
import { fuelToday, recoveryLine } from '../lib/daily'
import { getSettings } from '../lib/settings'
import { sessionsThisWeek, weekStreak } from '../lib/records'
import { ProgramCard } from './ProgramCard'
import { getLogs } from '../lib/storage'
import type { UpdateInfo } from '../lib/update'

export function Inbox({
  sessions,
  ghosts,
  lastGhosts,
  activePlayer,
  update,
  daily,
  onDaily,
  onOpen,
  onResume,
  onImport,
  onDelete,
  onHistory,
  onSettings,
  onStartProgram,
}: {
  sessions: Session[]
  ghosts: Record<string, GhostSplit | null>
  lastGhosts: Record<string, GhostSplit | null>
  activePlayer: PersistedPlayerState | null
  update: UpdateInfo | null
  daily: { busy: boolean; error: string | null }
  onDaily: () => void
  onOpen: (s: Session) => void
  onResume: () => void
  onImport: () => void
  onDelete: (id: string) => void
  onHistory: () => void
  onSettings: () => void
  onStartProgram: (s: Session) => void
}) {
  const hasKey = Boolean(getSettings().claudeKey.trim())
  const fuel = fuelToday()
  const streak = weekStreak(getLogs())
  const weekDone = sessionsThisWeek(getLogs())
  const weekGoal = getSettings().weekGoal
  const resumeSession = activePlayer
    ? sessions.find((s) => s.id === activePlayer.sessionId)
    : null
  // Les boutons de suppression ne sont affichés qu'en mode « Gérer »
  // pour éviter les appuis accidentels sur la liste.
  const [manage, setManage] = useState(false)

  return (
    <div>
      <div className="brand-row">
        <div className="brand-mark">
          <img src="/icon.png" alt="Arena 51" />
        </div>
        <div className="brand-text">
          <h1>ARENA 51</h1>
        </div>
        <div className="top-nav">
          <button type="button" className="btn btn-ghost" onClick={onHistory}>
            Historique
          </button>
          <button type="button" className="btn btn-ghost" onClick={onSettings} aria-label="Réglages">
            ⚙
          </button>
        </div>
      </div>

      {update && (
        <button type="button" className="update-banner" onClick={() => void Browser.open({ url: update.url })}>
          Nouvelle version d’Arena 51 disponible · Installer
        </button>
      )}

      {resumeSession && activePlayer && (
        <button type="button" className="btn btn-primary btn-block btn-xl" style={{ marginBottom: 16 }} onClick={onResume}>
          Reprendre · {resumeSession.title} · {formatMs(activePlayer.sessionElapsedMs)}
        </button>
      )}

      {hasKey && (
        <div className="panel daily">
          <p className="section-label" style={{ marginTop: 0 }}>
            Séance du jour
          </p>
          <p className="hint" style={{ marginTop: 0 }}>
            {recoveryLine()}
            {fuel
              ? ` Fuel 51 : ${fuel.kcal}${fuel.goal ? ` / ${fuel.goal}` : ''} kcal${fuel.prot != null ? `, ${fuel.prot} g de protéines` : ''}.`
              : ''}
          </p>
          <button type="button" className="btn btn-block" disabled={daily.busy} onClick={onDaily}>
            {daily.busy ? 'Claude prépare ta séance…' : 'Proposer ma séance du jour'}
          </button>
          {daily.error && <p className="error-text">{daily.error}</p>}
        </div>
      )}

      {hasKey && <ProgramCard onStart={onStartProgram} />}

      <div className="actions-row">
        <button type="button" className="btn btn-block" onClick={onImport}>
          + Nouvelle séance
        </button>
      </div>

      <div className="week-goal">
        <div className="week-goal-top">
          <span>
            <strong>{weekDone}</strong> / {weekGoal} séances cette semaine
          </span>
          {weekDone >= weekGoal && <span className="week-goal-ok">Objectif atteint</span>}
        </div>
        <div className="week-goal-bar" aria-hidden="true">
          {Array.from({ length: weekGoal }, (_, i) => (
            <span key={i} className={i < weekDone ? 'on' : ''} />
          ))}
        </div>
      </div>

      {streak > 1 && (
        <p className="streak">
          <strong>{streak}</strong> semaines d’affilée avec au moins une séance
        </p>
      )}

      <div className="section-head">
        <p className="section-label" style={{ margin: 0 }}>
          Mes séances
        </p>
        {sessions.length > 0 && (
          <button
            type="button"
            className={`btn btn-ghost btn-sm${manage ? ' chip-on' : ''}`}
            onClick={() => setManage((m) => !m)}
            aria-pressed={manage}
          >
            {manage ? 'Terminé' : 'Gérer'}
          </button>
        )}
      </div>
      <div className="session-list">
        {sessions.map((s) => {
          const ghost = ghosts[s.id]
          const last = lastGhosts[s.id]
          return (
            <div key={s.id} className="session-card-wrap">
              <button type="button" className="session-card" onClick={() => onOpen(s)}>
                <div className="session-card-top">
                  <h3>{s.title}</h3>
                  <span className="modality-pill">{s.modality}</span>
                </div>
                <div className="session-meta">
                  <span>{s.durationMin} min</span>
                  <span>{shortSummary(s)}</span>
                  {s.source === 'Claude' && <span>Claude</span>}
                  {ghost && <span className="ghost-badge">Record {formatMs(ghost.totalMs)}</span>}
                  {last && last.finishedAt !== ghost?.finishedAt && <span>Dernière {formatMs(last.totalMs)}</span>}
                </div>
              </button>
              {manage && (
                <button
                  type="button"
                  className="btn btn-ghost session-delete"
                  title="Supprimer"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (confirm(`Supprimer « ${s.title} » ?`)) onDelete(s.id)
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          )
        })}
        {sessions.length === 0 && (
          <div className="empty-state">
            <strong>Aucune séance pour l’instant</strong>
            Crée-en une avec « + Nouvelle séance » : en une phrase, depuis une photo ou ta Training base.
          </div>
        )}
      </div>
    </div>
  )
}
