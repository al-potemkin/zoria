# ZORIA — Admin Panel Requirements (Store Management)

> **Provenance (added by the agent, 2026-12-02).** Owner's file, copied verbatim from
> `Downloads/ZORIA___admin_panel_requirements__store_management_.md` and pasted into `docs/requirements/`
> so the stage has a durable source. Nothing below this note was edited. Read together with
> `docs/roadmap.md` §F10 (F10a / F10b / F10c) and `docs/progress.md` → "Open questions": Q16, Q18,
> Q23–Q25 record each place where this document asks for something the committed
> `docs/backend/openapi/*.json` snapshots do not describe yet. Per AGENTS.md §3 the snapshots win
> until they are re-exported, so those rows are not built on assumption.

Dec 2, 2026 · @Alex

## Goal and Scope

An employee with a manager role works with the store in the "Управление" (Management) section of the personal account (`/account`): views customer orders, maintains the catalog, and replenishes stock. The section is built only on top of APIs that already exist on the backend and invents nothing beyond them.

**Principles**

- One account area for customers and managers; panels appear by role, and one person can have several roles.
- The browser talks only to the API Gateway; `/internal/**` and `/api/order/dev/**` are not used in the admin panel.
- The backend decides everything: prices, stock, statuses, and whether an action is allowed. Hiding a button in the UI is not considered security; when the backend refuses (`403`, `409`) the UI responds with a clear message.
- The UI language is Russian, with all strings in one module; the only currency is UAH. UI strings quoted in this document are given in Russian as they must appear, with an English gloss in parentheses.

**In scope:** the products panel (PRODUCT\_MANAGER), the stock panel (INVENTORY\_MANAGER), the orders and returns panel (ORDER\_MANAGER).

**Out of scope:** hard deletion of products (there is only "Скрыть" (Hide)), uploading image files (images are set by URL), creating users and assigning roles (done in the Keycloak console), reports and analytics, a stock movement log, editing order contents, payments, notifications.

## Roles and Navigation

The "Управление" section is visible only to a user whose token (`realm_access.roles`) contains at least one of the three roles; with none of them the section does not exist at all.

| Role | Panel | What it does | Main APIs (via gateway) |
| --- | --- | --- | --- |
| PRODUCT\_MANAGER | Products | Sees all products; creates, edits, hides, and activates products; manages variants and prices | `/api/products` (list and write), `/api/products/{id}/variants` |
| INVENTORY\_MANAGER | Stock | Sees all warehouse positions, sets quantities, records receipts | `/api/inventory/stock` |
| ORDER\_MANAGER | Orders | Sees all customers' orders, opens details, ships paid orders, confirms or rejects returns | `/api/order/manage` |

**Navigation**

- In `/account`, below the customer's own data, a "Управление" block appears with tabs by the user's roles: one role means one tab, several roles mean several tabs.
- Each tab has its own URL (for example `/account/manage/products`, `/account/manage/stock`, `/account/manage/orders`) so a link can be opened and the page refreshed; a detail URL includes the identifier (`…/orders/{id}`).
- Table state (page, status filter) is kept in URL parameters, like the storefront catalog filters.
- A direct visit to a panel without the required role shows a "Нет доступа" (No access) screen without redirecting. If the backend answers `403` to a request, the same message is shown.
- Roles are read from the token at sign-in; after roles are changed in Keycloak the employee must sign out and sign in again. The "Нет доступа" text should say so.
- Without a configured Keycloak the section is not shown.

## General UI Requirements

All three panels follow the same rules so they can be built from the same blocks.

**Tables**

- Pagination is server-side only: `page` starts at 0, maximum `size` is 50 for orders and 100 for stock and products. The page size can be chosen within those limits.
- Filters and sorting are only those the API supports (order status, `productId` in stock). Text search and client-side column sorting are not implemented: they would work on a single page only and would mislead.
- Every table has loading, empty-list, and error states (the error state with a "Повторить" (Retry) button), plus a "Обновить" (Refresh) button.
- On narrow screens rows collapse into cards or the table scrolls horizontally; actions are never hidden.
- Prices and dates use the same formatters as the storefront (UAH, `ru-RU`).

