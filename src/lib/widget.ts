// Widget d'écran d'accueil (plugin Android local « HomeWidget ») : la semaine d'entraînement.

import { Capacitor, registerPlugin } from '@capacitor/core'
import { recoveryLine } from './daily'
import { weekStreak } from './records'
import { getLogs } from './storage'

type HomeWidgetPlugin = {
  update(data: { kicker: string; title: string; line: string; progress: number }): Promise<void>
}

const HomeWidget = registerPlugin<HomeWidgetPlugin>('HomeWidget')
const WEEK_GOAL = 3

export async function updateWidget() {
  if (Capacitor.getPlatform() !== 'android') return
  const logs = getLogs()
  const monday = new Date()
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const week = logs.filter((l) => new Date(l.finishedAt) >= monday)
  const minutes = Math.round(week.reduce((a, l) => a + l.totalMs, 0) / 60000)
  const streak = weekStreak(logs)
  const last = recoveryLine().split(',')[0]
  try {
    await HomeWidget.update({
      kicker: 'Arena 51 · cette semaine',
      title: `${week.length} séance${week.length > 1 ? 's' : ''} · ${minutes} min`,
      line: [last.charAt(0).toUpperCase() + last.slice(1), streak > 1 ? `${streak} semaines d’affilée` : null].filter(Boolean).join(' · '),
      progress: Math.round((Math.min(week.length, WEEK_GOAL) / WEEK_GOAL) * 100),
    })
  } catch {
    // version sans widget
  }
}
