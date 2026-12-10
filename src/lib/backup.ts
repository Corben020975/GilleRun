// Sauvegarde automatique : un fichier par jour dans Documents/Arena51 du téléphone.
// Le dossier Documents survit à la désinstallation. Clé Claude et jeton Notion n'y sont jamais écrits.

import { logError } from './errlog'
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'

const DIR = 'Arena51'
const LAST = 'arena51.backup.at'
const KEEP = 14
// Données utiles à sauvegarder (le reste est du cache ou de l'état temporaire)
const KEYS = ['arena51.inbox', 'arena51.logs', 'arena51.ghosts.best', 'arena51.ghosts.last', 'arena51.settings', 'arena51.program']
const SECRETS = ['claudeKey', 'notionToken']

export function lastBackupAt(): string | null {
  return localStorage.getItem(LAST)
}

export function exportAll(): string {
  const data: Record<string, unknown> = {}
  for (const key of KEYS) {
    const raw = localStorage.getItem(key)
    if (raw == null) continue
    try {
      const value = JSON.parse(raw) as unknown
      if (key === 'arena51.settings' && value && typeof value === 'object') {
        const clean = { ...(value as Record<string, unknown>) }
        for (const s of SECRETS) delete clean[s]
        data[key] = clean
      } else data[key] = value
    } catch {
      /* valeur illisible : ignorée */
    }
  }
  return JSON.stringify({ app: 'arena51', version: 1, exportedAt: new Date().toISOString(), data }, null, 1)
}

/** Restaure une sauvegarde ; garde la clé Claude et le jeton Notion actuels. */
export function importAll(json: string) {
  const parsed = JSON.parse(json) as { app?: string; data?: Record<string, unknown> }
  if (parsed.app !== 'arena51' || !parsed.data) throw new Error('Ce fichier n’est pas une sauvegarde Arena 51.')
  for (const key of KEYS) {
    const value = parsed.data[key]
    if (value === undefined) continue
    if (key === 'arena51.settings') {
      const current = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, unknown>
      const kept = Object.fromEntries(SECRETS.filter((s) => current[s]).map((s) => [s, current[s]]))
      const clean = { ...(value as Record<string, unknown>) }
      for (const s of SECRETS) delete clean[s]
      localStorage.setItem(key, JSON.stringify({ ...clean, ...kept }))
    } else localStorage.setItem(key, JSON.stringify(value))
  }
}

export async function writeBackup(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10)
  const path = `${DIR}/arena51-${day}.json`
  await Filesystem.writeFile({ path, data: exportAll(), directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
  localStorage.setItem(LAST, new Date().toISOString())
  try {
    const { files } = await Filesystem.readdir({ path: DIR, directory: Directory.Documents })
    const names = files.map((f) => f.name).filter((n) => /^arena51-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort()
    for (const name of names.slice(0, Math.max(0, names.length - KEEP))) {
      await Filesystem.deleteFile({ path: `${DIR}/${name}`, directory: Directory.Documents }).catch(() => undefined)
    }
  } catch {
    /* fichiers d'une installation précédente : on laisse */
  }
  return `Documents/${path}`
}

/** Une sauvegarde par jour au plus, en silence */
export async function autoBackup() {
  if (!Capacitor.isNativePlatform()) return
  const last = lastBackupAt()
  if (last && last.slice(0, 10) === new Date().toISOString().slice(0, 10)) return
  try {
    await writeBackup()
  } catch (e) {
    logError('Sauvegarde', e)
    /* réessai au prochain démarrage */
  }
}
