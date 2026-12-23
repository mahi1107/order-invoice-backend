# API Documentation

Base URL: `http://localhost:5000/api`

All responses follow a consistent JSON envelope:

```json
{
  "success": true,
  "message": "Descriptive message",
  "data": { ... },
  "meta": {
    "pagination": {
      "total": 10,
      "page": 1,
      "limit": 20,
      "totalPages": 1,
      "hasNextPage": false,
      "hasPrevPage": false
    }
  }
}
```

Error responses:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": {}
  }
}
```

---

## Health

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API health status check |

---

## Authentication

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Register a new `CUSTOMER` user and customer billing profile |
| `POST` | `/auth/login` | Public | Authenticate user and receive JWT Bearer token |
| `GET` | `/auth/me` | Bearer | Fetch current authenticated user and customer profile |

---

## Products

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/products` | Public (optional JWT) | Paginated listing (`page`, `limit`, `search`, `category`, `hsnCode`, `includeInactive` for Admin/Staff) |
| `GET` | `/products/:id` | Public (optional JWT) | Fetch single product details by UUID |
| `POST` | `/products` | `ADMIN` / `STAFF` | Create textile product (validates HSN code & GST slab 0/5/12/18/28) |
| `PUT` | `/products/:id` | `ADMIN` / `STAFF` | Update product details |
| `DELETE` | `/products/:id` | `ADMIN` | Soft-delete (deactivate) product to preserve historical order integrity |

---

## Cart

All cart endpoints require a valid Bearer JWT belonging to a user with a customer profile.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/cart` | Bearer | Get or create active cart with live GST breakdown |
| `POST` | `/cart/items` | Bearer | Add product `{ productId, quantity }` (validates availability, MOQ, stock) |
| `PUT` | `/cart/items/:id` | Bearer | Update item `{ quantity }` |
| `DELETE` | `/cart/items/:id` | Bearer | Remove item from active cart |

---

## Orders

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/orders` | Bearer | Convert active cart to order (`idempotencyKey`, optional `shippingAddress`, `placeOfSupply`, `placeOfSupplyCode`, `notes`) |
| `GET` | `/orders` | Bearer | Paginated order list (`status`, `paymentStatus`). Customers see only their own orders |
| `GET` | `/orders/:id` | Bearer | Full order details including items, payments, invoice, refunds, and `statusHistory` |
| `PATCH` | `/orders/:id/status` | Bearer (`ADMIN`/`STAFF` for lifecycle; `CUSTOMER` can cancel own `PENDING` order) | Transition order status via state machine |

---

## Payments & Invoices

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/payments` | `ADMIN` / `STAFF` | Record verified payment `{ orderId, method, amount, paymentReference?, autoGenerateInvoice? }`. Auto-generates GST invoice when fully paid |
| `GET` | `/invoices` | Bearer | Paginated invoice list (`financialYear`, `status`) |
| `GET` | `/invoices/:id` | Bearer | Full GST invoice with immutable line-item snapshot |
| `POST` | `/invoices/order/:orderId` | Bearer (`ADMIN`/`STAFF`, or `CUSTOMER` when `PAID`) | Idempotently generate GST invoice for an existing non-cancelled order |

---

## Refunds

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/refunds` | Bearer | Create refund request `{ orderId, paymentId, type: "FULL"|"PARTIAL", amount?, reason, idempotencyKey? }` |
| `GET` | `/refunds` | Bearer | Paginated refund list (`status`, `orderId`) |
| `GET` | `/refunds/:id` | Bearer | Refund details including requester/processor info |
| `PATCH` | `/refunds/:id/status` | `ADMIN` / `STAFF` | Transition refund status (`APPROVED`, `REJECTED`, `PROCESSED`) inside a DB transaction |
