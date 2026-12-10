import { AppLauncher } from '@capacitor/app-launcher'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import type { SessionLog } from '../types/session'
import { getSettings } from './settings'

/** Lien vers l'app Android Fuel 51 (installée sur le même téléphone) */
export const FUEL_APP_URL = 'fuel51://sport'
/** Site Fuel 51, utilisé hors app Android */
export const DEFAULT_FUEL_URL = 'https://assiette.apps.grok.bot'

function localDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** JSON → base64url (gère les accents via UTF-8) */
function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Lien qui ouvre Fuel 51 avec la séance pré-remplie (format v1).
 * Fuel 51 affiche une carte de confirmation ; l'id évite les doublons.
 */
export function fuelLinkForLog(log: SessionLog, target: 'app' | 'web' = 'web'): string {
  const custom = getSettings().fuelUrl.trim().replace(/\/+$/, '')
  const payload = {
    v: 1,
    id: `arena51:${log.sessionId}:${log.startedAt}`,
    title: log.sessionTitle,
    modality: log.modality,
    durationMin: Math.max(1, Math.round(log.totalMs / 60000)),
    rpe: log.rpe ?? null,
    doneOn: localDate(log.finishedAt),
  }
  const query = `arena=${toBase64Url(JSON.stringify(payload))}`
  // Une adresse réglée à la main prime ; sinon l'app Android, ou le site
  if (custom) return `${custom}/sport?${query}`
  return target === 'app' ? `${FUEL_APP_URL}?${query}` : `${DEFAULT_FUEL_URL}/sport?${query}`
}

/** Ouvre Fuel 51 avec la séance. Erreur « fuel_absent » si l'app n'est pas installée. */
export async function sendLogToFuel(log: SessionLog): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    window.open(fuelLinkForLog(log, 'web'), '_blank', 'noopener')
    return
  }
  if (getSettings().fuelUrl.trim()) {
    await Browser.open({ url: fuelLinkForLog(log) })
    return
  }
  const { completed } = await AppLauncher.openUrl({ url: fuelLinkForLog(log, 'app') })
  if (!completed) throw new Error('fuel_absent')
}
