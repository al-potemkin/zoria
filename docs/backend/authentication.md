# Authentication

No credentials, tokens, client secrets or test-user passwords in this file or anywhere in the repo, ever.

## Setup

- Keycloak (dev): `http://localhost:8180`, realm `ecommerce`.
- Client currently used by the backend tooling and Swagger: `ecommerce-dev` (public client; also allows the password grant for dev tokens). Its **Valid redirect URIs** currently contain only the Swagger redirect and **Web origins** only `http://localhost:8080`.
- Browser flow: Authorization Code + **PKCE (S256)** with `keycloak-js`.
- Roles are **realm roles** in `realm_access.roles`: `PRODUCT_MANAGER`, `INVENTORY_MANAGER`, and `ORDER_MANAGER` (confirmed by the owner). Customers have none.
- Services validate the JWT themselves; the gateway forwards it.
- Registration and login are Keycloak pages (email + password). Google/GitHub providers may come later with no frontend change.

### Browser client (owner created it, Q13)
A dedicated browser client now exists. Its id is **not** written here: the owner puts it in `.env.local` as `VITE_KEYCLOAK_CLIENT_ID`. Expected setup (the agent does not check Keycloak): public, PKCE S256, direct access grants off,
- Valid redirect URIs: `http://localhost:5173/*`
- Web origins: `http://localhost:5173`
- Registration enabled in the realm login settings.

The client id is configuration (`VITE_KEYCLOAK_CLIENT_ID`), so switching later needs no code change.

### Dev networking
In dev, Vite proxies `/api` to `http://localhost:8080` (`vite.config.ts`), so the browser sees one origin and **no gateway CORS is needed**. `VITE_API_BASE_URL` is then empty (relative URLs). For a deployed build the base URL is absolute and the gateway needs CORS for the frontend origin.

Env (public values only; commit `.env.example`, never `.env`):
```
VITE_API_BASE_URL=
VITE_KEYCLOAK_URL=http://localhost:8180
VITE_KEYCLOAK_REALM=ecommerce
VITE_KEYCLOAK_CLIENT_ID=ecommerce-dev
```

## Browser flow

- Init `keycloak-js` once at start with `pkceMethod: 'S256'`, `onLoad: 'check-sso'` and `public/silent-check-sso.html` (its URL must be an allowed redirect URI). If the silent check fails, the user is simply signed out.
- Anonymous users can browse and fill the cart. `login()` runs on the sign-in button or when a protected route is opened; pass a `redirectUri` that returns the user to where they were (the cart is in `localStorage`, so it survives).
- The token lives only inside the `keycloak-js` instance. Do not copy it to `localStorage`, Zustand, React Query, logs or URLs.
- Before each authenticated request call `updateToken(30)`. On `401`: refresh once, retry once, then `login()`. If refresh fails: clear signed-in state, go to sign-in with a short Russian message.
- `logout()` via Keycloak with `redirectUri` = home. The cart stays.

## What to read from the token

Only `sub` and `realm_access.roles`. Name, email, phone and address come from `GET /api/users/me`. The token happens to contain name/email claims; do not use them.

## Protected routes

`/checkout`, `/account`, `/orders/**` need sign-in. The «Управление» section of `/account` (phase F10) is shown only with a manager role. Signed-out → sign-in and return. UX only; the backend enforces access.

## Testing

The agent never requests tokens and never needs the dev user, passwords or client secrets (those belong to the owner's tools, e.g. Postman/Yaak). Tests use mocks built from the OpenAPI snapshots (Vitest mocks, Playwright route interception). If a live call is ever needed, the owner supplies a short-lived token through an environment variable that the agent only reads and never prints.
