// Notification permanente pendant une séance : exercice en cours visible sur l'écran verrouillé.
// Même identifiant à chaque mise à jour, pour remplacer la précédente au lieu d'en empiler.

import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const ID = 5151
const CHANNEL = 'seance'
let channelReady = false

const hhmmss = (at: number) => new Date(at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export async function showLive(title: string, body: string) {
  if (!Capacitor.isNativePlatform()) return
  try {
    if (!channelReady) {
      // Canal discret : pas de son, pas de vibration, visible sur l'écran verrouillé
      await LocalNotifications.createChannel({ id: CHANNEL, name: 'Séance en cours', importance: 2, visibility: 1, vibration: false })
      channelReady = true
    }
    await LocalNotifications.schedule({
      notifications: [{ id: ID, title, body, channelId: CHANNEL, ongoing: true, autoCancel: false }],
    })
  } catch {
    // notifications refusées : le player marche sans
  }
}

export async function hideLive() {
  if (!Capacitor.isNativePlatform()) return
  await LocalNotifications.cancel({ notifications: [{ id: ID }] }).catch(() => undefined)
}

/** Heure de fin d'une phase, à partir d'un reste en millisecondes */
export const endsAt = (leftMs: number) => hhmmss(Date.now() + leftMs)
