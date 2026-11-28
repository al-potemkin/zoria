import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  KeycloakInitOptions,
  KeycloakLoginOptions,
  KeycloakLogoutOptions,
  KeycloakRegisterOptions,
} from 'keycloak-js'
import { setTokenSource } from '@/lib/api'
import { createAuthSession } from '@/lib/auth/keycloak'

/**
 * `keycloak-js` replaced by a recording double (the roadmap asks for exactly this: tests
 * with a mocked Keycloak object). The assertions here are the F6 contract: the options the
 * library is initialised with, one `init` per page load, the token seam handed to the API
 * client, and what happens when the IdP does not answer.
 */
type FakeKeycloakInstance = {
  config: { url: string; realm: string; clientId: string }
  authenticated: boolean
  subject?: string
  realmAccess?: { roles: string[] }
  token?: string
  onAuthSuccess?: () => void
  onAuthLogout?: () => void
  onAuthRefreshError?: () => void
  onAuthError?: () => void
  init: (options?: KeycloakInitOptions) => Promise<boolean>
  login: (options?: KeycloakLoginOptions) => Promise<void>
  register: (options?: KeycloakRegisterOptions) => Promise<void>
  logout: (options?: KeycloakLogoutOptions) => Promise<void>
  updateToken: (minValidity?: number) => Promise<boolean>
}

const created = vi.hoisted(() => [] as unknown[])

vi.mock('keycloak-js', () => ({
  default: class FakeKeycloak {
    config: { url: string; realm: string; clientId: string }
    authenticated = false
    subject: string | undefined
    realmAccess: { roles: string[] } | undefined
    token: string | undefined
    init = vi.fn(async () => true)
    login = vi.fn(async () => undefined)
    register = vi.fn(async () => undefined)
    logout = vi.fn(async () => undefined)
    updateToken = vi.fn(async () => true)

    constructor(config: { url: string; realm: string; clientId: string }) {
      this.config = config
      created.push(this)
    }
  },
}))

vi.mock('@/lib/api', () => ({ setTokenSource: vi.fn() }))

const config = { url: 'http://localhost:8180', realm: 'ecommerce', clientId: 'zoria-browser' }

function nextInstance(): FakeKeycloakInstance {
  return created[created.length - 1] as FakeKeycloakInstance
}

afterEach(() => {
  vi.clearAllMocks()
  created.length = 0
  vi.useRealTimers()
})

describe('createAuthSession', () => {
  it('initialises the code flow with PKCE and never forces a login', () => {
    createAuthSession(config).start()

    const keycloak = nextInstance()
    expect(keycloak.config).toEqual(config)
    expect(keycloak.init).toHaveBeenCalledWith({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
      // Without the fallback off, a browser that blocks third-party cookies would make
      // keycloak-js redirect an anonymous visitor to Keycloak on its own.
      silentCheckSsoFallback: false,
      // A permanent hidden iframe on the IdP: not worth it for a shop that is open anyway.
      checkLoginIframe: false,
    })
  })

  it('initialises once, however many times the app mounts (React StrictMode)', async () => {
    const session = createAuthSession(config)

    await Promise.all([session.start(), session.start()])

    expect(nextInstance().init).toHaveBeenCalledTimes(1)
  })

  it('hands the API client a token source and nothing else can hold the token', () => {
    createAuthSession(config)

    expect(vi.mocked(setTokenSource)).toHaveBeenCalledTimes(1)
    const source = vi.mocked(setTokenSource).mock.calls[0]?.[0]
    expect(source).toMatchObject({ get: expect.any(Function), refresh: expect.any(Function) })
  })

  it('keeps the storefront anonymous when Keycloak does not answer', async () => {
    vi.useFakeTimers()
    const session = createAuthSession(config)
    const keycloak = nextInstance()
    keycloak.init = vi.fn(() => new Promise<boolean>(() => undefined))

    let resolved = false
    void session.start().then(() => {
      resolved = true
    })

    await vi.advanceTimersByTimeAsync(5_000)
    await Promise.resolve()

    expect(resolved).toBe(true)
    expect(session.user()).toBeNull()
  })

  it('reads the customer once the check has reported a session', async () => {
    const session = createAuthSession(config)
    const keycloak = nextInstance()
    keycloak.init = vi.fn(async () => {
      keycloak.authenticated = true
      keycloak.subject = 'sub-7'
      keycloak.realmAccess = { roles: ['ORDER_MANAGER'] }
      return true
    })

    await session.start()

    expect(session.user()).toEqual({ id: 'sub-7', roles: ['ORDER_MANAGER'] })
  })

  it('tells subscribers when Keycloak loses the session (failed refresh, logout elsewhere)', () => {
    const session = createAuthSession(config)
    const keycloak = nextInstance()
    const listener = vi.fn()
    session.onUserChange(listener)

    keycloak.onAuthRefreshError?.()
    keycloak.onAuthLogout?.()

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('stops listening when the app unsubscribes', () => {
    const session = createAuthSession(config)
    const keycloak = nextInstance()
    const listener = vi.fn()
    session.onUserChange(listener)()

    keycloak.onAuthSuccess?.()

    expect(listener).not.toHaveBeenCalled()
  })

  it('asks Keycloak to sign in, register and sign out from and to this app', async () => {
    const session = createAuthSession(config)
    const keycloak = nextInstance()

    await session.signIn('http://localhost:5173/checkout')
    await session.signUp('http://localhost:5173/cart')
    await session.signOut()

    expect(keycloak.login).toHaveBeenCalledWith({ redirectUri: 'http://localhost:5173/checkout' })
    expect(keycloak.register).toHaveBeenCalledWith({ redirectUri: 'http://localhost:5173/cart' })
    expect(keycloak.logout).toHaveBeenCalledWith({
      redirectUri: `${window.location.origin}/`,
    })
  })
})
