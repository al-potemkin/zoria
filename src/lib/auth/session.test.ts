import { describe, expect, it, vi } from 'vitest'
import { createTokenSource, readUser, type KeycloakLike } from '@/lib/auth/session'

/**
 * A hand-built stand-in for the `keycloak-js` instance: these two helpers are the whole
 * meaning of "signed in" for this app, so they are tested against the object shape the
 * library really produces (`authenticated`, `subject`, `realmAccess.roles`, `token`).
 */
function keycloakStub(over: Partial<KeycloakLike> = {}): KeycloakLike {
  return {
    authenticated: false,
    subject: undefined,
    realmAccess: undefined,
    token: undefined,
    init: vi.fn(async () => true),
    login: vi.fn(async () => undefined),
    register: vi.fn(async () => undefined),
    logout: vi.fn(async () => undefined),
    updateToken: vi.fn(async () => true),
    ...over,
  }
}

describe('readUser', () => {
  it('sees nobody while Keycloak reports no session', () => {
    expect(readUser(keycloakStub())).toBeNull()
  })

  it('refuses to invent a customer for a session without a subject', () => {
    expect(readUser(keycloakStub({ authenticated: true, realmAccess: { roles: [] } }))).toBeNull()
  })

  it('reads the subject and the realm roles, and nothing else from the token', () => {
    const keycloak = keycloakStub({
      authenticated: true,
      subject: 'sub-42',
      realmAccess: { roles: ['ORDER_MANAGER'] },
      token: 'a.b.c',
    })

    expect(readUser(keycloak)).toEqual({ id: 'sub-42', roles: ['ORDER_MANAGER'] })
  })

  it('gives a customer without roles an empty list, in their own array', () => {
    const realmAccess = { roles: ['INVENTORY_MANAGER'] }
    const first = readUser(keycloakStub({ authenticated: true, subject: 's', realmAccess })) as {
      roles: string[]
    }
    const second = readUser(keycloakStub({ authenticated: true, subject: 's', realmAccess })) as {
      roles: string[]
    }

    first.roles.push('WRITTEN_BY_ACCIDENT')

    expect(second.roles).toEqual(['INVENTORY_MANAGER'])
    expect(realmAccess.roles).toEqual(['INVENTORY_MANAGER'])
  })
})

describe('createTokenSource', () => {
  it('sends no token and touches nothing for an anonymous visitor', async () => {
    const keycloak = keycloakStub()
    const source = createTokenSource(keycloak)

    await expect(source.get()).resolves.toBeNull()
    await expect(source.refresh()).resolves.toBeNull()
    expect(keycloak.updateToken).not.toHaveBeenCalled()
  })

  it('renews a token that is close to expiry before using it', async () => {
    const updateToken = vi.fn(async () => true)
    const source = createTokenSource(keycloakStub({ authenticated: true, token: 'fresh', updateToken }))

    await expect(source.get()).resolves.toBe('fresh')
    // 30 seconds: `docs/backend/authentication.md` asks for the token to be renewed early.
    expect(updateToken).toHaveBeenCalledWith(30)
  })

  it('refreshes when the gateway answered 401 (forced, not "only if needed")', async () => {
    const updateToken = vi.fn(async () => true)
    const source = createTokenSource(keycloakStub({ authenticated: true, token: 'new', updateToken }))

    await expect(source.refresh()).resolves.toBe('new')
    expect(updateToken).toHaveBeenCalledWith(-1)
  })

  it('goes anonymous instead of throwing when the session cannot be renewed', async () => {
    const source = createTokenSource(
      keycloakStub({
        authenticated: true,
        token: 'stale',
        updateToken: vi.fn(async () => {
          throw new Error('refresh_token rejected')
        }),
      }),
    )

    await expect(source.get()).resolves.toBeNull()
    await expect(source.refresh()).resolves.toBeNull()
  })

  it('sends no header when Keycloak cleared the token under our hands', async () => {
    const source = createTokenSource(keycloakStub({ authenticated: true, token: undefined }))

    await expect(source.get()).resolves.toBeNull()
  })
})
