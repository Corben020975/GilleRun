import { Capacitor } from '@capacitor/core'
import { useState } from 'react'
import { setReminder } from '../lib/reminders'
import { DEFAULT_PROFILE, getSettings, saveSettings } from '../lib/settings'
import { getLogs } from '../lib/storage'

const DONE = 'arena51.onboarded'

/** Premier lancement seulement : déjà des séances ou des réglages → on passe */
export function needsOnboarding(): boolean {
  if (localStorage.getItem(DONE)) return false
  const s = getSettings()
  if (getLogs().length > 0 || s.claudeKey || s.notionToken) {
    localStorage.setItem(DONE, '1')
    return false
  }
  return true
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState(getSettings)
  const [i, setI] = useState(0)
  const [remind, setRemind] = useState(true)
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((p) => ({ ...p, [k]: v }))

  const steps = [
    {
      title: 'Bienvenue',
      text: 'Arena 51 te guide pendant tes séances : chrono, voix, allègements si c’est trop dur, et suivi de tes progrès.',
      body: (
        <ul className="onb-list">
          <li>Crée une séance en une phrase, depuis une photo ou depuis ta Training base.</li>
          <li>Tes records et tes courbes se remplissent séance après séance.</li>
          <li>Chaque séance part dans Notion, avec un bilan chaque lundi.</li>
        </ul>
      ),
    },
    {
      title: 'Ton matériel',
      text: 'Claude s’en sert pour ne proposer que des charges que tu as vraiment.',
      body: (
        <label className="field">
          <span>Matériel et habitudes</span>
          <textarea rows={5} value={s.profile} onChange={(e) => set('profile', e.target.value)} placeholder={DEFAULT_PROFILE} />
        </label>
      ),
    },
    {
      title: 'Claude',
      text: 'Ta clé Claude permet de générer des séances, de lire une photo de séance et d’écrire le bilan de la semaine. Optionnel.',
      body: (
        <label className="field">
          <span>Clé API Claude</span>
          <input type="password" value={s.claudeKey} onChange={(e) => set('claudeKey', e.target.value)} placeholder="sk-ant-…" autoComplete="off" />
        </label>
      ),
    },
    {
      title: 'Notion',
      text: 'Chaque séance terminée est envoyée automatiquement, et un bilan de la semaine arrive chaque lundi. Optionnel.',
      body: (
        <>
          <label className="field">
            <span>Jeton d’intégration Notion</span>
            <input type="password" value={s.notionToken} onChange={(e) => set('notionToken', e.target.value)} placeholder="ntn_…" autoComplete="off" />
          </label>
          <label className="field">
            <span>Lien de la page (ou de la base) Notion</span>
            <input value={s.notionPage} onChange={(e) => set('notionPage', e.target.value)} inputMode="url" placeholder="https://www.notion.so/…" />
          </label>
          <label className="field">
            <span>Lien de ta Training base (facultatif)</span>
            <input value={s.libraryUrl} onChange={(e) => set('libraryUrl', e.target.value)} inputMode="url" placeholder="https://www.notion.so/…" />
          </label>
          <p className="hint">Dans Notion : page › ••• › Connexions › ajoute ton intégration.</p>
        </>
      ),
    },
    ...(Capacitor.isNativePlatform()
      ? [
          {
            title: 'Rappel',
            text: 'Une notification à 18 h si tu n’as pas fait de séance depuis trois jours.',
            body: (
              <div className="chips">
                <button type="button" className={`chip${remind ? ' chip-on' : ''}`} onClick={() => setRemind(true)}>
                  Oui, me le rappeler
                </button>
                <button type="button" className={`chip${!remind ? ' chip-on' : ''}`} onClick={() => setRemind(false)}>
                  Non merci
                </button>
              </div>
            ),
          },
        ]
      : []),
  ]
  const step = steps[i]
  const last = i === steps.length - 1

  async function finish() {
    saveSettings({ ...s, claudeKey: s.claudeKey.trim(), notionToken: s.notionToken.trim(), profile: s.profile.trim() || DEFAULT_PROFILE })
    if (Capacitor.isNativePlatform()) await setReminder(remind).catch(() => false)
    localStorage.setItem(DONE, '1')
    onDone()
  }

  return (
    <div className="onb">
      <div className="onb-dots" aria-hidden="true">
        {steps.map((x, n) => (
          <span key={x.title} className={n === i ? 'on' : n < i ? 'done' : undefined} />
        ))}
      </div>
      <div className="onb-step" key={i}>
        {i === 0 && <img className="onb-logo" src="/icon.png" alt="Arena 51" />}
        <h1 className="onb-title">{step.title}</h1>
        <p className="onb-text">{step.text}</p>
        {step.body}
      </div>
      <div className="onb-actions">
        {i > 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => setI(i - 1)}>
            Retour
          </button>
        )}
        <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => (last ? void finish() : setI(i + 1))}>
          {last ? 'C’est parti' : i === 0 ? 'Commencer' : i >= 2 ? 'Suivant (ou passer)' : 'Suivant'}
        </button>
      </div>
    </div>
  )
}
