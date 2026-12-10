// Envoi automatique vers Notion au démarrage et au retour dans l'app :
// séances pas encore envoyées (terminées depuis plus de 30 min, pour laisser le temps de noter le ressenti)
// puis le bilan de la semaine écoulée.

import { logError } from './errlog'
import { pushLogToNotion } from './notion'
import { notionConfigured } from './settings'
import { getInbox, getLogs, updateLog } from './storage'
import { syncWeekly } from './weekly'

let running = false

export async function autoSyncNotion() {
  if (running || !notionConfigured()) return
  running = true
  try {
    const pending = getLogs()
      .filter((l) => !l.notionPageId && Date.now() - new Date(l.finishedAt).getTime() > 30 * 60_000)
      .reverse()
    for (const log of pending) {
      const session = getInbox().find((s) => s.id === log.sessionId)
      const id = await pushLogToNotion(log, session)
      updateLog({ ...log, notionPageId: id })
    }
    await syncWeekly()
  } catch (e) {
    logError('Notion · envoi auto', e)
    // réseau ou Notion indisponible : nouvel essai au prochain retour dans l'app
  } finally {
    running = false
  }
}
