import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import type { SessionLog } from '../types/session'
import { getSettings } from './settings'

/** Adresse par défaut de Fuel 51 (l'app nutrition, ex-Assiette) */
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
export function fuelLinkForLog(log: SessionLog): string {
  const base = (getSettings().fuelUrl.trim() || DEFAULT_FUEL_URL).replace(/\/+$/, '')
  const payload = {
    v: 1,
    id: `arena51:${log.sessionId}:${log.startedAt}`,
    title: log.sessionTitle,
    modality: log.modality,
    durationMin: Math.max(1, Math.round(log.totalMs / 60000)),
    rpe: log.rpe ?? null,
    doneOn: localDate(log.finishedAt),
  }
  return `${base}/sport?arena=${toBase64Url(JSON.stringify(payload))}`
}

export async function sendLogToFuel(log: SessionLog): Promise<void> {
  const url = fuelLinkForLog(log)
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url })
  } else {
    window.open(url, '_blank', 'noopener')
  }
}
