# Roadmap

Stages are small on purpose (local model, limited context). Do one stage, run the checks, update `docs/progress.md`, report, wait for the owner's go-ahead. "Needs" lists what must be known first; if it is missing, ask (progress.md → Open questions) instead of guessing.

## F0 — Project skeleton and tooling
Create or inspect the Vite + React + TS (strict) project. Tailwind, ESLint, Vitest + RTL, Playwright config, path alias, `.env.example` (names only), `.gitignore` covering `.env*` except the example. npm scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `e2e`, `api:op`. `vite.config.ts` proxies `/api` to `http://localhost:8080`. `scripts/openapi-op.mjs` (Node, no extra deps): reads every `docs/backend/openapi/*.json`, prints for each operation whose path contains the argument: method, path, security, parameters, request body schema, response schemas (resolve `$ref` one level at a time, limit the output). List the scripts in `docs/progress.md`.
Done: all scripts run; empty app builds.
Needs: nothing.

## F1 — Design tokens, layout shell, strings
Tokens from `docs/requirements/frontend-requirements.md` §2 in the Tailwind theme, base typography, focus ring, reduced motion. Layout: header (responsive), footer, page container. Router with the route table and placeholder pages. `src/lib/strings.ts`. Shared price formatter + tests. Shared UI primitives only as needed (Button, Input, Skeleton, ErrorState).
Done: shell renders at 375/768/1280; formatter tests pass.
Needs: nothing (fonts approved: Cormorant Garamond + Inter, Cyrillic).

## F2 — API client and error model
Central client (base URL from env, JSON, optional bearer via a token getter injected later), `AppError` normalisation of the unified error format, status→Russian message table (400, 401, 403, 404, 409, 500, network), with per-operation `409` texts, TanStack Query provider with sane defaults. DTO types (generated with `openapi-typescript` from the snapshots, or hand-written if the generator fails on a spec quirk) for the endpoints used in F3–F4 only.
Done: unit tests for normalisation (400 with `errors[]`, 401, 403, 404, 409, 5xx, network failure, non-JSON body).
Needs: the snapshots in `docs/backend/openapi/` (present). Error messages are chosen by HTTP status; no business error codes are used.

## F3 — Catalogue and home
Catalogue and filters query hooks (params exactly as in `api-contracts.md`), filter panel (drawer on mobile), URL-state, grid, sort and pagination, image component with loading/missing/failed states, inactive look for `inStock=false`. Home page.
Done: works against mocked responses built from the spec; empty/loading/error states; responsive.
Needs: nothing blocking. Check once against the live gateway that repeated array params (`brand=A&brand=B`) work.

## F4 — Product page
Product query, carousel, volume selector, price by variant, add-to-cart wiring to the F5 store (hence F5 runs before F4), `404` state.
Done: variant switch changes price and SKU; inactive variants hidden; `inStock=false` variant shown inactive with add disabled.
Needs: nothing blocking.

## F5 — Cart store and cart page
Zustand store with `persist`: merge by SKU, quantity rules, remove, clear, totals selector (display only). Cart page, refresh-from-backend hook, unavailable/changed-price markers. Header count.
Done: tests for merging, persistence (rehydration), quantity ≥ 1 integer, unavailable line kept.
Needs: product endpoints from F3/F4. Lines are refreshed with `GET /api/products/{productId}` (no per-SKU endpoint exists).

## F6 — Authentication
`keycloak-js` provider, token getter wired into the API client (refresh once on 401), sign-in / register / logout, `RequireAuth` and `RequireRole` routes, return-to-page. Roles from the token.
Done: protected route redirects when signed out; token never stored outside `keycloak-js`; tests with a mocked Keycloak object.
Needs: `VITE_KEYCLOAK_CLIENT_ID` of the new client in the owner's `.env.local`.

## F7 — Checkout
Prefill from `GET /api/users/me`, form with Zod (order contract fields, no postal code), summary refresh, `Idempotency-Key` handling, order creation mutation, error mapping (`409` stock), clear cart on `201` only, post-order fill of empty profile fields with one complete `PUT /api/users/me`.
Done: tests for payload (no prices), key reuse/regeneration, failure keeps cart and form, success clears cart, profile fill rules (empty only, complete object, failure ignored).
Needs: F5, F6.

## F8 — Order page
Order details from the snapshot (`items[]`, `delivery`), status label module (7 known statuses → Russian; unknown → neutral + raw), «created» wording, refresh strategy (bounded polling while `AWAITING_PAYMENT`), `401/403/404` states, cancel and return actions with `409` handling, dev-only «Оплатить (тест)» button.
Done: every status enum value from the spec renders; unknown value test; cancel/return flows tested with mocks.
Needs: nothing blocking.

## F9 — Account
Profile and address view/edit, order history list with states, sign out.
Done: empty profile fields handled; address clear works; order history states.
Needs: F6, F8, user-service and order-history contracts.

## F10 — Management section of the cabinet (later phase; start only on the owner's go-ahead, after F11)
A role-dependent «Управление» section in `/account` (data tables, not links). Roles: `PRODUCT_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`.
- **F10a — PRODUCT_MANAGER:** table of all products (incl. inactive), add, hide (= soft delete), activate, edit, variants and prices. Needs the re-exported product spec (Q16).
- **F10b — INVENTORY_MANAGER:** stock table, set on-hand quantity, receive stock. No known blockers.
- **F10c — ORDER_MANAGER:** all-orders table with status filter, order details, confirm return, reject return (204; Q18). Waiting for the re-exported spec.
Each sub-stage gets its own plan and go-ahead.

## F11 — Hardening
E2E scenarios from requirements §4, responsive and accessibility pass (keyboard, focus, contrast, reduced motion), bundle sanity, README (how to run, env names, scripts).
Done: type check, lint, unit, e2e, build all green; no placeholder endpoints or fabricated fields left.

## Suggested order
F0 → F1 → F2 → F3 → F5 → F4 → F6 → F7 → F8 → F9 → F11 → (F10a, F10b, F10c later). (F5 before F4 so "В корзину" is real.)
