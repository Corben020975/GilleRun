import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Haptics, NotificationType } from '@capacitor/haptics'
import { useEffect, useState } from 'react'
import type { Session, SessionLog } from '../types/session'
import { formatMs } from '../lib/format'
import { sendLogToFuel } from '../lib/fuel'
import { sessionText } from '../lib/describe'
import { addSessionToLibrary, pushLogToNotion } from '../lib/notion'
import { getSettings, libraryConfigured, notionConfigured } from '../lib/settings'
import { exportLogForCoach, updateLog } from '../lib/storage'

/** Écran de fin : ressenti + note, enregistrement (et envoi Notion si configuré) */
export function Afterglow({
  session,
  log,
  ghostDeltaMs,
  records = [],
  onHome,
}: {
  session: Session
  log: SessionLog
  ghostDeltaMs: number | null
  records?: string[]
  onHome: () => void
}) {
  const [rpe, setRpe] = useState<number | null>(log.rpe ?? null)
  const [note, setNote] = useState(log.note ?? '')
  const [saving, setSaving] = useState(false)
  const [savedLog, setSavedLog] = useState<SessionLog | null>(null)
  const [status, setStatus] = useState('')
  // Photo jointe au résumé : aperçu (data URL) + fichier en cache pour le partage
  const [photo, setPhoto] = useState<{ preview: string; uri: string } | null>(null)
  const drops = log.blockLogs.filter((b) => b.dropped).length

  // Record battu : vibration de réussite
  useEffect(() => {
    if (records.length) void Haptics.notification({ type: NotificationType.Success }).catch(() => undefined)
  }, [records.length])

  async function save() {
    setSaving(true)
    let next: SessionLog = { ...log, rpe: rpe ?? undefined, note: note.trim() || undefined }
    updateLog(next)
    if (notionConfigured()) {
      try {
        next = { ...next, notionPageId: await pushLogToNotion(next, session) }
        updateLog(next)
        setStatus('Enregistré et envoyé dans Notion ✓')
      } catch (e) {
        setStatus(`Enregistré. Notion : ${e instanceof Error ? e.message : 'erreur'} (renvoi possible depuis l’historique)`)
      }
    } else {
      setStatus('Enregistré ✓')
    }
    setSavedLog(next)
    setSaving(false)
  }

  async function addPhoto() {
    try {
      const p = await Camera.getPhoto({
        source: CameraSource.Prompt,
        resultType: CameraResultType.Base64,
        quality: 80,
        width: 1600,
        promptLabelHeader: 'Photo pour Coach 51',
        promptLabelPhoto: 'Choisir dans la galerie',
        promptLabelPicture: 'Prendre une photo',
        promptLabelCancel: 'Annuler',
      })
      if (!p.base64String) return
      const ext = p.format || 'jpeg'
      // Écrit dans le cache : seul dossier partageable par défaut via Share
      const file = await Filesystem.writeFile({
        path: `coach-${Date.now()}.${ext}`,
        data: p.base64String,
        directory: Directory.Cache,
      })
      setPhoto({ preview: `data:image/${ext};base64,${p.base64String}`, uri: file.uri })
    } catch {
      // annulation par l'utilisateur : rien à faire
    }
  }

  async function shareForCoach() {
    const text = exportLogForCoach(savedLog ?? { ...log, rpe: rpe ?? undefined, note })
    try {
      await Share.share({
        title: `Arena 51 — ${session.title}`,
        text,
        dialogTitle: 'Envoyer à Coach 51',
        ...(photo ? { files: [photo.uri] } : {}),
      })
    } catch {
      await navigator.clipboard.writeText(text)
      setStatus('Copié')
    }
  }

  const [inLibrary, setInLibrary] = useState(false)
  const canLibrary = libraryConfigured() && Boolean(getSettings().notionToken.trim())

  async function addToLibrary() {
    try {
      await addSessionToLibrary(session, sessionText(session))
      setInLibrary(true)
      setStatus('Ajoutée à ta Training base')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Ajout impossible')
    }
  }

  async function sendToFuel() {
    const current = savedLog ?? { ...log, rpe: rpe ?? undefined, note: note.trim() || undefined }
    try {
      await sendLogToFuel(current)
    } catch (e) {
      setStatus(e instanceof Error && e.message === 'fuel_absent' ? 'Fuel 51 n’est pas installée sur ce téléphone' : 'Impossible d’ouvrir Fuel 51')
    }
  }

  return (
    <div className="afterglow">
      <div className="afterglow-card">
        <div className="phase-label">Séance terminée</div>
        <h2>BIEN JOUÉ</h2>
        <p style={{ color: 'var(--text-dim)', margin: 0 }}>{session.title}</p>
        {records.length > 0 && (
          <div className="records">
            <div className="records-title">{records.length > 1 ? 'Nouveaux records' : 'Nouveau record'}</div>
            {records.map((r) => (
              <div key={r} className="record-line">
                {r}
              </div>
            ))}
          </div>
        )}
        <div className="stat-grid">
          <div className="stat">
            <div className="val">{formatMs(log.totalMs)}</div>
            <div className="lbl">Temps</div>
          </div>
          {log.amrapRounds != null ? (
            <div className="stat">
              <div className="val">{log.amrapRounds}</div>
              <div className="lbl">Tours</div>
            </div>
          ) : (
            <div className="stat">
              <div className="val">{drops}</div>
              <div className="lbl">Allégés</div>
            </div>
          )}
          <div className="stat">
            <div className="val">
              {ghostDeltaMs == null
                ? '—'
                : ghostDeltaMs < 0
                  ? `−${formatMs(Math.abs(ghostDeltaMs))}`
                  : ghostDeltaMs === 0
                    ? 'Record'
                    : `+${formatMs(ghostDeltaMs)}`}
            </div>
            <div className="lbl">vs record</div>
          </div>
        </div>
      </div>

      <p className="section-label">Ressenti — 1 facile · 10 à fond</p>
      <div className="rpe-row">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" className={rpe === n ? 'active' : ''} onClick={() => setRpe(n)}>
            {n}
          </button>
        ))}
      </div>

      <label className="field" style={{ marginTop: 14 }}>
        <span>Note (facultatif)</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Douleur, forme, ce qui a coincé…"
        />
      </label>

      <div className="actions-row" style={{ flexDirection: 'column' }}>
        {!savedLog ? (
          <button type="button" className="btn btn-primary btn-block btn-xl" disabled={saving} onClick={() => void save()}>
            {saving ? 'Enregistrement…' : notionConfigured() ? 'Enregistrer (+ Notion)' : 'Enregistrer'}
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-block btn-xl" onClick={onHome}>
            Retour aux séances
          </button>
        )}
        {status && <p className="hint">{status}</p>}
        <button type="button" className="btn btn-ghost btn-block" onClick={() => void sendToFuel()}>
          Envoyer à Fuel 51
        </button>
        {Capacitor.isNativePlatform() && (
          photo ? (
            <div className="coach-photo">
              <img src={photo.preview} alt="Photo jointe" />
              <button type="button" className="btn btn-ghost" onClick={() => setPhoto(null)}>
                Retirer la photo
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-ghost btn-block" onClick={() => void addPhoto()}>
              Ajouter une photo pour Coach 51
            </button>
          )
        )}
        <button type="button" className="btn btn-ghost btn-block" onClick={() => void shareForCoach()}>
          {photo ? 'Envoyer le résumé et la photo à Coach 51' : 'Envoyer le résumé à Coach 51'}
        </button>
        {canLibrary && session.source !== 'Demo' && (
          <button type="button" className="btn btn-ghost btn-block" disabled={inLibrary} onClick={() => void addToLibrary()}>
            {inLibrary ? 'Dans ta Training base' : 'Ajouter à ma Training base'}
          </button>
        )}
        {!savedLog && (
          <button type="button" className="btn btn-ghost btn-block" onClick={onHome}>
            Quitter sans ressenti
          </button>
        )}
      </div>
    </div>
  )
}
