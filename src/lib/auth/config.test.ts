import { afterEach, describe, expect, it, vi } from 'vitest'
import { authConfig } from '@/lib/auth/config'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('authConfig', () => {
  it('reports that there is nothing to sign in to when the client id is missing', () => {
    vi.stubEnv('VITE_KEYCLOAK_CLIENT_ID', '')
    vi.stubEnv('VITE_KEYCLOAK_URL', 'http://localhost:8180')

    expect(authConfig()).toBeNull()
  })

  it('falls back to the dev Keycloak from the docs and keeps the client id as given', () => {
    vi.stubEnv('VITE_KEYCLOAK_CLIENT_ID', 'zoria-browser')

    expect(authConfig()).toEqual({
      url: 'http://localhost:8180',
      realm: 'ecommerce',
      clientId: 'zoria-browser',
    })
  })

  it('takes a deployed origin and realm from the environment', () => {
    vi.stubEnv('VITE_KEYCLOAK_CLIENT_ID', 'zoria-web')
    vi.stubEnv('VITE_KEYCLOAK_URL', 'https://sso.example.com///')
    vi.stubEnv('VITE_KEYCLOAK_REALM', 'zoria')

    expect(authConfig()).toEqual({
      url: 'https://sso.example.com',
      realm: 'zoria',
      clientId: 'zoria-web',
    })
  })
})
