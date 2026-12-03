# AGENTS.md — ZORIA Frontend

ZORIA is a customer-facing storefront for a niche perfumery. Tagline: **Scents with a soul.** One currency: **UAH**. UI language: Russian (all UI strings live in `src/lib/strings.ts`; no i18n library). Code, comments, docs and commit text: English.

Act as a senior frontend engineer. Prefer simple, readable code over clever abstractions.

## 1. How to work (read first)

You may be a small local model with limited context. Keep context small and results verifiable.

1. **One stage at a time.** The current stage is in `docs/progress.md`; stage definitions are in `docs/roadmap.md`. Never start the next stage without the owner's go-ahead.
2. **Inspect before coding:** `package.json`, `tsconfig`, existing folders, `docs/progress.md`. Read only the docs the stage needs (map in section 2).
3. **State a plan in 3–5 lines** before a non-trivial stage: what you found, what you will change, what blocks you. Then implement.
4. **Small diffs.** Edit existing files instead of rewriting them. Do not reformat unrelated code. Do not create files you do not need. Never generate the whole app in one pass.
5. **Do not read big files whole.** Search first (grep or `npm run api:op`), then read the relevant lines only. Never open the OpenAPI snapshots in full.
6. **Run the checks yourself** (section 9) and read the real output. Never claim a check passed unless you ran it. If a check fails, fix the cause; never weaken tests, lint or `tsconfig` to get green.
7. **When blocked, stop and ask — do not guess.** Blocked means: an endpoint, field, enum value, claim, query parameter or error code is not in the OpenAPI snapshots or `docs/backend/`; a rule here conflicts with the repository; you need a dependency outside the stack (section 4); the task seems to need something out of scope (section 8). Write one concrete question into `docs/progress.md` → "Open questions" (say what you already checked). Continue only with clearly independent work, otherwise stop.
8. **End of a stage:** update `docs/progress.md`, give the completion report (section 10), and wait. Do not commit or push unless the owner asks.
9. The owner develops on Windows/PowerShell. Use cross-platform npm scripts; no bash-only syntax in project scripts.

## 2. Documentation map

| File | Read when |
|---|---|
| `docs/progress.md` | Always, first. Current stage, open questions, decisions. |
| `docs/roadmap.md` | Starting a stage. |
| `docs/requirements/frontend-requirements.md` | Pages, UX, labels, design tokens, tests. |
| `docs/requirements/admin-panel-requirements.md` | F10: the management panels (products, stock, orders/returns) — tables, dialogs, per-operation `409` texts, acceptance criteria. |
| `docs/backend/api-contracts.md` | Any API integration (summary of the specs). |
| `docs/backend/openapi/*.json` | Exact schemas — query with `npm run api:op -- <path>`. |
| `docs/backend/authentication.md` | Auth, tokens, roles, protected routes, dev networking. |
| `docs/backend/architecture.md` | Which service owns what; why statuses/`inStock` change asynchronously. |

## 3. Hard rules

- The browser talks **only to the API Gateway** (dev: `http://localhost:8080`; in dev through the Vite `/api` proxy). Base URL: `VITE_API_BASE_URL`. Never call service hosts. Never call `/internal/**`. Customer code must not call `/api/inventory/**`, `/api/order/manage/**` or product write operations: they belong to the role dashboards of phase F10 (only there, only for the matching role). `/api/order/dev/**` is used only by the dev-only pay button.
- **Never invent** endpoints, HTTP methods, query parameters, DTO fields, enum values, claim names, status values or error codes. The source of truth is `docs/backend/openapi/*.json`. If something is not there, ask the owner.
- The **backend is authoritative** for prices, availability, order totals and order statuses. Never send a browser-calculated price as an order price.
- **No secrets** in code, docs, logs, fixtures or reports. Do not read `.env` files and do not search files for passwords, secrets or tokens. Never print a token. You never obtain tokens yourself and never need the dev user or client secrets (see `docs/backend/authentication.md`).
- **Do not implement out-of-scope features** (section 8), not even "for completeness".
- Work only inside this project. No destructive commands (recursive delete, resets) and no global installs without explicit approval. Do not download and run unverified scripts.
- Before changing build tooling, auth configuration or project-wide dependencies, explain the impact first.