**Actions and confirmations**

- A confirmation dialog is required for actions that change store visibility or customer money: hiding a product, hiding a variant, confirming or rejecting a return, setting stock below the current value. Activation and receipts need no dialog.
- While an action request is in flight, its button is disabled (double-click protection). The API has no idempotency key for manager actions, so a repeated action may return `409`.
- After a successful mutation the row is updated from the backend response (it returns the updated object) or the list is re-fetched; there are no optimistic updates.
- Success is shown as a short notification; an error is shown next to the action that caused it; form data is not lost on error.

**Errors** — the same rules as on the storefront: the message is chosen by HTTP status (400, 401, 403, 404, 409, 500), `detail` is not shown, `errors[]` on `400` is spread across the form fields, and on server errors a short reference code (`traceId`) may be shown. `409` texts are defined per operation (see the panel sections). In the admin panel `404` means "the object is no longer found, refresh the list".

**Data synchronization.** Services exchange events through Kafka, so some data is updated with a delay: a variant's `inStock` flag after a receipt, the stock row of a new variant, an order's status after payment. The UI does not treat this as an error: there is a "Обновить" button and one automatic re-read a few seconds after an action; there is no constant polling.

**Customer data and accessibility.** Customers' full name, phone, and address are visible only in the orders panel; they do not end up in logs, the page URL, or `localStorage`, and the request cache is cleared on sign-out. Dialogs are keyboard-operable, focus returns to the button that opened them, and statuses are never conveyed by color alone.

## Products Panel (PRODUCT\_MANAGER)

The catalog manager sees all products, including hidden ones, and manages their visibility, data, and variants. Storefront visibility = product is active AND variant is active; the `inStock` flag is informational only and is set by the warehouse, not by this panel.

**Products table.** Columns: thumbnail (`mainImage`), name, brand, gender, status ("Активен" (Active) / "Скрыт" (Hidden)), variants (active out of total, and volumes), updated (`updatedAt`), actions. Hidden products are visually muted. An empty list shows a "Добавить товар" (Add product) call to action. The list source is `GET /api/products`: the endpoint looks at the role in the token and, for PRODUCT\_MANAGER, also returns inactive products, at the end of the list. The response shape is unchanged; for a manager the product gets an `active` field (variants always have it). The UI does not reorder, so hidden products end up on the last pages; the panel has no "active / hidden" filter (see "API Contracts").

**Actions**

| Action | Request | UI behavior | Errors |
| --- | --- | --- | --- |
| Create product | `POST /api/products` → `201` | Form below; the product is created **hidden**, and after saving its card opens with the hint "Товар скрыт. Пополните остатки и активируйте" (Product is hidden. Replenish stock and activate) | `400` → fields; `409` → "Вариант с таким SKU или объёмом уже есть" (A variant with this SKU or volume already exists) |
| Edit general fields | `PUT /api/products/{id}` → `200` | The same fields without variants; variants are not changed by this request | `400`, `404` |
| Hide product ("delete") | `DELETE /api/products/{id}` → `204` | Dialog "Товар пропадёт с витрины. Вернуть можно активацией" (The product will disappear from the storefront. It can be restored by activating); after `204` the product is re-fetched; this is a soft delete, there is no hard delete | `404` |
| Activate product | `POST /api/products/{id}/activate` → `200` | No dialog, the row is updated from the response | `409` → "Нет активных вариантов: сначала активируйте вариант" (No active variants: activate a variant first) |
| Add variant | `POST /api/products/{id}/variants` → `201` | Form: SKU, volume, price, active; the response contains the whole product | `400`, `404`, `409` (duplicate SKU or volume) |
| Change variant price / active flag | `PATCH /api/products/{id}/variants/{sku}` → `200` | Only `price` and `active` are editable; SKU and volume do not change after creation. Hiding a variant uses a dialog | `400`, `404` |

**Product form** (limits taken from the specification; the same rules are checked in the browser, but the backend decides):

