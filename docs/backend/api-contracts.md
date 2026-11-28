# API contracts (frontend view)

Source of truth: the OpenAPI snapshots in `docs/backend/openapi/` (`product-service.json`, `order-service.json`, `user-service.json`, `inventory-service.json`, exported 2026-11-27). Each declares `servers: "/"` = the API Gateway. Look operations up with `npm run api:op -- <path-substring>`; never read a whole snapshot. This file is a summary; if it disagrees with a snapshot, the snapshot wins — fix this file.

Refreshing snapshots is the owner's job: re-export each service's document from the gateway (`/aggregate/<service>/v3/api-docs`) and overwrite the file. The agent does not fetch them and does not guess other URLs. When a snapshot changes, update this summary.

Not for the browser, even though they appear in the snapshots: every `/internal/**` path, all `/api/inventory/**`, all `/api/order/manage/**`, `/api/order/dev/**`, and product write operations (POST/PUT/PATCH/DELETE under `/api/products`).

## Conventions (Verified)

- Gateway (dev): `http://localhost:8080`. Paths already start with `/api/...`.
- Public, token optional: `GET /api/products`, `GET /api/products/filters`, `GET /api/products/{productId}`. Everything else needs `Authorization: Bearer`.
- Pagination: `page` is 0-based; response `{ content[], page, size, totalElements, totalPages }`.
- Numbers for money (`price`, `minPrice`, `unitPrice`, `lineTotal`, `totalAmount`) are JSON numbers in UAH.
- Spec quirks to ignore: some path/header parameters carry an extra `$ref` to a shared parameter; response content type is `*/*` (parse as JSON).

## Error format (Verified: `ApiProblem`, same in all services and the gateway)

| Field | Use |
|---|---|
| `title`, `detail` | never shown to customers as-is; `detail` **never** for 5xx |
| `status` | HTTP status |
| `code` | free string, not used for messages (owner: errors are identified by the documented HTTP statuses) |
| `traceId` | may be shown as a short "Код обращения" |
| `errors[]` | `{ field, message }` → form field errors |
| `instance`, `timestamp`, `source` | not shown |

Messages are chosen by HTTP status (the statuses documented in the specs: `400, 401, 403, 404, 409, 500`), kept in one table in `lib/errors`; `409` texts are per operation. Decided by the owner; no business-code table.

Handling: `401` refresh once → retry once → sign-in; `403` no access; `404` not found; `409` business conflict (keep user input and cart); `400` validation (`errors[]` → fields); `5xx`/network → retry text + `traceId`.

## product-service (Verified)

- `GET /api/products` — query: `brand[]` (strings), `gender[]` (`UNISEX|WOMEN|MEN`), `scent[]` (`AMBER|AROMATIC|GOURMAND|WOODY|GREEN|FLORAL|AQUATIC|SPICY|FRESH|SWEET|FRUITY|FOUGERE|CITRUS|CHYPRE`), `volume[]` (ml), `priceMin`, `priceMax`, `inStock` (bool), `page`, `size` (1–100, default 20), `sort` (`NEWEST` default | `PRICE_ASC` | `PRICE_DESC` | `NAME`). OR inside one filter, AND between filters. Active products only. Prices/volumes/price sort are computed from the variants matching the filters. Array params: send repeated (`brand=A&brand=B`) — confirm against the live gateway once (Open question in progress.md if it fails).
  Item (`CatalogItemResponse`): `id, name, brand, gender, mainImage, minPrice, volumes[], inStock`.
- `GET /api/products/filters` — same query params. Returns `{ brands[{value,count}], genders[…], scents[…], volumes[{value:int,count}], price{min,max}, inStockCount }`. Counts exclude the facet's own filter; zero counts are returned.
- `GET /api/products/{productId}` — `ProductResponse`: `id, name, brand, description, gender, scentFamilies[], mainImage, gallery[], variants[], active, createdAt, updatedAt`; variant: `sku, volumeMl, price, active, inStock`. Unknown or inactive → `404` (token of a PRODUCT_MANAGER sees inactive ones).
- **Images:** `mainImage` is a URL string, `gallery` is an array of URL strings (up to 20). Use them as `<img src>` as given; no endpoint or URL building. Carousel = `mainImage` first, then `gallery` without duplicates. Handle empty/failed/missing.
- **No per-SKU lookup.** A cart line is refreshed with `GET /api/products/{productId}` and the variant picked by `sku`. A `404`, a missing variant, `active=false` or `inStock=false` marks the line unavailable.
- Customers show only variants with `active=true`.