## 4. Stack

React · TypeScript (strict) · Vite · React Router · TanStack Query (server state) · Zustand + `persist` to `localStorage` (cart only) · Fetch or Axios behind one API client · Tailwind CSS · Radix UI (or equivalent) only when an accessible primitive is needed · Lucide icons · React Hook Form + Zod · `keycloak-js` · Vitest + React Testing Library · Playwright.

- Check the repository first. Do not reinstall or migrate what already works. Do not add a dependency if the stack already solves the problem.
- **Approved by the owner:** `openapi-typescript` (dev) to generate types from the committed snapshots (if the generator chokes on a spec quirk, write the DTO type by hand and note it in `progress.md`); `@fontsource/cormorant-garamond` and `@fontsource/inter` with the Cyrillic subset.

## 5. Code organization

- By feature: `auth`, `catalogue`, `product-details`, `cart`, `checkout`, `orders`, `account`. Adapt to the existing repository; no unrelated restructuring.
- Per feature: API functions, DTO types, Zod schemas, mappers, hooks and components stay together. Shared code goes to `lib/` (api client, formatting, strings, errors, auth) and `components/ui`.
- Backend DTOs stay outside page components. Map DTOs to view models where roles differ.
- State: TanStack Query for server data; Zustand only for the cart; component state for temporary UI; URL search params for navigational state (catalogue filters, sort, page). Do not mirror server data into Zustand.
- One shared price formatter (`Intl.NumberFormat`, `uk-UA`, `UAH`). No per-product currency.
- Images are plain URL strings from the API (`mainImage`, `gallery[]`). Render them through one small image component/helper with loading, missing and failed states. Do not build URLs.
- Keep components small. Avoid duplicated business logic.

## 6. Backend integration rules

- One central API client. It attaches `Authorization: Bearer` **only when the user is signed in**. Catalogue endpoints are public and must work anonymously and never force a login.
- All backend errors share one JSON shape (`api-contracts.md`, "Error format"). Normalize every failed response into one `AppError` in the API client; components never parse raw error bodies.
- Handle explicitly: `401` (refresh once, retry once, then sign-in), `403`, `404`, `409`, `400` with `errors[]` (map to form fields by `field`), `5xx`, network failures.
- Never show raw `detail` for `5xx`, stack traces, internal names or tokens. Show friendly Russian text chosen by the HTTP status (the documented ones: 400, 401, 403, 404, 409, 500) and, for `409`, by the operation (stock shortage, return, cancel). `ApiProblem.code` is not needed for messages. You may show `traceId` as a short support code.
- The backend is eventually consistent (Kafka): `inStock` and order status can change after a response.

## 7. Domain rules (mandatory unless the owner changes them)

**Products**
- One product (perfume) has **variants that differ only by volume**. Each variant has its own unique **SKU**, `volumeMl` and **price**. Price belongs to the variant.
- Catalogue tile `minPrice`, `volumes`, price sort and facet counts come from the backend for the active filters. Render them; do not recompute.
- Show only variants with `active=true`. An inactive or unknown product returns `404`: handle it.
- `inStock=false`: the tile/variant is shown as inactive («Нет в наличии»), the product page still opens, and **adding to cart is disabled**. Never display stock quantities.

**Cart**
- Client-side only: Zustand + `localStorage`. No server cart, no cart-service.
- A cart line is identified by **variant SKU**. Adding the same SKU again increments that line; different volumes of one perfume are separate lines. Quantity is a positive integer (1–1000; at most 50 lines, the order limit).
- A line stores `sku`, `productId`, `quantity` and display values (name, volume, price, image URL). Display values are never authoritative.
- Refresh lines when the cart opens and before checkout with `GET /api/products/{productId}` (there is no per-SKU endpoint), picking the variant by `sku`. Never silently drop a line: if the product is `404`, the variant is missing/inactive or `inStock=false`, mark the line unavailable, exclude it from the total and let the user remove it.

