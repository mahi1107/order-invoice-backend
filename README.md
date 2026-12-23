# Order & Invoice Management Backend — Textile Manufacturing

A production-structured **Order & Invoice Management Backend** built for a fictional B2B textile manufacturing business (**Tapti Weave Textiles Pvt. Ltd.**) in **Surat, Gujarat, India**. It converts shopping carts into orders, enforces a strict order lifecycle state machine, generates concurrency-safe **GST-compliant tax invoices** (CGST/SGST for intra-state and IGST for inter-state), and manages transactional full/partial refund workflows—paired with a minimal **Next.js SSR/SSG** public catalog for SEO.

> **Disclaimer**: All business names, GSTINs, addresses, emails, and credentials in this repository are fictional demo data. GST calculation rules follow standard Indian CGST/SGST/IGST arithmetic with configurable per-product HSN codes and GST rates; this project is **not legally certified tax software**. Verify applicable HSN classifications and rates against official CBIC notifications before real-world use.

---

## Visual Deliverables (Quick Evaluator View)

### Entity-Relationship Diagram

![ER Diagram](./er-diagram.png)

### Automated Test Run (`3/3 suites, 30/30 tests passed`)

![Jest + Supertest Test Run](./test-run.png)

> **Testing Note**: Automated API integration tests (`backend/tests/api/orderInvoiceApi.test.js`) execute against an in-memory Prisma double (`backend/tests/helpers/mockPrisma.js`) because PostgreSQL is not installed locally in this development environment. Unit tests (`gstCalculator.test.js`, `orderStateMachine.test.js`) run directly against real application logic with no mocks. Live database migrations (`prisma migrate deploy`) and seeding (`npm run prisma:seed`) require a running PostgreSQL instance.

---

## 1. Problem Statement

Surat textile manufacturers deal with B2B bulk orders spanning multiple fabric categories (georgette, cotton, silk sarees, embroidered rayon, technical canvas) with **different HSN codes and GST slabs** (5%, 12%, 18%), selling both within Gujarat (intra-state) and across India (inter-state). Manual spreadsheets risk:

- Incorrect CGST/SGST vs IGST splits and floating-point rounding errors.
- Duplicate orders or double-refunds on retry.
- Non-sequential or colliding invoice numbers under concurrency.
- Invalid order status updates (e.g., modifying delivered orders).

This system solves those problems with normalised relational modeling, exact decimal arithmetic, atomic database transactions, and role-based REST APIs.

---

## 2. Key Features

- **JWT Authentication & RBAC**: `bcrypt` password hashing, JWT Bearer auth, `ADMIN`, `STAFF`, and `CUSTOMER` roles, Zod request validation, and centralised error handling.
- **Product & Cart Management**: Full product CRUD (soft delete to preserve historical order integrity), pagination/search/filtering, active cart with stock & MOQ validation, and live GST total estimation.
- **Idempotent Cart-to-Order Conversion**: Atomic Prisma transaction converts cart → order, locks cart status (`CONVERTED`), decrements stock, supports `idempotencyKey`, and snapshots line-item pricing and taxes.
- **Order State Machine**: Strictly validates transitions (`PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED`, plus `CANCELLED` before shipment), blocks edits to terminal orders, restocks on cancellation, and records every change in `order_status_history`.
- **GST-Compliant Invoicing**: Exact `decimal.js` arithmetic, intra-state CGST + SGST vs inter-state IGST, configurable GST rate per product, nearest-rupee round-off, permanent `line_items_snapshot`, and concurrency-safe sequential financial-year invoice numbering (`TW/26-27/0001`).
- **Transactional Refund Workflows**: Full and partial refunds, duplicate/excessive refund prevention, `PENDING → APPROVED → PROCESSED` (or `REJECTED`) lifecycle, and automatic recalculation of payment and order `paymentStatus`.
- **SEO-Friendly Next.js Storefront**: Statically generated homepage (`/`, SSG) and server-side rendered catalog (`/products`, `/products/[id]`, SSR) with metadata, JSON-LD structured data, `sitemap.xml`, and `robots.txt`.

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| Backend API | Node.js, Express.js (JavaScript / CommonJS) |
| Database & ORM | PostgreSQL, Prisma ORM + SQL Migrations |
| Auth & Security | JWT (`jsonwebtoken`), `bcrypt`, `helmet`, `cors` |
| Validation & Math | `zod`, `decimal.js` |
| Testing | Jest, Supertest |
| Public Frontend (SEO) | Next.js 14 (App Router, SSG & SSR) |
| Docs | Markdown, Mermaid ER Diagram |

---

## 4. Architecture & Project Structure