## order-service (Verified)

- `POST /api/order` — header `Idempotency-Key` (required, ≤ 64 chars; use a UUID). Body:
  `{ items: [{ sku, quantity }] (1–50 lines, quantity 1–1000), delivery: { recipientName (≤200), recipientPhone (^\+380\d{9}$), city (≤100), address (≤300) } }` — all of `delivery` required. **No postal code, no prices.** `201` → `OrderResponse`. `409` → not enough stock for one or more SKUs (no order created). `400` → validation. Creating reserves stock synchronously.
- `GET /api/order?page&size` — own orders, `size` 1–50 (default 20). Items are `OrderSummaryResponse`: `id, userId, status, totalAmount, expiresAt, createdAt` (no lines).
- `GET /api/order/{id}` — `OrderResponse`: summary fields + `delivery{recipientName, recipientPhone, city, address}` + `items[{sku, productId, productName, volumeMl, unitPrice, quantity, lineTotal}]`. This is the **historical snapshot**: render from it, not from the catalogue. No image in the snapshot. `404` for missing or foreign orders.
- `POST /api/order/{id}/cancel` → `OrderResponse`; `409` if the status does not allow it.
- `POST /api/order/{id}/return` → `OrderResponse`; `409` if the status does not allow it or the return window has passed. The return is confirmed by a manager later.
- **Statuses (enum):** `AWAITING_PAYMENT, PAID, SHIPPED, RETURN_REQUESTED, RETURNED, CANCELLED, EXPIRED`. `expiresAt` is the deadline after which an unpaid order expires. Labels: `docs/requirements/frontend-requirements.md` §1 (Order page). Unknown values must still render.
- Payment is a stub: `POST /api/order/dev/{orderId}/payment?success=true|false` (no auth, dev only, `202`). Used only by the dev-only «Оплатить (тест)» button (`success=true`, shown when `import.meta.env.DEV` and status `AWAITING_PAYMENT`); never in a production build.

## user-service (Verified)

- `GET /api/users/me` → `{ firstName, lastName, email, phone, address{city, addressLine, postalCode} }`. Created lazily from token claims; every field may be empty/absent.
- `PUT /api/users/me` — body `{ firstName, lastName, email, phone, address{…} }`, all optional, `phone` matches `^\+[1-9]\d{7,11}$`, lengths: names ≤100, email ≤255, city ≤100, addressLine ≤255, postalCode ≤10. `400` with `errors[]`.
  **Semantics of omitted fields are not documented.** Always send the complete object (current values merged with the change) so nothing gets cleared.
- `GET /api/users/me/address`, `PUT /api/users/me/address` — one address per user; clear it by sending empty fields. Prefer `PUT /api/users/me` with the full object for post-order saves; use `/address` for the account address editor.
- Recipient name/phone are profile fields; the address has no name or phone.

## inventory-service

Not used by the storefront. Customers see only `inStock` flags from product-service.

## Management operations (phase F10 only; role-checked by the backend)

- PRODUCT_MANAGER: `POST /api/products`, `PUT /api/products/{id}`, `DELETE /api/products/{id}` (= deactivate = «hide»), `POST /api/products/{id}/activate`, `POST /api/products/{id}/variants`, `PATCH /api/products/{id}/variants/{sku}`. No endpoint lists inactive products yet (Q16).
- INVENTORY_MANAGER: `GET /api/inventory/stock` (`productId`, `page`, `size` ≤100), `GET …/{sku}`, `PUT …/{sku}/on-hand` `{onHand}`, `POST …/{sku}/receipts` `{quantity}`.
- ORDER_MANAGER: `GET /api/order/manage` (`status`, `page`, `size` ≤50), `GET /api/order/manage/{id}`, `POST …/{id}/return/confirm`. (`…/ship` exists in the spec but is intentionally not used by the UI.) Spec quirk: the list response is declared as a single `OrderResponse`, but the owner confirmed it is a paginated list; until the spec is fixed, parse it like `GET /api/order` (`content[], page, size, totalElements, totalPages`) with items shaped as `OrderResponse` — verify on the first real response. Return rejection answers `204` (owner); not in the snapshot yet (Q18).

## Still unknown (Verify when it matters)

- Whether `409` on order creation carries `errors[]` naming the SKUs.
- Owner-confirmed UI rules: cancel only at `AWAITING_PAYMENT`; return at `PAID` and `SHIPPED` (plus the backend's return window, `409` otherwise).
