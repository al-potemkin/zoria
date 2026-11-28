# Frontend requirements

Scope, pages, UX, design tokens, tests. Business rules are in `AGENTS.md` §7; contracts in `docs/backend/`.

## 1. Pages and routes (adapt names to the repository)

| Route | Page | Auth |
|---|---|---|
| `/` | Home | public |
| `/catalogue` | Catalogue with filters | public |
| `/products/:id` | Product page | public |
| `/cart` | Cart | public |
| `/checkout` | Checkout | sign-in |
| `/orders/:id` | Order result / details | sign-in |
| `/account` | Profile, address, order history | sign-in |
| `*` | Not found | public |

Sign-in and registration are Keycloak pages; the app has no login form. Header: logo, catalogue, cart (with item count), account / sign-in.

### Home
Brand presentation (name, tagline), large editorial hero, a block of products taken from the first page of the catalogue (no invented "featured" flag), link to the catalogue.

### Catalogue
- Desktop: filter panel on the left, grid on the right. Mobile: filters open in a drawer/dialog (button "Фильтры"), grid 2 columns at ≈375 px if photography stays large enough, otherwise 1.
- Filters (from `GET /api/products/filters`, sent with the current selection; render exactly what arrives): brand, scent (`scents`), gender (`genders`), volume, price range (`price.min/max` → `priceMin/priceMax`), "В наличии" (`inStock`, count = `inStockCount`). Show counts as "Dior (12)". Values with count 0 are shown muted but stay visible and selectable.
- Enum labels live in `strings.ts`: genders UNISEX «Унисекс», WOMEN «Женские», MEN «Мужские»; scents AMBER «Амбровые», AROMATIC «Ароматические», GOURMAND «Гурманские», WOODY «Древесные», GREEN «Зелёные», FLORAL «Цветочные», AQUATIC «Морские», SPICY «Пряные», FRESH «Свежие», SWEET «Сладкие», FRUITY «Фруктовые», FOUGERE «Фужерные», CITRUS «Цитрусовые», CHYPRE «Шипровые». Unknown value → show the raw value.
- Combination logic is the backend's: OR inside one filter, AND between filters. The frontend only sends the selection.
- Sort: `NEWEST` (default), `PRICE_ASC`, `PRICE_DESC`, `NAME` («Новинки», «Цена ↑», «Цена ↓», «По названию»). Pagination: `page` (0-based in the API, 1-based in the URL) and `size` 20.
- Filter, sort and page live in the **URL search params** (shareable, back button works). Debounce the price range.
- Tile: `mainImage`, brand, name, «от {minPrice}», volumes (`volumes[]`, e.g. «30 · 50 · 100 мл»). Whole tile is one link. `inStock=false` → inactive look (muted image and text, plate «Нет в наличии»), still a link.
- States: loading skeleton, empty ("Ничего не найдено" + reset filters), error with retry.

### Product page
- Image carousel: `mainImage` first, then `gallery` (deduplicated), thumbnails, keyboard arrows, swipe on touch. Single-image, empty and failed-image cases handled.
- Name, brand, scent types, gender, description.
- **Volume selector** — each variant has its own SKU and price; the price on the page follows the selected variant. Preselect the first available one.
- "В корзину" adds the selected variant (SKU). Feedback: button state change plus a cart count update; do not open a modal.
- Only `active` variants are listed. A variant with `inStock = false` is shown inactive with «Нет в наличии» and its add button is disabled; the page itself stays reachable.
- `404` → not-found state with link to the catalogue.

### Cart
- Lines: image, name, volume, unit price, quantity stepper (min 1), line total, remove. Order total.
- On open, refresh each line from the backend (see AGENTS.md §7). Changed price → show "Цена изменилась" with the new value; unavailable → mark the line, exclude it from the total, offer removal; never delete silently.
- Empty state with link to the catalogue. Button «Оформить заказ» → `/checkout` (sign-in if needed).
- Totals shown here are display values: label them as an estimate if any line is not refreshed yet.

### Checkout
- Order summary (read-only, refreshed before submit; changes must be acknowledged by the user).
- Delivery form (React Hook Form + Zod), exactly the order contract: recipient name (≤200), phone (`+380XXXXXXXXX`, helper text with an example), city (≤100), address line (≤300). No postal code. All labelled. Prefilled from the profile (a profile phone that does not match the pattern is left empty). Server `errors[]` mapped to fields (`delivery.city` etc. — read the actual `field` names from a real error).
- Limits: at most 50 cart lines per order; quantity 1–1000.
- Submit «Оформить заказ»: disabled while pending (prevents double submit; the idempotency key is the second line of defence). Cart cleared only after `201`.
- Failure: stay on the page, keep the cart and the form values, show a message chosen by HTTP status. `409` (not enough stock): message «Некоторых товаров недостаточно на складе», refresh the lines and link back to the cart.
- After `201`: fill empty profile fields (AGENTS.md §7), go to `/orders/:id`.
- No payment section, no card fields.