| Field | Rule |
| --- | --- |
| Name | text, up to 200 characters |
| Brand | text, up to 100 characters (a plain string, no reference list) |
| Description | text, up to 4000 characters |
| Gender | one of three: Unisex (`UNISEX`), Women's (`WOMEN`), Men's (`MEN`) |
| Fragrance type | choice from 14 fixed values (the same Russian labels as in the storefront filter), several values without repeats |
| Main image | a link (URL), up to 500 characters, with a preview; a failed preview load is a warning, not a block |
| Gallery | a list of links, up to 20, with add, remove, and reorder |
| Variants (on creation only) | 1 to 10 rows: SKU (up to 64 characters, only `A-Z a-z 0-9 . _ -`), volume in ml (an integer greater than 0), price in UAH (at least 0.01), an "active" flag; volume and SKU do not repeat within a product |

**Business rules the UI must explain**

- Deactivating the last active variant automatically hides the product: the dialog warns about it, and the card is re-fetched after the action.
- A new variant starts with `inStock=false`; its stock row appears in the warehouse with a delay (an event from product-service). Without stock an active product shows as "Нет в наличии" (Out of stock) on the storefront.
- A price change applies only to new orders: orders already created keep a price snapshot. Next to the price field there is a hint about this.
- Adding a variant and changing a price do not activate the product on their own; product activation is a separate button.

## Stock Panel (INVENTORY\_MANAGER)

The warehouse manager sees all positions (SKUs) and their quantities, sets stock, and records receipts. Everything this panel does is two actions on a table row; the backend has no movement log, so the UI has none either.

**Table** (`GET /api/inventory/stock`, up to 100 rows per page, filter by `productId`):

| Column | API field | Note for the manager |
| --- | --- | --- |
| SKU | `sku` | the position key |
| Product | `productId` + name from the catalog | the stock API has no name; for hidden products the name arrives only if the user also has the PRODUCT\_MANAGER role, otherwise SKU and `productId` are shown |
| On hand | `onHand` | physical quantity |
| Reserved | `reserved` | reserved for customers' orders |
| Available | `available` | computed by the backend, not recalculated in the browser; `0` is marked "Нет в наличии" |
| Updated | `updatedAt` | date and time of the last change |

**Actions**

| Action | Request | Rules | Errors |
| --- | --- | --- | --- |
| Replenish (receipt) | `POST /api/inventory/stock/{sku}/receipts` `{quantity}` | integer from 1 to 1,000,000, added to `onHand`; no confirmation dialog | `400`, `404` |
| Set stock | `PUT /api/inventory/stock/{sku}/on-hand` `{onHand}` | integer from 0 to 10,000,000, replaces the current value (stocktaking); if the new value is lower than the current one, confirmation is required | `400`, `404`, `409` → "Нельзя задать остаток меньше зарезервированного" (Stock cannot be set below the reserved quantity) |

- Editing is inline in the row or in a small dialog: a numeric field, `Enter` submits, `Esc` cancels. The dialog shows the current `onHand` and `reserved`.
- Both actions return the updated position and the row is updated from the response. Other rows may have changed because of new orders (`reserved`), hence the "Обновить" button.
- The `inStock` flag in the catalog changes asynchronously after the action; the panel cannot see it and does not promise an instant storefront update.
- The row for a new variant appears with a delay; on an empty list and on `404` the UI suggests refreshing the list in a few seconds.
- Warehouse stock is replenished for hidden products too: this is a normal step before activation.
- Product names are taken from the catalog. Hidden products can be read only by PRODUCT\_MANAGER: with both roles names are visible, with the warehouse role alone SKU and `productId` are shown. This is an accepted limitation, not an error.
- There is no "low stock" threshold in the panel: the API does not define one.

## Orders Panel (ORDER\_MANAGER)

The order manager sees all customers' orders and handles return requests. Apart from shipping a paid order and deciding on returns there are no other actions on an order: contents, prices, and address are not editable.

**List** (`GET /api/order/manage?status&page&size`, up to 50 per page): columns — order number (short `id`), creation date, status, total, recipient and city (if the list response contains `delivery`), payment deadline (`expiresAt`, only for "Ожидает оплаты" (Awaiting payment)). The status filter is a dropdown of all eight values plus "Все" (All); a separate "Возврат запрошен" (Return requested) button shows the queue of requests awaiting a decision. Row order is given by the backend; the specification does not describe it, so the UI does not rely on it.

