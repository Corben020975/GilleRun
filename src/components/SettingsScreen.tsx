import { Capacitor } from '@capacitor/core'
import { useRef, useState } from 'react'
import { importAll, lastBackupAt, writeBackup } from '../lib/backup'
import { reminderOn, setReminder } from '../lib/reminders'
import { DEFAULT_PROFILE, getSettings, saveSettings } from '../lib/settings'

import { notionPageId } from '../lib/notion'
import { sendKeysToFuel } from '../lib/keyshare'
import { clearErrors, listErrors } from '../lib/errlog'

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

      <p className="section-label">Objectif</p>
      <div className="panel">
        <p className="hint" style={{ marginTop: 0 }}>Séances par semaine</p>
        <div className="chips">
          {[2, 3, 4, 5, 6].map((n) => (
            <button key={n} type="button" className={`chip${s.weekGoal === n ? ' chip-on' : ''}`} onClick={() => set('weekGoal', n)}>
              {n}
            </button>
          ))}
        </div>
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

      {Capacitor.isNativePlatform() && s.notionToken && (
        <>
          <p className="section-label">Partage</p>
          <div className="panel">
            <p className="section-label" style={{ marginTop: 0 }}>
              Connexion Notion
            </p>
            <p className="hint" style={{ marginTop: 0 }}>
              Envoie ton jeton Notion à Fuel 51, pour ne pas le retaper. Fuel te demandera de confirmer. Ta clé Claude, elle, ne quitte jamais ce téléphone.
            </p>
            <button
              type="button"
              className="btn btn-block"
              onClick={() =>
                void sendKeysToFuel().then((ok) => {
                  if (!ok) alert('Fuel 51 n’est pas installée.')
                })
              }
            >
              Envoyer ma connexion Notion à Fuel 51
            </button>
          </div>
        </>
      )}

      <p className="section-label">Données</p>
      <BackupPanel />

      <p className="section-label">Avancé</p>
      {Capacitor.isNativePlatform() && <ReminderPanel />}
      <p className="section-label">Journal d’erreurs</p>
      <ErrorLog />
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

/** Les 50 dernières erreurs (Notion, Claude, sauvegarde…), pour comprendre un souci */
function ErrorLog() {
  const [open, setOpen] = useState(false)
  const [, refresh] = useState(0)
  const errors = listErrors()
  if (!errors.length) return <div className="panel hint">Aucune erreur enregistrée.</div>
  const text = errors.map((e) => `${new Date(e.at).toLocaleString('fr-BE')} · ${e.where} · ${e.message}`).join('\n')
  return (
    <div className="panel">
      <button type="button" className="btn btn-ghost btn-block" onClick={() => setOpen(!open)}>
        {errors.length} erreur{errors.length > 1 ? 's' : ''} · {open ? 'Masquer' : 'Voir'}
      </button>
      {open && (
        <>
          <div className="error-log">
            {errors.map((e) => (
              <div key={e.at + e.where}>
                <div className="hint" style={{ margin: 0, fontSize: '0.72rem' }}>
                  {new Date(e.at).toLocaleString('fr-BE')} · {e.where}
                </div>
                <div style={{ fontSize: '0.85rem', wordBreak: 'break-word' }}>{e.message}</div>
              </div>
            ))}
          </div>
          <div className="actions-row">
            <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(text)}>
              Copier
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                clearErrors()
                refresh((n) => n + 1)
              }}
            >
              Vider
            </button>
          </div>
        </>
      )}
    </div>
  )
}