### Order result / details
- Top block: order id, creation date, status label, one-line explanation, `totalAmount`. Right after creation show «Заказ создан» (not «оплачен»).
- Status labels (one module, `features/orders/order-status.ts`; unknown value → neutral «Статус: {raw}»):

| Status | Label | Note |
|---|---|---|
| `AWAITING_PAYMENT` | Ожидает оплаты | show «Оплатить до {expiresAt}»-style hint as plain text: «Заказ будет отменён, если не оплатить до {дата}» — no pay button |
| `PAID` | Оплачен | |
| `SHIPPED` | Отправлен | |
| `RETURN_REQUESTED` | Возврат запрошен | |
| `RETURNED` | Возвращён | |
| `CANCELLED` | Отменён | |
| `EXPIRED` | Срок оплаты истёк | |

- Lines from `items[]` (`productName`, `volumeMl`, `sku`, `unitPrice`, `quantity`, `lineTotal`), delivery from `delivery`. No images (the snapshot has none).
- Dev-only «Оплатить (тест)» at `AWAITING_PAYMENT` (`import.meta.env.DEV` only): `POST /api/order/dev/{orderId}/payment?success=true`, then refetch; hide it in production builds.
- Refresh: on window focus, an «Обновить» button, and bounded polling (every ~5 s, stop at `expiresAt` or after ~2 min) only while the status is `AWAITING_PAYMENT`.
- Actions (UI-hint map in the status module: cancel only at `AWAITING_PAYMENT`; return at `PAID`, `SHIPPED`; both confirmed by the owner): confirm dialog, then `POST …/cancel` or `…/return`; on `409` show a friendly message; on success replace the cached order with the response.

### Account
- Profile: first name, last name, email, phone from `GET /api/users/me`; empty values → «Не указано». Edit form → `PUT /api/users/me` with the complete object (phone `+` and 8–12 digits).
- Address (city, address line, postal code): view and edit (`PUT /api/users/me/address`); clearing allowed.
- Order history: `GET /api/order` paginated (`size` 20), rows show date, status label, total; each links to the details. Loading, empty («Заказов пока нет»), error states.
- Sign out.
- **Managers use the same cabinet.** With a manager role an extra «Управление» section appears (phase F10, see below). Until F10 starts, managers see the customer cabinet only.

### Management dashboards (phase F10 — after the storefront, each sub-stage on the owner's go-ahead)
Data tables in the «Управление» section, visible by role (a user may have several roles). Server-side pagination (`page` 0-based, `size`), loading/empty/error states, confirm dialogs for state changes, backend `409/403/404` shown as friendly text. Same design tokens; table layout must stay readable on mobile (horizontal scroll or stacked rows).

**PRODUCT_MANAGER — catalogue** (owner's wording): sees **all** products, active and inactive (backend gap Q16); adds products; deletes products; activates and hides them. Mapping to the spec: *add* = `POST /api/products` (1–10 variants, `mainImage` URL and `gallery` URLs, ≥1 scent; the product is created **inactive**); *activate* = `POST /api/products/{id}/activate` (`409` if no active variant); *hide* (= the owner's «delete», soft deletion) = `DELETE /api/products/{id}`; one button «Скрыть», no hard delete; editing a product `PUT /api/products/{id}` and variants (add `POST …/variants`, change price/active `PATCH …/variants/{sku}`) is included as decided earlier. New variants start with `inStock=false` (stock is managed by the inventory manager).

**INVENTORY_MANAGER — stock:** sees all stock items and their quantities, changes them. Table from `GET /api/inventory/stock` (filter by `productId`, `size` ≤ 100): `sku`, `productId`, `onHand`, `reserved`, `available`, `updatedAt`. Actions: set the on-hand quantity (`PUT /api/inventory/stock/{sku}/on-hand`, `409` if below the reserved units) and receive stock (`POST …/{sku}/receipts`, quantity 1–1 000 000). The stock API has no product names; show SKU and product id, optionally resolve names via `GET /api/products/{id}` (the manager token may see inactive products).

**ORDER_MANAGER — orders:** sees all orders (`GET /api/order/manage`, filter by `status`, details `GET /api/order/manage/{id}`) and, for an order in `RETURN_REQUESTED`, **confirms or rejects** the return. Confirm = `POST /api/order/manage/{id}/return/confirm`. **Reject** returns `204 No Content` (owner); path/method come from the re-exported spec (Q18); after `204` refetch the order. Shipping is intentionally not in the UI (owner).

