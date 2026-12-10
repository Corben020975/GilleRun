import { Capacitor } from '@capacitor/core'
import { useRef, useState } from 'react'
import { importAll, lastBackupAt, writeBackup } from '../lib/backup'
import { reminderOn, setReminder } from '../lib/reminders'
import { DEFAULT_PROFILE, getSettings, saveSettings } from '../lib/settings'

import { notionPageId } from '../lib/notion'

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [s, setS] = useState(getSettings)
  const [saved, setSaved] = useState(false)

  function set<K extends keyof typeof s>(k: K, v: (typeof s)[K]) {
    setS((prev) => ({ ...prev, [k]: v }))
    setSaved(false)
  }

  function save() {
    // Nouvelle Training base → on vide le cache local
    if (s.libraryUrl !== getSettings().libraryUrl) localStorage.removeItem('arena51.library')
    // Nouvelle page Notion → on oublie l'ancienne base
    const pageChanged = s.notionPage !== getSettings().notionPage
    saveSettings({ ...s, notionDbId: pageChanged ? '' : s.notionDbId })
    setSaved(true)
  }

  const pageOk = !s.notionPage || notionPageId(s.notionPage) != null

  return (
    <div>
      <div className="player-header" style={{ marginBottom: 18 }}>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Séances
        </button>
      </div>
      <h1 className="screen-title">Réglages</h1>

      <p className="section-label">Claude — générer des séances</p>
      <div className="panel">
        <label className="field">
          <span>Clé API Claude</span>
          <input
            type="password"
            value={s.claudeKey}
            onChange={(e) => set('claudeKey', e.target.value)}
            placeholder="sk-ant-…"
            autoComplete="off"
          />
        </label>
        <p className="hint">À créer sur console.anthropic.com › API Keys. Chaque séance générée coûte quelques centimes.</p>
        <label className="field">
          <span>Ton profil (envoyé à Claude)</span>
          <textarea value={s.profile} onChange={(e) => set('profile', e.target.value)} rows={4} />
        </label>
        <button type="button" className="btn btn-ghost" onClick={() => set('profile', DEFAULT_PROFILE)}>
          Profil par défaut
        </button>
      </div>

      <p className="section-label">Notion — historique</p>
      <div className="panel">
        <label className="field">
          <span>Jeton d’intégration Notion</span>
          <input
            type="password"
            value={s.notionToken}
            onChange={(e) => set('notionToken', e.target.value)}
            placeholder="ntn_…"
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span>Lien de ta base Notion (ou d’une page)</span>
          <input
            value={s.notionPage}
            onChange={(e) => set('notionPage', e.target.value)}
            placeholder="https://www.notion.so/…"
          />
        </label>
        {!pageOk && <p className="error-text">Ce lien ne ressemble pas à un lien Notion.</p>}
        <label className="field">
          <span>Lien de ta Training base (entraînements favoris)</span>
          <input
            value={s.libraryUrl}
            onChange={(e) => set('libraryUrl', e.target.value)}
            placeholder="https://www.notion.so/…"
          />
        </label>
        <ol className="hint steps">
          <li>notion.so/my-integrations › Nouvelle intégration › copie le jeton.</li>
          <li>Dans Notion, ouvre ta base de séances › ••• › Connexions › ajoute l’intégration.</li>
          <li>Colle ici le lien de la base. L’app y ajoute chaque séance terminée et Claude lit les dernières avant de générer.</li>
          <li>Pas encore de base ? Mets le lien d’une page : l’app y crée une base « Séances ».</li>
        </ol>
      </div>

      <p className="section-label">Fuel 51</p>
      <div className="panel">
        <label className="field">
          <span>Adresse de Fuel 51</span>
          <input
            value={s.fuelUrl}
            onChange={(e) => set('fuelUrl', e.target.value)}
            placeholder="App Fuel 51 du téléphone"
            inputMode="url"
            autoComplete="off"
          />
        </label>
        <p className="hint">
          Le bouton « Envoyer à Fuel 51 » ouvre l’app Fuel 51 du téléphone. Laisse vide, sauf pour envoyer vers un site.
        </p>
      </div>

      <button type="button" className="btn btn-primary btn-block btn-xl" onClick={save}>
        {saved ? 'Enregistré ✓' : 'Enregistrer'}
      </button>
      <p className="hint">Les clés restent sur ce téléphone.</p>

      {Capacitor.isNativePlatform() && <ReminderPanel />}

      <p className="section-label">Sauvegarde</p>
      <BackupPanel />
    </div>
  )
}

function BackupPanel() {
  const [status, setStatus] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const last = lastBackupAt()

  async function saveNow() {
    try {
      setStatus(`Sauvegardé dans ${await writeBackup()}`)
    } catch {
      setStatus('Sauvegarde impossible sur ce téléphone')
    }
  }

  function restore(json: string) {
    if (!confirm('Remplacer séances, historique et réglages par cette sauvegarde ?')) return
    try {
      importAll(json)
      window.location.reload()
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Sauvegarde illisible')
    }
  }

  return (
    <div className="panel">
      <p className="hint" style={{ marginTop: 0 }}>
        Une sauvegarde est écrite chaque jour dans le dossier Documents/Arena51 du téléphone (14 jours gardés). Elle reste
        si l’app est désinstallée. Ta clé Claude et ton jeton Notion n’y figurent pas.
        {last ? ` Dernière : ${new Date(last).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })}.` : ''}
      </p>
      {Capacitor.isNativePlatform() && (
        <button type="button" className="btn btn-block" onClick={() => void saveNow()}>
          Sauvegarder maintenant
        </button>
      )}
      <button type="button" className="btn btn-block" style={{ marginTop: 8 }} onClick={() => fileInput.current?.click()}>
        Restaurer depuis un fichier
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void file.text().then(restore)
        }}
      />
      {status && <p className="hint">{status}</p>}
    </div>
  )
}

function ReminderPanel() {
  const [on, setOn] = useState(reminderOn)
  const [msg, setMsg] = useState('')
  async function apply(next: boolean) {
    const ok = await setReminder(next)
    if (!ok) return setMsg('Notifications refusées dans les réglages Android.')
    setOn(next)
    setMsg('')
  }
  return (
    <>
      <p className="section-label">Rappel</p>
      <div className="panel">
        <p className="hint" style={{ marginTop: 0 }}>
          Une notification à 18 h après trois jours sans séance.
        </p>
        <div className="chips">
          <button type="button" className={`chip${on ? ' chip-on' : ''}`} onClick={() => void apply(true)}>
            Activé
          </button>
          <button type="button" className={`chip${!on ? ' chip-on' : ''}`} onClick={() => void apply(false)}>
            Désactivé
          </button>
        </div>
        {msg && <p className="hint">{msg}</p>}
      </div>
    </>
  )
}
