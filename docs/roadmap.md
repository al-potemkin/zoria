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
- **F10a — PRODUCT_MANAGER: DELIVERED 2026-12-03, its editing half the next day** (`/account/manage/products`) — **done:** the paged table of all products including the hidden ones (`page`, `size` in the URL — nothing else), the product card, «Добавить товар» (the whole `CreateProductRequest`, the snapshot's limits enforced before sending, the gateway's `errors[]` mapped back onto the fields they name), hiding with one confirmation (`DELETE` → `204` “Product successfully deactivated”, so the panel re-reads rather than declaring anything), the `409` sentences taken from the snapshot's own descriptions, and a status column that distinguishes «Скрыт» from «—» when the list never answered. **Added 2026-12-04, on the owner's pass:** editing a saved product (`PUT /api/products/{productId}`, opened from its own card — the body carries the perfume only, since `UpdateProductRequest` has neither `variants` nor `active`), a variant added to one (`POST /api/products/{productId}/variants`) and a variant's price and flag patched (`PATCH /api/products/{productId}/variants/{sku}`), both written from the card and both answering with the whole product; the article of a new variant is **generated** from brand + name + volume (Cyrillic transliterated, because the snapshot's `pattern` is Latin) and stops being generated on the first keystroke; and **activation now asks once**, which the owner asked for in place of this row's earlier “no confirmation”. A **SKU cannot be changed after creation** — the snapshot says it in words, so the variant dialog states it under the volume and offers another variant instead. The variant and updated columns are read per row from `GET /api/products/{id}`, because the list response carries neither. Q24 is applied rather than waited on: the two `409` texts are in the committed snapshot, and the form is deliberately **stricter** than the snapshot on `variants` (1–10) and `volumeMl` (required) because the requirements document asks for both — see the F10a entry and the UI-pass entry of 2026-12-04 in `docs/progress.md`. Its acceptance items are covered by the panel's unit tests (the products module alone is 145); a Playwright scenario of its own would skip for the same reason F10b's and F10c's do (Q19), but one **passing** anonymous assertion exists (`/account/manage/products` renders nothing and reads no `/api/products` without a token).
- **F10b — INVENTORY_MANAGER: DELIVERED 2026-12-02** (`/account/manage/stock`) — stock table with the product filter and the page size in the URL, «Пополнить» (receive) and «Задать остаток» (one dialog, the API’s own limits), the write answering with its own row plus one delayed re-read, `409` worded as a stock shortage. It also built the half the three panels share: the «Управление» block in `/account`, the role tabs and their URLs, `RequireRole` («Нет доступа», no redirect), the pager and the table/skeleton styles. One item of its acceptance is not met — the Playwright scenarios need a signed-in session and land in the group that skips (Q19); see the F10b notes in `docs/progress.md`.
- **F10c — ORDER_MANAGER: DELIVERED 2026-12-03** (`/account/manage/orders`) — the paged list with the status filter and the «Возврат запрошен» queue in the URL (20/50, the endpoint's own ceiling), the order card as a dialog reading `GET /api/order/manage/{id}` and rendering its own snapshot, and the three decisions (`…/ship`, `…/return/confirm`, `…/return/reject`) each confirmed once, each with the requirement's own `409` sentence, each re-reading the order on a conflict or on a body-less answer. Q23 is applied rather than blocked on: the list is typed with the **generated** `PageResponseOrderSummaryResponse` while the path's `200` still names a bare `OrderResponse` (one alias + one comment to delete when the file is re-exported). Its acceptance items are covered by unit tests; the Playwright scenarios would skip for the same reason F10b's do (Q19).
Each sub-stage gets its own plan and go-ahead.

Requirement source since 2026-12-02: `docs/requirements/admin-panel-requirements.md` (owner) — panels, URLs (`/account/manage/{products,stock,orders}`), table and dialog rules, per-operation `409` texts, acceptance criteria. It was checked against the snapshots the same day, and the owner re-exported **product-service** and **order-service** the same day: **Q16 and Q18 are closed** (the list now carries `active`; `…/return/reject` and `RETURN_REJECTED` are in the spec). **Q25 answered and implemented** (a manager opens a hidden product as the normal product page — and, same message, hidden products are **not buyable** from the storefront: no «В корзину» on the card or the tile, and a cart line whose product was hidden since is marked and excluded). **Q23 answered “yes” 2026-12-02** (the order list is the paginated summary page; the recipient/city column is not in the list). **Q24 put aside** by the owner the same day — and **applied 2026-12-03** on the F10a subset: the `409` sentences came out of the re-exported snapshot, the create form is stricter than the snapshot on `variants` and `volumeMl` because the document asks for them. **F11 is skipped for now** (owner, 2026-12-02): F10 is worked on before the hardening pass. F11 stays in the plan; nothing in it was dropped.

## F11 — Hardening
E2E scenarios from requirements §4, responsive and accessibility pass (keyboard, focus, contrast, reduced motion), bundle sanity, README (how to run, env names, scripts).
Done: type check, lint, unit, e2e, build all green; no placeholder endpoints or fabricated fields left.

## Suggested order
F0 → F1 → F2 → F3 → F5 → F4 → F6 → F7 → F8 → F9 → F11 → (F10a, F10b, F10c later). (F5 before F4 so "В корзину" is real.)
