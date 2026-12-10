// Rappel « pas de séance depuis 3 jours » : une notification planifiée 3 jours après la dernière séance, à 18 h.
// Replanifiée à chaque ouverture et à chaque fin de séance.

import { logError } from './errlog'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { getLogs } from './storage'

const KEY = 'arena51.reminder'
const ID = 5151

export function reminderOn(): boolean {
  return localStorage.getItem(KEY) === '1'
}

export async function setReminder(on: boolean): Promise<boolean> {
  if (on && Capacitor.isNativePlatform()) {
    const { display } = await LocalNotifications.requestPermissions()
    if (display !== 'granted') return false
  }
  localStorage.setItem(KEY, on ? '1' : '0')
  await scheduleReminder()
  return true
}

export async function scheduleReminder() {
  if (!Capacitor.isNativePlatform()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: ID }] })
    if (!reminderOn()) return
    const last = getLogs()[0]
    const at = new Date(last ? last.finishedAt : Date.now())
    at.setDate(at.getDate() + 3)
    at.setHours(18, 0, 0, 0)
    if (at.getTime() <= Date.now()) {
      // déjà dépassé : demain 18 h
      at.setTime(Date.now())
      at.setDate(at.getDate() + 1)
      at.setHours(18, 0, 0, 0)
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: ID,
          title: 'Arena 51',
          body: 'Trois jours sans séance. Une séance courte aujourd’hui ?',
          schedule: { at, allowWhileIdle: true },
          isExactNotification: false,
        },
      ],
    })
  } catch (e) {
    logError('Rappel', e)
    // notifications refusées
  }
}
