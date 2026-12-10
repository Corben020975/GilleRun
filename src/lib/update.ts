// Vérifie au démarrage si une version plus récente de l'APK est publiée.
// version.json (dépôt public GilleRun) contient le numéro de build de chaque app.

import { Capacitor } from '@capacitor/core'

const BASE = 'https://raw.githubusercontent.com/Corben020975/GilleRun/claude/lien-assiette/releases'

export type UpdateInfo = { url: string }

export async function checkUpdate(app: 'fuel' | 'arena', build: number): Promise<UpdateInfo | null> {
  if (!Capacitor.isNativePlatform() || !build) return null
  try {
    const res = await fetch(`${BASE}/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, number>
    const remote = Number(data[app])
    if (!Number.isFinite(remote) || remote <= build) return null
    return { url: `${BASE}/${app === 'fuel' ? 'Fuel51' : 'Arena51'}.apk` }
  } catch {
    return null
  }
}
