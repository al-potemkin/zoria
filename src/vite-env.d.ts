/// <reference types="vite/client" />

/** Public build-time configuration only — never a secret (AGENTS.md §3). */
interface ImportMetaEnv {
  /** API Gateway origin. Empty in dev, where the Vite `/api` proxy is same-origin. */
  readonly VITE_API_BASE_URL?: string
  readonly VITE_KEYCLOAK_URL?: string
  readonly VITE_KEYCLOAK_REALM?: string
  readonly VITE_KEYCLOAK_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
