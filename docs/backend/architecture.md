# Backend architecture (what the frontend needs to know)

Educational microservice project (Spring Boot, Kafka, Keycloak, MongoDB, PostgreSQL, Redis). The frontend sees **only the API Gateway** (dev `http://localhost:8080`).

| Service | Owns | Storefront relevance |
|---|---|---|
| api-gateway | Single entry point. Forwards the JWT. Unified error JSON. | The only URL the browser knows. |
| product-service | Perfumes, variants (by volume), image URLs, catalogue filters. MongoDB. | Catalogue, filters, product page. Public reads. |
| inventory-service | Stock per SKU, reservations with expiry, returns to stock. PostgreSQL. | **Not called by the browser.** Drives `inStock` and order outcome. |
| order-service | Orders, delivery and item snapshot, status lifecycle, cancel, return. PostgreSQL. | Checkout, order page, history. |
| user-service | Profile + one address per user. PostgreSQL. | Account page, checkout prefill. |
| Keycloak | Users, login/registration, roles, tokens. | Sign-in via `keycloak-js`. |
| payment | **Stub** (dev endpoint publishes a payment event). | Only a dev-only «Оплатить (тест)» button. |
| notification-service | Future. | None. |

Dropped: cart-service (the cart is client-side only).

## Asynchronous behaviour

- inventory-service publishes `SKU_IN_STOCK` / `SKU_OUT_OF_STOCK`; product-service updates the variant `inStock` flag. A restock shows up in the catalogue after a short delay; `inStock` can be stale, the order request is the real check.
- Order creation reserves stock synchronously. If it cannot, it fails with `409` and no order exists.
- An order starts unpaid with an `expiresAt` deadline. Informational flow (do not hardcode it in code): payment event → `PAID`; deadline passes → `EXPIRED`; customer cancels → `CANCELLED` (reservation released); manager ships → `SHIPPED`; customer requests a return inside the return window → `RETURN_REQUESTED`; manager confirms → `RETURNED` and units go back to stock. Statuses can change without any user action in the storefront.
- Products are created inactive; customers see a product only if product and variant are active. Deactivating the last active variant deactivates the product, so cart lines can become unavailable at any time.

## Roles

`PRODUCT_MANAGER`, `INVENTORY_MANAGER`, `ORDER_MANAGER`. Customers have none. In the later phase F10 the storefront cabinet (`/account`) gets role-dependent management dashboards (first: `PRODUCT_MANAGER` catalogue table).