## 2. Design

Editorial presentation of premium niche perfumery.

**Use:** warm ivory/cream/sand, restrained accent; elegant serif for headings; clean sans for UI; generous whitespace; large product photography; hairline separators; at most a soft shadow; calm 150–250 ms transitions.
**Avoid:** generic AI storefront look; dashboard look; purple/blue gradients; glassmorphism; many cards, borders and shadows; emoji as icons (use Lucide); effects that compete with photography.

### Tokens (define once in Tailwind theme / CSS variables; no raw hex elsewhere)

Contrast ratios were computed for these exact values.

| Token | Value | Use |
|---|---|---|
| `ivory` | `#FAF6EE` | page background |
| `cream` | `#F3ECDD` | alternate sections, inputs |
| `sand` | `#E6DAC3` | borders, fills — **not for text** |
| `ink` | `#2B2622` | body text (13.9:1 on ivory) |
| `muted` | `#6B6157` | secondary text (5.6:1 on ivory, 5.1 on cream; not on sand) |
| `accent` | `#8A5638` | links, focus ring, primary button fill (5.6:1 on ivory) with `ivory` text (5.6:1) |
| `danger` | `#9B3B2E` | errors (6.4:1 on ivory) |
| `success` | `#4F6B3F` | success messages (5.6:1 on ivory) |

Fonts (approved): Cormorant Garamond (headings) + Inter (UI) via `@fontsource`, Cyrillic subset; system serif/sans as fallback stacks. Type scale, spacing scale, radii (small, 2–4 px; editorial look is not pill-shaped), one shadow, breakpoints (`sm 640`, `md 768`, `lg 1024`, `xl 1280`) are tokens too. Paper-like texture: optional, a very subtle one, never behind text blocks.

### Responsive
Check at ≈375, ≈768, ≈1280. Do not just shrink the desktop layout: header collapses to a menu button, filters become a drawer, cart lines restack, checkout summary moves above/below the form, images keep their aspect ratio (reserve space to avoid layout shift).

### Accessibility
Semantic HTML (`header`, `nav`, `main`, headings in order); everything keyboard-operable; visible focus ring (`accent`); labelled fields with error text tied by `aria-describedby`; drawers/dialogs via Radix (focus trap, Esc); meaningful `alt` (product name + brand), decorative images `alt=""`; `prefers-reduced-motion` respected; no hover-only functionality; target size ≥ 44 px on touch.

### States (every data-driven view)
Loading (skeleton, no layout jump), background refetch (subtle), empty, error with retry, `401`/`403`/`404`, validation, network/service-unavailable. One shared error component, text by HTTP status, `traceId` as small "Код обращения".

## 3. Language

All UI strings in `src/lib/strings.ts`, Russian. Dates: `ru-RU` format via one helper. Prices: one formatter (`uk-UA`, `UAH`); keep it free of trailing `,00` for whole amounts (`minimumFractionDigits: 0`, `maximumFractionDigits: 2`). In tests normalise non-breaking spaces before comparing.

## 4. Tests

Unit/component (Vitest + RTL): cart merging by SKU, quantity rules, persistence, price formatter, checkout payload (no prices, only SKU + quantity + delivery), `Idempotency-Key` reuse/regeneration, cart cleared only after `201`, cart kept on failure, post-order profile fill (empty fields only, complete object), `AppError` normalisation, order status mapping incl. an unknown value, protected-route redirect, role-based links.

E2E (Playwright, gateway mocked from the real spec): browse → product; add two products; add the same SKU twice (quantity 2); reload keeps the cart; checkout with several lines; failed order keeps the cart; successful order clears it; sign-in is stubbed at the Keycloak boundary (do not automate the real Keycloak UI); account shows profile and orders; status labels for every status enum value in the spec.

## 5. Definition of done (initial version)

- Catalogue with backend filters, product page with volume variants and images through the verified contract.
- Prices in UAH everywhere through one formatter.
- Cart by SKU, persisted, refreshed from the backend, never losing lines silently.
- Keycloak sign-in/registration/logout; protected routes; the account cabinet (management dashboards are a later phase, F10).
- Checkout prefilled from profile/address; one order with several lines; idempotent; cart cleared only after `201`.
- Order page shows «created» vs the backend status; every status in the spec renders (and unknown ones).
- Account with profile, address and order history; cancel and return from the order page.
- Responsive, accessible, all states present.
- No payment, wallet, admin or other out-of-scope functionality.
- Type check, lint, tests and production build pass.
