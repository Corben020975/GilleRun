// Programme sur plusieurs semaines généré par Claude : semaines → séances complètes (même format que Coach 51).
// Stocké sur le téléphone ; la carte « Programme » de l'accueil propose la prochaine séance non faite.

import Anthropic from '@anthropic-ai/sdk'
import { logError } from './errlog'
import { normalize, recentHistory, sessionSchema } from './claude'
import { parseCoachPayload } from './parseSession'
import { getSettings } from './settings'
import type { Session } from '../types/session'

const KEY = 'arena51.program'

export type Program = {
  id: string
  title: string
  goal: string
  createdAt: string
  weeks: { focus: string; sessions: Session[] }[]
  /** Identifiants des séances du programme déjà faites */
  done: string[]
}

const programSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'weeks'],
  properties: {
    title: { type: 'string' },
    weeks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['focus', 'sessions'],
        properties: {
          focus: { type: 'string' },
          sessions: { type: 'array', items: sessionSchema },
        },
      },
    },
  },
}

const SYSTEM = `Tu es un coach de force et conditionnement. Tu conçois un PROGRAMME de plusieurs semaines,
dont chaque séance est exécutable dans une app chronomètre.

Programme :
- Progression d'une semaine à l'autre (charge, volume ou densité), dernière semaine plus légère si le programme dépasse 4 semaines.
- focus de semaine : 6 mots maximum. Titre du programme : 5 mots maximum, en français.
- Séances variées dans la semaine (pas deux fois la même dominante d'affilée).

Format de chaque séance ("structure" = suite de parties) :
- "rounds" : N tours des mêmes exercices (rounds, restBetweenRoundsSec).
- "emom" : minutes = durée ; un exercice au début de chaque minute, en rotation.
- "amrap" : minutes = durée ; un maximum de tours de la liste.
- "tabata" : rounds, workSec, restSec ; un seul exercice dans blocks.
Règles : chaque exercice a reps ou durationSec ; unilatéral = deux blocs side "L" puis "R" ;
loadKg uniquement avec les charges disponibles dans le profil ; restSec = repos après l'exercice ;
notes d'exercice : 6 mots maximum ; titre de séance : 5 mots maximum ; notes de séance : une phrase ;
échauffement intégré si la séance dépasse 20 min.`

export function getProgram(): Program | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') as Program | null
  } catch {
    return null
  }
}

function saveProgram(p: Program | null) {
  if (p) localStorage.setItem(KEY, JSON.stringify(p))
  else localStorage.removeItem(KEY)
}

export const deleteProgram = () => saveProgram(null)

/** Prochaine séance à faire, avec sa position dans le programme */
export function nextProgramSession(p = getProgram()) {
  if (!p) return null
  for (let w = 0; w < p.weeks.length; w++) {
    const sessions = p.weeks[w].sessions
    for (let i = 0; i < sessions.length; i++) {
      if (!p.done.includes(sessions[i].id)) return { week: w + 1, index: i + 1, perWeek: sessions.length, focus: p.weeks[w].focus, session: sessions[i] }
    }
  }
  return null
}

export function programProgress(p = getProgram()) {
  const total = p ? p.weeks.reduce((a, w) => a + w.sessions.length, 0) : 0
  return { done: p?.done.length ?? 0, total }
}

/** À appeler à la fin d'une séance : la coche si elle fait partie du programme */
export function markProgramDone(sessionId: string) {
  const p = getProgram()
  if (!p || p.done.includes(sessionId)) return
  if (!p.weeks.some((w) => w.sessions.some((s) => s.id === sessionId))) return
  saveProgram({ ...p, done: [...p.done, sessionId] })
}

export async function generateProgram(goal: string, weeks: number, perWeek: number, minutes: number): Promise<Program> {
  const { claudeKey, profile } = getSettings()
  if (!claudeKey.trim()) throw new Error('Ajoute ta clé API Claude dans les réglages.')
  const client = new Anthropic({ apiKey: claudeKey.trim(), dangerouslyAllowBrowser: true })

  const prompt = [
    `Profil :\n${profile}`,
    `Dernières séances :\n${await recentHistory()}`,
    `Programme demandé : ${weeks} semaines, ${perWeek} séances par semaine, environ ${minutes} min par séance.`,
    `Objectif : ${goal || 'forme générale, force et cardio'}`,
  ].join('\n\n')

  let response
  try {
    // Réponse longue (toutes les séances) : en flux, pour éviter le délai d'attente d'une requête simple
    response = await client.beta.messages
      .stream({
        model: 'claude-opus-5-5',
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: programSchema } },
        system: SYSTEM,
        messages: [{ role: 'user', content: prompt }],
      })
      .finalMessage()
  } catch (e) {
    logError('Claude · programme', e)
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé API Claude refusée. Vérifie-la dans les réglages.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Trop de demandes. Réessaie dans une minute.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Pas de connexion à Claude. Vérifie ton réseau.')
    if (e instanceof Anthropic.APIError) throw new Error(`Erreur Claude (${e.status}) : ${e.message}`)
    throw e
  }
  if (response.stop_reason === 'refusal') throw new Error('Claude a refusé cette demande. Reformule-la.')
  if (response.stop_reason === 'max_tokens') throw new Error('Programme trop long. Réduis le nombre de semaines.')

  const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
  const raw = JSON.parse(text) as { title: string; weeks: { focus: string; sessions: Record<string, unknown>[] }[] }
  const id = `prog_${Date.now().toString(36)}`
  const program: Program = {
    id,
    title: raw.title,
    goal,
    createdAt: new Date().toISOString(),
    done: [],
    weeks: raw.weeks.map((w, wi) => ({
      focus: w.focus,
      sessions: w.sessions.map((s, si) => ({
        ...parseCoachPayload(JSON.stringify(normalize(s))),
        id: `${id}_s${wi + 1}_${si + 1}`,
        source: 'Claude',
      })),
    })),
  }
  saveProgram(program)
  return program
}
