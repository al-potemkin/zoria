# ZORIA · storefront frontend

> **Scents with a soul.** A storefront for a niche perfumery: catalogue, product page, cart,
> checkout, order history, and three role-gated management panels. UI in **Russian**, one currency
> (**UAH**), prices and stock owned by the backend.

The browser talks to **one** place — the API Gateway. It never calls a service host directly, never
calls `/internal/**`, and never sends a browser-calculated price. Everything the UI claims about
money, availability, order status or permissions is read out of a response, not derived on the
client.

![ZORIA — the storefront's main page](screenshots/main_page.png)

**Part of an educational project.** This repository is the **frontend** of a learning e-commerce
system — the storefront plus the three role-gated management panels, written against a gateway, four
services and the Kafka topics behind them. The backend itself, the microservices this UI is built
for, is at **<https://github.com/al-potemkin/ecommerce-microservices>**.

**Written entirely by an AI model.** All of this frontend — code, tests, the measurements in
[`docs/progress.md`](docs/progress.md) — was written by **Qwen 3.8 Flash Next** with **`iq3_xxs`
quantization via Unsloth**, working in the **Pi** agent harness.

**What is in front of you** — this README explains how to build and run the frontend, what each
part of the code is for, and, at the end, what the running site looks like and where each of the
project's own documents lives.

---

## Stack

| Concern | Choice |
| --- | --- |
| UI | React 19, TypeScript (strict), Vite 8 |
| Routing | React Router 8 (route table in `src/routes.tsx`) |
| Server state | TanStack Query 5 — the only place a response lives |
| Client state | Zustand + `persist` for the **cart only**; component state for UI, URL params for navigational state (filters, sort, page) |
| Forms | React Hook Form 7 + Zod 4 |
| Styling | Tailwind CSS 4, CSS-first config (`@theme` in `src/index.css`) |
| Icons | lucide-react |
| Auth | `keycloak-js` — login and registration are **Keycloak's own pages**, this app only calls `login()` / `register()` / `logout()` |
| Tests | Vitest + React Testing Library, Playwright |
| Contracts | OpenAPI snapshots in `docs/backend/openapi/`, types generated with `openapi-typescript` |

Fonts are self-hosted via `@fontsource` (Cormorant Garamond for headings, Inter for UI, Cyrillic
subsets).

## Quick start

```bash
npm ci
cp .env.example .env.local         # fill in the four public values
npm run dev                        # http://localhost:5173
```

Node **≥ 24** (`engines` in `package.json`). `.env*` files are git-ignored; `.env.example` is the
template and carries no values.

In development the gateway is reached through the Vite proxy: `VITE_API_BASE_URL` stays empty and
`/api/**` is forwarded to `http://localhost:8080`. No running backend is needed for the tests.

### Environment

All four values are public (a browser can always read them) — they are still never committed.

| Variable | What it is |
| --- | --- |
| `VITE_API_BASE_URL` | Gateway base URL. Empty in dev (the `/api` proxy handles it). |
| `VITE_KEYCLOAK_URL` | Keycloak base URL |
| `VITE_KEYCLOAK_REALM` | Realm name |
| `VITE_KEYCLOAK_CLIENT_ID` | Client id of this SPA |

Setup steps for the local Keycloak and the dev networking rules are in
[`docs/backend/authentication.md`](docs/backend/authentication.md).

## Commands

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with the `/api` proxy |
| `npm run build` / `npm run preview` | Production build / serve `dist` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over the repository — the stage checks run `npx eslint src e2e`, which is clean; a throwaway probe script at the root is not |
| `npm test` | Vitest, single run |
| `npm run test:watch` | Vitest in watch mode |
| `npm run e2e` | Playwright — builds nothing, serves `dist` via `vite preview` on `:4173`; run `npm run build` first |
| `npm run api:op -- <path-substring>` | Print an operation from the committed OpenAPI snapshots (methods, params, body, responses, `$ref`s resolved) without opening a 47 kB spec |
| `npm run api:types` | Regenerate `src/types/api/product-service.d.ts` from the product snapshot. `openapi-typescript` is not a devDependency — the script pins `7.13.0` and lets `npx` fetch it, so this one command needs the network. The other three `.d.ts` files were produced the same way, pointed at another spec |

## How the code is arranged

```
src/
  features/        catalogue · product-details · cart · checkout · orders · account · admin · home · not-found
  components/      layout shell + shared UI primitives
  lib/             api client, errors, formatting, strings, auth, hooks
  types/api/       DTO types generated from the OpenAPI snapshots
  routes.tsx       the route table
  index.css        design tokens (@theme) + the few CSS skills the app needs
e2e/               Playwright specs
docs/              requirements, backend contracts, progress log
```

Rules worth knowing before reading the code:

- **One API client** (`src/lib/api.ts`). It attaches `Authorization: Bearer` only when signed in;
  catalogue endpoints stay public and never force a login. Every failed response is normalised into
  one `AppError` there — components never parse a raw error body, and a `5xx` never shows the
  backend's own `detail`, only Russian text chosen by status (plus an optional `traceId` as a
  support code).
