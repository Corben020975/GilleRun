// Journal des erreurs (50 dernières), visible dans Réglages pour comprendre un envoi raté.

const KEY = 'arena51.errors'

export type ErrorEntry = { at: string; where: string; message: string }

export function listErrors(): ErrorEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as ErrorEntry[]
  } catch {
    return []
  }
}

export function logError(where: string, error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 300)
  const list = [{ at: new Date().toISOString(), where, message }, ...listErrors()].slice(0, 50)
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* stockage plein : tant pis */
  }
}

export function clearErrors() {
  localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('arena51:errors'))
}
