import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useMemo, useState } from 'react'
import { autoBackup } from './lib/backup'
import { autoSyncNotion } from './lib/autosync'
import { newRecords } from './lib/records'
import { scheduleReminder } from './lib/reminders'
import { updateWidget } from './lib/widget'
import { markProgramDone } from './lib/program'
import { applyKeys, keysFromUrl, tail } from './lib/keyshare'
import { Onboarding, needsOnboarding } from './components/Onboarding'
import { generateSession } from './lib/claude'
import { dailyRequest, readFuelLink } from './lib/daily'
import { checkUpdate, type UpdateInfo } from './lib/update'
import { Afterglow } from './components/Afterglow'
import { History } from './components/History'
import { SettingsScreen } from './components/SettingsScreen'
import { ImportPanel } from './components/ImportPanel'
import { Inbox } from './components/Inbox'
import { Player } from './components/Player'
import {
  addSessionToInbox,
  clearActivePlayer,
  getActivePlayer,
  getGhost,
  getInbox,
  getLastGhost,
  getLogs,
  removeSessionFromInbox,
  saveGhostsFromRun,
  saveLog,
} from './lib/storage'
import type { PersistedPlayerState } from './lib/sessionClock'
import { exercisesDone } from './lib/progress'
import type { GhostSplit, Session, SessionLog } from './types/session'

type Screen =
  | { name: 'inbox' }
  | { name: 'import' }
  | { name: 'history' }
  | { name: 'settings'; back: 'inbox' | 'import' }
  | { name: 'player'; session: Session; resume?: PersistedPlayerState | null }
  | { name: 'afterglow'; session: Session; log: SessionLog; ghostDeltaMs: number | null; records: string[] }