- **Nothing is invented.** Endpoints, query parameters, DTO fields, enum values and error codes come
  from `docs/backend/openapi/*.json`. If a value is not in a snapshot, it is a question, not a
  feature.
- **DTOs stay outside page components** and are mapped to view models where roles differ.
- **Availability and status are eventually consistent** (Kafka): `inStock` and an order's status can
  change after a response, so the UI re-reads instead of assuming a transition.
- **All UI strings live in `src/lib/strings.ts`.** No i18n library — one language, one file.
- **The design system is tokens**: eight colours, one derived shade and a type scale in `@theme`
  (`src/index.css`) — no hex values in components.

### Roles

`realm_access.roles` from the token, and only that: `PRODUCT_MANAGER`, `INVENTORY_MANAGER`,
`ORDER_MANAGER`. Customers carry none. The cabinet (`/account`) is one page for everybody; a
manager additionally sees «Управление». Hiding UI is not security — the route guards
(`RequireAuth`, `RequireRole`) are paired with gateway authorisation.

## Routes

| Path | Screen | Access |
| --- | --- | --- |
| `/` | Home | public |
| `/catalogue` | Catalogue with filters, sort and paging in the URL | public |
| `/products/:id` | Product page with volume variants | public |
| `/cart` | Cart (client-side, `localStorage`) | public |
| `/checkout` | Delivery form + order creation | signed in |
| `/orders/:id` | Order details, its own snapshot | signed in |
| `/account` | Profile, address, order history, «Управление» | signed in |
| `/account/manage/products` | Products panel | `PRODUCT_MANAGER` |
| `/account/manage/stock` | Warehouse panel | `INVENTORY_MANAGER` |
| `/account/manage/orders` | Orders panel | `ORDER_MANAGER` |

There is no payment form and no card data anywhere: payment is a backend stub, and the checkout
button is «Оформить заказ».

## Testing

- **Unit / component** — Vitest + Testing Library, colocated as `*.test.ts(x)`. Page and panel tests
  mock the API module and assert on the paths called, so a wrong URL cannot pass one.
- **E2E** — Playwright, `e2e/`. Every spec mocks the gateway with `page.route()` built from the
  committed snapshots, so the suite needs **no running backend**; the auth spec stubs Keycloak at the
  same request boundary (`e2e/idp.ts`) instead of driving the real IdP.
- Responsive behaviour is checked at ≈375, ≈768 and ≈1280 px.

Last full run (2026-12-05): `tsc --noEmit` clean · `694` unit tests in `58` files passing · build
green · e2e **88 passed, 12 skipped, 1 failed**. The skips and the one failure are the signed-in /
IdP boundary ([`docs/progress.md` → Q19](docs/progress.md)).

## Screenshots

The folder `screenshots/` holds the design screenshots of the running site — documentation, not
application assets: nothing in it is served by the app or copied into `dist`. Captured at a desktop
viewport (1905 px wide) from a local build; the responsive behaviour at ≈375 and ≈768 px is not
photographed here, it is asserted in the e2e suite.

| Catalogue | Product page |
| --- | --- |
| ![Catalogue](screenshots/catalogue.png) | ![Product page](screenshots/product_page.png) |
| **Cart** | **Checkout** |
| ![Cart](screenshots/cart.png) | ![Checkout](screenshots/placing_order.png) |
| **Order page** | **Account (cabinet)** |
| ![Order page](screenshots/order.png) | ![Account](screenshots/personal_account.png) |

The management panels:

| Products panel | Creating a product |
| --- | --- |
| ![Products panel](screenshots/admin_products.png) | ![Creating a product](screenshots/admin_add_product.png) |
| **Product card** | **Warehouse panel** |
| ![Product card](screenshots/admin_product_card.png) | ![Warehouse panel](screenshots/admin_warehouse.png) |
| **Replenishment and balance** | **Balance reconciliation** |
| ![Replenishment and balance](screenshots/admin_replenishment_balance.png) | ![Balance reconciliation](screenshots/admin_balance_reconciliation.png) |
| **Orders panel** | **Order details in the panel** |
| ![Orders panel](screenshots/admin_orders.png) | ![Order details](screenshots/admin_order_details.png) |

## Documentation

- [`docs/roadmap.md`](docs/roadmap.md) — the phase list and what each one accepted.
- [`docs/progress.md`](docs/progress.md) — the working log: what was built, what was measured, and
  the **open questions (Q1–Q29)** the frontend deliberately has not guessed its way past.
- [`docs/requirements/frontend-requirements.md`](docs/requirements/frontend-requirements.md) and
  [`docs/requirements/admin-panel-requirements.md`](docs/requirements/admin-panel-requirements.md) —
  what the owner asked for, page by page.
- [`docs/backend/api-contracts.md`](docs/backend/api-contracts.md),
  [`docs/backend/authentication.md`](docs/backend/authentication.md) and
  [`docs/backend/architecture.md`](docs/backend/architecture.md) — the gateway's error shape, the
  Keycloak rules and which service owns which fact.
- [`AGENTS.md`](AGENTS.md) — the contract for anyone (human or agent) working in this repository:
  read the contracts before coding, never invent an endpoint, keep the diff small, run the checks.
