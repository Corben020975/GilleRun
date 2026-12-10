// Bilan hebdomadaire Arena 51 dans Notion : une page « Arena 51 — semaine du … » chaque lundi,
// avec les chiffres de la semaine écoulée, les records et un mot de Claude si une clé est réglée.

import { logError } from './errlog'
import Anthropic from '@anthropic-ai/sdk'
import { CapacitorHttp } from '@capacitor/core'
import { notionPageId } from './notion'
import { exerciseSeries } from './progress'
import { newRecords } from './records'
import { getSettings, notionConfigured } from './settings'
import { getInbox, getLogs } from './storage'

const LAST = 'arena51.weekly.last'

function monday(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

async function notion(path: string, method: 'GET' | 'POST', data?: unknown) {
  const res = await CapacitorHttp.request({
    url: `https://api.notion.com/v1${path}`,
    method,
    headers: {
      Authorization: `Bearer ${getSettings().notionToken.trim()}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    data,
  })
  if (res.status >= 400) throw Object.assign(new Error(`Notion ${res.status}`), { status: res.status })
  return res.data as Record<string, unknown>
}

/** Page où écrire : la page réglée, ou la page qui contient la base si c'est un lien de base */
async function parentPage(): Promise<string | null> {
  const id = notionPageId(getSettings().notionPage)
  if (!id) return null
  try {
    await notion(`/pages/${id}`, 'GET')
    return id
  } catch {
    const db = await notion(`/databases/${id}`, 'GET')
    const parent = db.parent as { type: string; page_id?: string }
    return parent.type === 'page_id' && parent.page_id ? parent.page_id : null
  }
}

export function weekStats(from: Date) {
  const to = new Date(from)
  to.setDate(to.getDate() + 7)
  const all = getLogs()
  const inWeek = all.filter((l) => {
    const t = new Date(l.finishedAt)
    return t >= from && t < to
  })
  const before = all.filter((l) => new Date(l.finishedAt) < from)
  const inbox = getInbox()
  const records = inWeek
    .slice()
    .reverse()
    .flatMap((l) => newRecords(l.exercises ?? [], before, inbox))
  const rpes = inWeek.map((l) => l.rpe).filter((r): r is number => r != null)
  const series = exerciseSeries(inWeek, inbox)
  return {
    sessions: inWeek.map((l) => `${l.sessionTitle} (${Math.round(l.totalMs / 60000)} min${l.rpe ? `, ressenti ${l.rpe}/10` : ''})`),
    minutes: Math.round(inWeek.reduce((a, l) => a + l.totalMs, 0) / 60000),
    rpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null,
    drops: inWeek.reduce((a, l) => a + l.blockLogs.filter((b) => b.dropped).length, 0),
    volumeKg: Math.round(series.filter((s) => s.volumeUnit === 'kg').reduce((a, s) => a + s.volume.reduce((x, p) => x + p.value, 0), 0)),
    records: [...new Set(records)],
  }
}

type Week = ReturnType<typeof weekStats>

function lines(w: Week): string[] {
  const out = [`${w.sessions.length} séance(s), ${w.minutes} min`]
  if (w.volumeKg) out.push(`Volume soulevé : ${w.volumeKg.toLocaleString('fr-BE')} kg`)
  if (w.rpe != null) out.push(`Ressenti moyen : ${w.rpe}/10`)
  if (w.drops) out.push(`${w.drops} exercice(s) allégé(s)`)
  return out
}

async function coach(w: Week): Promise<string | null> {
  const key = getSettings().claudeKey.trim()
  if (!key) return null
  try {
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 60_000, maxRetries: 1 })
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system:
        'Tu es un coach de force et conditionnement, direct et bienveillant. En 3 ou 4 phrases en français, sans emoji ni formule creuse, ' +
        'commente la semaine d’entraînement : un point fort, un point à surveiller (fatigue, régularité), et la priorité de la semaine suivante.',
      messages: [
        {
          role: 'user',
          content: [...lines(w), ...w.sessions.map((s) => `- ${s}`), ...w.records.map((r) => `Record : ${r}`)].join('\n'),
        },
      ],
    })
    if (res.stop_reason === 'refusal') return null
    return res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim() || null
  } catch (e) {
    logError('Claude · bilan de la semaine', e)
    return null
  }
}

const text = (content: string, bold = false) => [{ type: 'text', text: { content: content.slice(0, 1900) }, annotations: { bold } }]

/** Envoie le bilan de la dernière semaine complète, une seule fois */
export async function syncWeekly() {
  if (!notionConfigured()) return
  const lastMonday = monday(new Date())
  lastMonday.setDate(lastMonday.getDate() - 7)
  const key = lastMonday.toISOString().slice(0, 10)
  if ((localStorage.getItem(LAST) ?? '') >= key) return
  const w = weekStats(lastMonday)
  if (w.sessions.length === 0) {
    localStorage.setItem(LAST, key)
    return
  }
  const parent = await parentPage()
  if (!parent) return
  const comment = await coach(w)
  const title = `Arena 51 — semaine du ${lastMonday.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' })}`
  const bullet = (s: string) => ({ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: text(s) } })
  const para = (s: string, bold = false) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: text(s, bold) } })
  await notion('/pages', 'POST', {
    parent: { page_id: parent },
    properties: { title: { title: [{ text: { content: title } }] } },
    children: [
      ...lines(w).map(bullet),
      para('Séances', true),
      ...w.sessions.map(bullet),
      ...(w.records.length ? [para('Records', true), ...w.records.map(bullet)] : []),
      ...(comment ? [para('Le mot du coach', true), para(comment)] : []),
    ].slice(0, 100),
  })
  localStorage.setItem(LAST, key)
}