**Order details** (`GET /api/order/manage/{id}`): status, dates (`createdAt`, `expiresAt`), total, delivery (recipient, phone, city, address), an items table (name, volume, SKU, price, quantity, line total), and the buyer identifier (`userId`) for support inquiries. The data is a snapshot of the order, not the current catalog and not the customer's profile.

**Statuses and what the manager can do.** Labels are the same as the customer sees on the order page (one string module); an unknown value is shown neutrally with its raw text.

| Status | Label | Manager actions in the panel |
| --- | --- | --- |
| `AWAITING_PAYMENT` | Ожидает оплаты (Awaiting payment) | view only |
| `PAID` | Оплачен (Paid) | Mark as shipped |
| `SHIPPED` | Отправлен (Shipped) | view only |
| `RETURN_REQUESTED` | Возврат запрошен (Return requested) | **Confirm return** or **Reject return** |
| `RETURNED` | Возвращён (Returned) | view only |
| `RETURN_REJECTED` | Возврат отклонён (Return rejected) | view only (terminal status) |
| `CANCELLED` | Отменён (Cancelled) | view only |
| `EXPIRED` | Срок оплаты истёк (Payment expired) | view only |

**Return actions**

- "Подтвердить возврат" (Confirm return) — `POST /api/order/manage/{id}/return/confirm` → `200` with the updated order. Dialog: "Возврат будет подтверждён, товар вернётся на склад" (The return will be confirmed, the goods will go back to the warehouse); this is what the backend does on `RETURNED`, and stock is updated with a delay. `409` → "Возврат нельзя подтвердить: статус заказа изменился" (The return cannot be confirmed: the order status has changed); after it the order is re-fetched.
- "Отклонить возврат" (Reject return) — `POST /api/order/manage/{id}/return/reject` (works like `confirm` with the opposite effect; logic in order-service). Expected response: `200` with the updated order; if there is no body (`204`), the order must be re-fetched after the response. After a successful rejection the order gets the status `RETURN_REJECTED`; it is a terminal status and the order has no further transitions. The status is still taken from the backend; the UI does not set it itself. Dialog: "Запрос на возврат будет отклонён. Решение окончательное: заказ останется без возврата" (The return request will be rejected. The decision is final: the order stays without a return). `409` → "Возврат нельзя отклонить: статус заказа изменился" (The return cannot be rejected: the order status has changed); after it the order is re-fetched. No rejection reason is entered: the backend does not accept one.
- Both actions are shown only for `RETURN_REQUESTED`; the final decision stays with the backend.
- The buttons are available from both the list and the order details; from the list, the order contents are opened first so the manager sees exactly what is being returned.

**Shipping a paid order**

- "Отметить отправленным" (Mark as shipped) — `POST /api/order/manage/{id}/ship` → `200` with the updated order. The button is visible only for `PAID`, in both the list and the order details.
- Confirmation dialog: "Заказ будет помечен как отправленный, клиент увидит статус «Отправлен»" (The order will be marked as shipped, the customer will see the status "Shipped"). `409` → "Заказ нельзя отправить в текущем статусе" (The order cannot be shipped in its current status); after it the order is re-fetched.
- After shipping, the customer can request a return (`SHIPPED`), so the returns queue is also replenished from shipped orders.

## API Contracts

This section lists the operations the admin panel relies on. The source of truth is the services' OpenAPI specifications: when they disagree with this document, the fresh specification wins and this document is corrected. The requirements were checked against the snapshots dated 27.11.2026; three backend changes made later (marked "new") are not reflected in the snapshots.

