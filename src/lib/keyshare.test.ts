import { describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { openUrl: vi.fn() } }))
vi.mock('./secrets', () => ({ getSecret: () => '', setSecret: vi.fn() }))

const { keysFromUrl } = await import('./keyshare')
const token = 'ntn_' + 'a'.repeat(30)

describe('keysFromUrl', () => {
  it('accepte le lien envoyé par Fuel 51 (arena51://config)', () => {
    expect(keysFromUrl(`arena51://config?notion=${token}`)).toEqual({ notion: token })
  })
  it('ignore les autres liens', () => {
    expect(keysFromUrl(`fuel51://config?notion=${token}`)).toBeNull()
    expect(keysFromUrl('arena51://jour?kcal=1200')).toBeNull()
  })
  it('refuse un jeton mal formé', () => {
    expect(keysFromUrl('arena51://config?notion=abc')).toBeNull()
  })
})
