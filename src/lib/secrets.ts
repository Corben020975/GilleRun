// Clés Claude et Notion dans le coffre chiffré d'Android (Keystore), plus dans localStorage.
// Chargées une fois au démarrage dans un cache mémoire, pour garder des lectures synchrones.

import { SecureStorage } from '@aparajita/capacitor-secure-storage'

export type SecretName = 'claudeKey' | 'notionToken'

const cache: Record<SecretName, string> = { claudeKey: '', notionToken: '' }

/** Ancienne place des clés (localStorage) : déplacées dans le coffre puis effacées */
const LEGACY: Record<SecretName, { key: string; field: string }> = {
  claudeKey: { key: 'arena51.settings', field: 'claudeKey' },
  notionToken: { key: 'arena51.settings', field: 'notionToken' },
}

export async function initSecrets() {
  try {
    await SecureStorage.setKeyPrefix('arena51_')
  } catch {
    /* préfixe par défaut */
  }
  for (const name of Object.keys(cache) as SecretName[]) {
    let value = ''
    try {
      value = (await SecureStorage.getItem(name)) ?? ''
    } catch {
      /* coffre indisponible */
    }
    const { key, field } = LEGACY[name]
    try {
      const obj = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, unknown>
      const legacy = typeof obj[field] === 'string' ? (obj[field] as string) : ''
      if (legacy) {
        if (!value) {
          value = legacy
          await SecureStorage.setItem(name, legacy)
        }
        delete obj[field]
        localStorage.setItem(key, JSON.stringify(obj))
      }
    } catch {
      /* rien à migrer */
    }
    cache[name] = value
  }
}

export function getSecret(name: SecretName): string {
  return cache[name]
}

export function setSecret(name: SecretName, value: string) {
  cache[name] = value
  void (value ? SecureStorage.setItem(name, value) : SecureStorage.removeItem(name)).catch(() => undefined)
}
