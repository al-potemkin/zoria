import { createContext, useContext } from 'react'
import type { AuthUser } from '@/lib/auth/session'

/** `checking` while Keycloak has not answered yet (silent SSO in progress). */
export type AuthStatus = 'checking' | 'ready'

export type AuthValue = {
  status: AuthStatus
  /** `false` when no client id is configured: there is nothing to sign in to. */
  configured: boolean
  user: AuthUser | null
  /** Realm roles (`PRODUCT_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`; customers have none). */
  roles: string[]
  /** The last sign-in attempt could not start: IdP down or misconfigured. */
  failed: boolean
  /** Defaults to the page the customer is on, so the round trip returns them there. */
  signIn(returnTo?: string): void
  signUp(returnTo?: string): void
  signOut(): void
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth() must be used inside <AuthProvider>')
  return value
}
