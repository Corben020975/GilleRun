// Partage de la connexion Notion entre Fuel 51 et Arena 51 sur le même téléphone.
// Seul le jeton Notion transite par le deep link. La clé Claude n'est JAMAIS
// transmise entre les apps : elle se ressaisit manuellement dans chaque app.
// L'app qui reçoit demande confirmation avant d'enregistrer.

import { AppLauncher } from '@capacitor/app-launcher'
import { getSecret, setSecret } from './secrets'

export type SharedKeys = { notion: string }

/** Ouvre Fuel 51 avec le jeton Notion. Renvoie false si Fuel n'est pas installée. */
export async function sendKeysToFuel(): Promise<boolean> {
  const params = new URLSearchParams()
  const notion = getSecret('notionToken')
  if (notion) params.set('notion', notion)
  const { completed } = await AppLauncher.openUrl({ url: `fuel51://config?${params}` })
  return completed
}

/** Lit un lien arena51://config?notion=… (envoyé par Fuel 51) (null si ce n'en est pas un) */
export function keysFromUrl(url: string | null | undefined): SharedKeys | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (!u.href.startsWith('arena51://config')) return null
    const keys = { notion: u.searchParams.get('notion') ?? '' }
    // Contrôle de forme minimal : on n'accepte que des jetons plausibles
    if (keys.notion && !/^(ntn_|secret_)\w{20,}$/.test(keys.notion)) keys.notion = ''
    return keys.notion ? keys : null
  } catch {
    return null
  }
}

export const tail = (k: string) => (k ? `…${k.slice(-4)}` : '')

export function applyKeys(keys: SharedKeys) {
  if (keys.notion) setSecret('notionToken', keys.notion)
}