```text
order-invoice-backend/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   │   ├── migration_lock.toml
│   │   │   └── 20261220120000_init/migration.sql
│   │   ├── schema.prisma
│   │   └── seed.js
│   ├── src/
│   │   ├── config/          # env.js, prisma.js
│   │   ├── controllers/     # auth, product, cart, order, billing
│   │   ├── middleware/      # auth (JWT + RBAC), validate (Zod), errorHandler
│   │   ├── routes/          # Express route modules
│   │   ├── services/        # Business logic & Prisma transactions
│   │   ├── utils/           # AppError, asyncHandler, response, gstCalculator, orderStateMachine
│   │   ├── validators/      # Zod request schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── api/             # Jest + Supertest API integration suite
│   │   ├── helpers/         # In-memory Prisma test double
│   │   ├── unit/            # GST calculator & state machine tests
│   │   └── setup.js
│   ├── .env.example
│   ├── jest.config.js
│   └── package.json
├── frontend/
│   ├── app/
│   │   ├── page.js          # SSG homepage
│   │   ├── products/
│   │   │   ├── page.js      # SSR catalog listing
│   │   │   └── [id]/page.js # SSR product details + dynamic metadata
│   │   ├── globals.css
│   │   ├── layout.js
│   │   ├── robots.js
│   │   └── sitemap.js
│   ├── components/          # Header, Footer
│   ├── lib/api.js           # Backend fetch helpers
│   ├── .env.example
│   ├── next.config.js
│   └── package.json
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── ER_DIAGRAM.md
│   └── er-diagram.png       # Rendered ER diagram (original copy)
├── .gitignore
├── er-diagram.png           # Root copy for quick evaluator access
├── README.md
└── test-run.png             # Real Jest + Supertest run output screenshot
```

---

## 5. Database Schema & ER Diagram

The database contains **10 core entities** (`users`, `customers`, `products`, `carts`, `cart_items`, `orders`, `order_items`, `payments`, `invoices`, `refunds`) plus **2 supporting tables** (`order_status_history`, `invoice_sequences`).

Full Mermaid source and constraint documentation: [`docs/ER_DIAGRAM.md`](docs/ER_DIAGRAM.md).

```mermaid
erDiagram
    users ||--o| customers : "has profile"
    customers ||--o{ carts : "owns"
    customers ||--o{ orders : "places"
    customers ||--o{ invoices : "billed on"
    carts ||--o{ cart_items : "contains"
    carts ||--o| orders : "converts to"
    products ||--o{ cart_items : "in cart"
    products ||--o{ order_items : "ordered"
    orders ||--|{ order_items : "contains"
    orders ||--o{ payments : "paid via"
    orders ||--o| invoices : "generates"
    orders ||--o{ refunds : "has"
    orders ||--o{ order_status_history : "logs"
    payments ||--o{ refunds : "refunded by"
    users ||--o{ order_status_history : "changed by"
    users ||--o{ refunds : "requested/processed"
```

---

## 6. Order State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED
    PENDING --> CANCELLED
    CONFIRMED --> PROCESSING
    CONFIRMED --> CANCELLED
    PROCESSING --> SHIPPED
    PROCESSING --> CANCELLED
    SHIPPED --> DELIVERED
    DELIVERED --> [*]
    CANCELLED --> [*]