| Operation | Status | Notes |
| --- | --- | --- |
| Create, edit, hide, activate a product; add and edit a variant | in snapshot | — |
| Product list `GET /api/products` | changed (new) | Looks at the role in the token. PRODUCT\_MANAGER also gets inactive products, at the end of the list, and the `active` field on the product; without a manager role the `active` field is absent from the response. Response shape and pagination are unchanged. The same path serves the storefront, so a signed-in manager sees hidden products in the public catalog too: this is intended, and the storefront filters nothing |
| Stock list, receipt, set stock | in snapshot | The response has no product name or variant volume. A hidden product is returned by `GET /api/products/{id}` only to PRODUCT\_MANAGER, so full names are seen by an employee with both roles; the panel does not adapt to the warehouse role alone |
| Order list and details `GET /api/order/manage`, `…/{id}` | in snapshot, with an inaccuracy | The list response is described as a single order, but it is actually a paginated list. The element shape (full with `delivery` and `items`, or short) is verified against the first real response |
| Return confirmation `POST /api/order/manage/{id}/return/confirm` | in snapshot | — |
| Return rejection `POST /api/order/manage/{id}/return/reject` | new | Logic in order-service; works like `confirm` with the opposite effect. After rejection the order gets the terminal status `RETURN_REJECTED` (a new value). No reason is passed in the body |
| Order shipping `POST /api/order/manage/{id}/ship` | in snapshot | Used: the button for `PAID` |

Once fresh specifications for the product, inventory, order, and user services are exported, the "new" rows count as confirmed. During development, verify separately: the element shape of the order list; that the product's `active` field arrives only with a manager role (test with a token with the role and without); and that `reject` responds `200` with the order (the UI also handles the `204` case).

## Decisions Made

- **Order shipping.** The "Mark as shipped" button is needed, shown for `PAID`, with confirmation; `409` → "Заказ нельзя отправить в текущем статусе".
- **Manager's product list.** There is no separate endpoint: `GET /api/products` by role in the token. There is no "active / hidden" filter and no search.
- **Storefront.** A manager sees hidden products in the public catalog; this is fine.
- **Return rejection.** The endpoint is in order-service, no reason is given, the terminal status is `RETURN_REJECTED`.
- **Product names in stock.** The backend does not change; names of hidden products are visible to an employee with both INVENTORY\_MANAGER and PRODUCT\_MANAGER roles, and with the warehouse role alone SKU and `productId` are shown. We assume employees have several roles at once: an administrator with a single role is a flaw of role separation, not a scenario to support.
- **Multiple roles.** Tabs by role in one section; no links between panels.
- **Search.** No search for now (order by number or phone, product by name, stock by SKU). Only the order filter by status and the stock filter by `productId` exist.

## Acceptance Criteria

The section is done when every item holds; verified by automated tests against gateway mocks and a manual pass against the real backend.

**Access**

- Without a role the "Управление" section does not exist, and a direct panel URL shows "Нет доступа".
- A role sees only its own panel; with several roles there are several tabs.
- A `403` from the backend is shown as a clear message, without technical details.

**Products**

- A product is created hidden; a duplicate SKU or volume shows a clear `409` error, and form data is not lost.
- Form fields and limits match the specification; `errors[]` are shown at the right fields.
- In the product list hidden products come last, are muted, and are marked "Скрыт"; the UI does not change row order.
- A product can be hidden and activated; activation without active variants gives a clear message.
- When the last active variant is hidden, the dialog warns that the product will be hidden too.
- The SKU and volume of an existing variant cannot be changed in the UI.

**Stock**

- A receipt accepts an integer from 1 to 1,000,000, setting stock accepts 0 to 10,000,000; the row is updated from the response.
- Setting stock below the reserved quantity gives a clear `409` error message, and the value does not change.
- Reducing stock requires confirmation.
- The product name is shown when it could be obtained; for a hidden product without the PRODUCT\_MANAGER role, SKU and `productId` are shown, with no error.

**Orders**

- The list is paginated and the status filter is kept in the URL; each of the eight status values is displayed, and an unknown one too.
- The return buttons are visible only for `RETURN_REQUESTED`; after confirmation or rejection the status in the UI is current: taken from the response, or, if there is no body (`204`), from a re-fetch of the order.
- A `409` on confirmation or rejection shows a clear message and re-fetches the order.
- The "Mark as shipped" button is visible only for `PAID`; after `200` the status in the UI is `SHIPPED`, and a `409` shows a clear message and refreshes the order.

**General**

- Tables are readable at 375, 768, and 1280 px, and all actions are keyboard-accessible.
- Required tests: role-based access, form validation, every `409`, a double click does not send two requests, cache cleared on sign-out.