export default function App() {
  const [sessions, setSessions] = useState<Session[]>(() => getInbox())
  const [activePlayer, setActivePlayer] = useState<PersistedPlayerState | null>(() => getActivePlayer())
  const [screen, setScreen] = useState<Screen>({ name: 'inbox' })
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [onboarding, setOnboarding] = useState(needsOnboarding)
  const [daily, setDaily] = useState<{ busy: boolean; error: string | null; fuelTick: number }>({
    busy: false,
    error: null,
    fuelTick: 0,
  })

  // Démarrage : sauvegarde du jour, mise à jour disponible, lien envoyé par Fuel 51
  useEffect(() => {
    const refresh = () => {
      void autoBackup()
      void autoSyncNotion()
      void scheduleReminder()
      void updateWidget()
    }
    refresh()
    void checkUpdate('arena', __BUILD__).then(setUpdate)
    if (!Capacitor.isNativePlatform()) return
    const onLink = (url: string | undefined) => {
      // Clés envoyées par Fuel 51 : enregistrées seulement après confirmation
      const keys = keysFromUrl(url)
      if (keys) {
        const parts = [keys.claude && `clé Claude ${tail(keys.claude)}`, keys.notion && `jeton Notion ${tail(keys.notion)}`].filter(Boolean)
        if (confirm(`Fuel 51 propose d'enregistrer : ${parts.join(' et ')}. Accepter ?`)) applyKeys(keys)
        return
      }
      if (readFuelLink(url)) {
        setDaily((d) => ({ ...d, fuelTick: d.fuelTick + 1 }))
        setScreen((cur) => (cur.name === 'player' ? cur : { name: 'inbox' }))
      }
    }
    void CapApp.getLaunchUrl().then((l) => onLink(l?.url))
    const opened = CapApp.addListener('appUrlOpen', ({ url }) => onLink(url))
    const resumed = CapApp.addListener('resume', refresh)
    return () => {
      void opened.then((h) => h.remove())
      void resumed.then((h) => h.remove())
    }
  }, [])

  async function dailySession() {
    setDaily((d) => ({ ...d, busy: true, error: null }))
    try {
      const session = await generateSession(dailyRequest())
      setDaily((d) => ({ ...d, busy: false }))
      handleImported(session)
    } catch (e) {
      setDaily((d) => ({ ...d, busy: false, error: e instanceof Error ? e.message : 'Génération impossible.' }))
    }
  }

  const ghosts = useMemo(() => {
    const map: Record<string, GhostSplit | null> = {}
    for (const s of sessions) map[s.id] = getGhost(s.id)
    return map
  }, [sessions, screen])

  const lastGhosts = useMemo(() => {
    const map: Record<string, GhostSplit | null> = {}
    for (const s of sessions) map[s.id] = getLastGhost(s.id)
    return map
  }, [sessions, screen])

  function refreshInbox() {
    setSessions(getInbox())
    setActivePlayer(getActivePlayer())
  }

  function openSession(session: Session) {
    setScreen({ name: 'player', session, resume: null })
  }

  function resumeActive() {
    const snap = getActivePlayer()
    if (!snap) return
    const session = getInbox().find((s) => s.id === snap.sessionId)
    if (!session) {
      clearActivePlayer()
      refreshInbox()
      return
    }
    setScreen({ name: 'player', session, resume: snap })
  }

  function handleImported(session: Session) {
    addSessionToInbox(session)
    refreshInbox()
    setScreen({ name: 'player', session, resume: null })
  }

  function handleFinish(
    session: Session,
    payload: {
      totalMs: number
      blockLogs: SessionLog['blockLogs']
      blockDurationsMs: number[]
      amrapRounds?: number
      session?: Session
    },
  ) {
    // Séance telle que réellement faite (exos modifiés pendant la séance)
    if (payload.session) session = payload.session
    const prevBest = getGhost(session.id)
    const complete = payload.blockLogs.every((b) => !b.dropped)
    const log: SessionLog = {
      sessionId: session.id,
      sessionTitle: session.title,
      modality: session.modality,
      startedAt: new Date(Date.now() - payload.totalMs).toISOString(),
      finishedAt: new Date().toISOString(),
      totalMs: payload.totalMs,
      blockLogs: payload.blockLogs,
      amrapRounds: payload.amrapRounds,
      exercises: exercisesDone(session, payload.blockLogs),
    }
    const records = newRecords(log.exercises ?? [], getLogs(), getInbox())
    saveLog(log)
    markProgramDone(session.id)
    void scheduleReminder()
    void updateWidget()
    saveGhostsFromRun(
      {
        sessionId: session.id,
        sessionTitle: session.title,
        blockDurationsMs: payload.blockDurationsMs,
        totalMs: payload.totalMs,
        finishedAt: log.finishedAt,
      },
      complete,
    )
    clearActivePlayer()
    setActivePlayer(null)
    const newBest = getGhost(session.id)
    const ghostDeltaMs = prevBest && newBest ? newBest.totalMs - prevBest.totalMs : null
    setScreen({ name: 'afterglow', session, log, ghostDeltaMs, records })
  }

  if (onboarding)
    return (
      <div className="app-shell">
        <Onboarding onDone={() => setOnboarding(false)} />
      </div>
    )

  return (
    <div className="app-shell screen-enter" key={screen.name}>
      {screen.name === 'inbox' && (
        <Inbox
          sessions={sessions}
          ghosts={ghosts}
          lastGhosts={lastGhosts}
          activePlayer={activePlayer}
          update={update}
          daily={daily}
          onDaily={() => void dailySession()}
          onOpen={openSession}
          onResume={resumeActive}
          onImport={() => setScreen({ name: 'import' })}
          onHistory={() => setScreen({ name: 'history' })}
          onSettings={() => setScreen({ name: 'settings', back: 'inbox' })}
          onStartProgram={handleImported}
          onDelete={(id) => {
            removeSessionFromInbox(id)
            refreshInbox()
          }}
        />
      )}
      {screen.name === 'import' && (
        <ImportPanel
          onBack={() => setScreen({ name: 'inbox' })}
          onImported={handleImported}
          onSettings={() => setScreen({ name: 'settings', back: 'import' })}
        />
      )}
      {screen.name === 'history' && <History onBack={() => setScreen({ name: 'inbox' })} />}
      {screen.name === 'settings' && <SettingsScreen onBack={() => setScreen(screen.back === 'import' ? { name: 'import' } : { name: 'inbox' })} />}
      {screen.name === 'player' && (
        <Player
          session={screen.session}
          ghost={getGhost(screen.session.id)}
          lastGhost={getLastGhost(screen.session.id)}
          resumeState={screen.resume ?? undefined}
          onAbort={() => {
            setActivePlayer(getActivePlayer())
            setScreen({ name: 'inbox' })
          }}
          onFinish={(payload) => handleFinish(screen.session, payload)}
        />
      )}
      {screen.name === 'afterglow' && (
        <Afterglow
          session={screen.session}
          log={screen.log}
          ghostDeltaMs={screen.ghostDeltaMs}
          records={screen.records}
          onHome={() => {
            refreshInbox()
            setScreen({ name: 'inbox' })
          }}
        />
      )}
    </div>
  )
}