```

- Every invalid jump (e.g., `PENDING → SHIPPED` or `PROCESSING → CONFIRMED`) returns `400 INVALID_ORDER_TRANSITION`.
- Terminal statuses (`DELIVERED`, `CANCELLED`) are immutable and return `409 ORDER_IMMUTABLE`.
- Cancelling before shipment automatically restores product stock inside the same transaction.
- Every transition is appended to `order_status_history`.

---

## 7. GST Calculation Rules & Worked Examples

Seller location: **Surat, Gujarat (`stateCode = "24"`)**.

- **Intra-State** (`placeOfSupplyCode === "24"`): Tax is split equally into **CGST** (`gstRate / 2`) + **SGST** (`gstRate - cgstRate`). **IGST = 0**.
- **Inter-State** (`placeOfSupplyCode !== "24"`): Full tax is charged as **IGST** (`gstRate`). **CGST = SGST = 0**.
- **Rounding**: Per-line amounts rounded half-up to 2 decimal places (`decimal.js`); grand total rounded to nearest rupee with explicit `roundOff`.
- **Sequential Numbering**: Indian Financial Year (`YYYY-YY`, April–March), formatted as `<PREFIX>/<YY-YY>/<0001>` (≤ 16 chars per CGST Rule 46), incremented atomically via `invoice_sequences` row upsert inside a DB transaction.

### Sample Intra-State Calculation (Gujarat `24` → Gujarat `24`)

| Product | HSN | Qty × Rate | Taxable Value | GST Slab | CGST | SGST | IGST | Line Total |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Surat Viscose Georgette | `5407` | 100 × ₹145.00 | ₹14,500.00 | 5% | ₹362.50 | ₹362.50 | ₹0.00 | ₹15,225.00 |
| Schiffli Embroidered Rayon | `5810` | 20 × ₹265.00 | ₹5,300.00 | 12% | ₹318.00 | ₹318.00 | ₹0.00 | ₹5,936.00 |
| **Total** | | | **₹19,800.00** | | **₹680.50** | **₹680.50** | **₹0.00** | **₹21,161.00** |

### Sample Inter-State Calculation (Gujarat `24` → Maharashtra `27`)

| Product | HSN | Qty × Rate | Taxable Value | GST Slab | CGST | SGST | IGST | Line Total |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Schiffli Embroidered Rayon | `5810` | 10 × ₹265.00 | ₹2,650.00 | 12% | ₹0.00 | ₹0.00 | ₹318.00 | ₹2,968.00 |

---

## 8. REST API Overview

See [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) for complete request/response contracts.

| Group | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Products | `GET /api/products`, `POST /api/products`, `GET /api/products/:id`, `PUT /api/products/:id`, `DELETE /api/products/:id` |
| Cart | `GET /api/cart`, `POST /api/cart/items`, `PUT /api/cart/items/:id`, `DELETE /api/cart/items/:id` |
| Orders | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/status` |
| Payments | `POST /api/payments` |
| Invoices | `GET /api/invoices`, `GET /api/invoices/:id`, `POST /api/invoices/order/:orderId` |
| Refunds | `POST /api/refunds`, `GET /api/refunds`, `GET /api/refunds/:id`, `PATCH /api/refunds/:id/status` |

---

## 9. Refund Workflow

1. Customer (or Admin/Staff) submits `POST /api/refunds` with `orderId`, `paymentId`, `type` (`FULL` or `PARTIAL`), `amount` (required for `PARTIAL`), `reason`, and optional `idempotencyKey`.
2. Inside a database transaction, the backend verifies the payment belongs to the order, sums all non-rejected refunds already committed, rejects excessive amounts (`400 REFUND_EXCEEDS_PAYMENT`), rejects duplicate full refunds or exhausted balances (`409 DUPLICATE_REFUND`), and creates a `PENDING` refund record.
3. Admin/Staff transitions the refund via `PATCH /api/refunds/:id/status`: `PENDING → APPROVED → PROCESSED` (or `REJECTED`).
4. On `PROCESSED`, payment and order `paymentStatus` are atomically recalculated to `PARTIALLY_REFUNDED` or `REFUNDED`.

---

## 10. Setup & Run Instructions

### Prerequisites
- Node.js `>= 18`
- PostgreSQL `>= 14`

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL and a strong JWT_SECRET

npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev            # Runs API on http://localhost:5000
```

### Frontend Setup (Next.js SSR/SSG)

```bash
cd frontend
npm install
cp .env.example .env.local   # On Windows PowerShell: Copy-Item .env.example .env.local
npm run dev                  # Runs storefront on http://localhost:3000
```

For production build:

```bash
cd frontend
npm run build
npm run start
```

### Running Tests

```bash
cd backend
npm test
```

> Note: Automated API integration tests use an in-memory Prisma double (`tests/helpers/mockPrisma.js`) so the full Express + Zod + Auth + GST + State Machine + Refund pipeline can be verified even in environments without a running PostgreSQL server. Live database migrations and seed execution require a running PostgreSQL instance configured via `DATABASE_URL`.

---

## 11. Demo Seed Credentials (Fictional)

| Role | Email | Password | State / GSTIN |
| --- | --- | --- | --- |
| `ADMIN` | `admin@taptiweaves.example.com` | `Admin@12345` | — |
| `CUSTOMER` (Intra-state) | `buyer.gujarat@demo.example.com` | `Customer@12345` | Gujarat (`24`) · `24AAACN1234F1Z2` |
| `CUSTOMER` (Inter-state) | `buyer.mumbai@demo.example.com` | `Customer@12345` | Maharashtra (`27`) · `27AAACD5678G1Z9` |

---

## 12. Future Improvements

- PDF tax invoice export (`pdfkit` / Puppeteer) with QR code and amount-in-words formatting.
- E-Invoice (IRN) & E-Way Bill integration hooks for applicable turnover thresholds.
- Webhook support for real payment gateways (Razorpay / Cashfree) with HMAC signature verification.
- Credit/debit note entities for formal GST post-invoice adjustments.
- Live PostgreSQL Testcontainers suite in GitHub Actions CI.
