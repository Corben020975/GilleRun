// Partage des clés entre Fuel 51 et Arena 51 sur le même téléphone.
// L'app qui envoie ouvre fuel51://config ou arena51://config?… ; l'app qui reçoit demande confirmation avant d'enregistrer.

import { AppLauncher } from '@capacitor/app-launcher'
import { getSecret, setSecret } from './secrets'

export type SharedKeys = { claude: string; notion: string }

/** Ouvre Fuel 51 avec les clés d'Arena 51. Renvoie false si Fuel n'est pas installée. */
export async function sendKeysToFuel(): Promise<boolean> {
  const params = new URLSearchParams()
  const claude = getSecret('claudeKey')
  const notion = getSecret('notionToken')
  if (claude) params.set('claude', claude)
  if (notion) params.set('notion', notion)
  const { completed } = await AppLauncher.openUrl({ url: `fuel51://config?${params}` })
  return completed
}

/** Lit un lien arena51://config?claude=…&notion=… (null si ce n'en est pas un) */
export function keysFromUrl(url: string | null | undefined): SharedKeys | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (!u.href.startsWith('arena51://config')) return null
    const keys = { claude: u.searchParams.get('claude') ?? '', notion: u.searchParams.get('notion') ?? '' }
    // Contrôle de forme minimal : on n'accepte que des clés plausibles
    if (keys.claude && !/^sk-ant-[\w-]{20,}$/.test(keys.claude)) keys.claude = ''
    if (keys.notion && !/^(ntn_|secret_)\w{20,}$/.test(keys.notion)) keys.notion = ''
    return keys.claude || keys.notion ? keys : null
  } catch {
    return null
  }
}

export const tail = (k: string) => (k ? `…${k.slice(-4)}` : '')

export function applyKeys(keys: SharedKeys) {
  if (keys.claude) setSecret('claudeKey', keys.claude)
  if (keys.notion) setSecret('notionToken', keys.notion)
  
}