**Checkout and orders**
- Checkout requires sign-in. The cart survives the sign-in redirect.
- Delivery form fields = the order contract: `recipientName`, `recipientPhone` (`^\+380\d{9}$`), `city`, `address`. **No postal code, no prices.** Prefill from `GET /api/users/me`: name = first + last name, phone, `address.city`, `address.addressLine`. The user can edit.
- Send `{ items: [{sku, quantity}], delivery }` with an **`Idempotency-Key`** header: one UUID per checkout attempt; reuse it when retrying an identical request; new UUID when the payload changed.
- `409` = not enough stock: no order was created; keep cart and form, tell the user to review the cart, refresh the lines.
- Clear the cart **only after `201 Created`**. On any failure keep the cart and show a clear error.
- After a successful order, fill **only the empty** profile fields from the order: name pair (split `recipientName` at the first space into first/last), phone, and the address (`city`, `addressLine` = order `address`). One `PUT /api/users/me` with the **complete** object (fresh profile merged with the new values), so nothing is cleared. Never overwrite a non-empty value. A failure of this step must not affect the order result.
- `201` means the order was **created**, not paid: right after creation the status is whatever the backend returns (expected `AWAITING_PAYMENT`). Statuses come from the OpenAPI enum: map known values to Russian labels in one module, show a neutral label with the raw value for unknown ones. Do not hardcode transitions. Buttons come from one UI-hint map in that module (owner-confirmed: «Оплатить (тест)» dev-only at `AWAITING_PAYMENT`; «Отменить заказ» only at `AWAITING_PAYMENT`; «Запросить возврат» at `PAID`, `SHIPPED`); the backend decides, so show its `409` message.
- The checkout button is **«Оформить заказ»**, never «Оплатить». Payment is a backend stub: no payment form, no card data. The only payment-related UI is a **dev-only** button «Оплатить (тест)» on the order page: rendered only when `import.meta.env.DEV` and the status is `AWAITING_PAYMENT`; it calls `POST /api/order/dev/{orderId}/payment?success=true` (owner-approved; the endpoint will be removed when payment-service exists), then refetches the order. Nothing of it may reach a production build.

**Account**
- Profile and address come from `user-service`, not from token claims. All fields are optional; handle empty values gracefully. From the token use only roles and the subject.
- Registration and login pages are Keycloak's. The app only calls `login()` / `register()` / `logout()`.
- Order history and details come from `order-service`; render the order's own snapshot (`items[]`, `delivery`), not the current catalogue or address. Handle `401`, `403`, `404`.

**Roles**
- Roles come from `realm_access.roles` (`PRODUCT_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`). Customers have none. The cabinet (`/account`) is one page for customers and managers. Managers additionally get a «Управление» section, role-dependent. **Management dashboards are a later phase (F10): do not build them before the owner says so.** Until then a manager sees only the customer cabinet. Hiding UI is not security.

## 8. Out of scope

Real payment or provider integration, card data, wallet/balance, payment history, server-side cart, cart-service, delivery tracking, notification UI, management screens (product / inventory / order dashboards) until phase F10 is started by the owner, custom login or registration forms, any profile API beyond `user-service`, postal code in checkout. Do not add payment forms, buttons or API calls pre-emptively.

## 9. Verification

Run what is relevant and read the output: type check, lint, unit/component tests, relevant Playwright tests, production build (scripts defined in F0, listed in `docs/progress.md`). Check responsive behaviour at ≈375, ≈768, ≈1280 px.

E2E tests mock the gateway with Playwright route interception, built from the snapshots; they must not need a running backend.

Prioritize tests for: cart merging by SKU and quantity rules; persistence; UAH price formatting; checkout payload (no prices) and `Idempotency-Key` handling; cart cleared only after `201`; cart kept on failure; post-order profile fill touches only empty fields and sends the complete object; `AppError` normalization; order status rendering incl. an unknown value; protected routes; role-based links.

If a check cannot be run, say why. Do not hide failures.

## 10. Completion report

At the end of each stage, report concisely:
1. What was implemented.
2. Key files changed.
3. Checks run and their actual results.
4. Unresolved contracts, assumptions, follow-ups (also in `docs/progress.md`).

Never report unfinished work as completed.
