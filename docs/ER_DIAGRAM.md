# Entity-Relationship (ER) Diagram

This ER diagram accurately mirrors [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) and [`backend/prisma/migrations/20261220120000_init/migration.sql`](../backend/prisma/migrations/20261220120000_init/migration.sql).

It covers all 10 core domain entities (`users`, `customers`, `products`, `carts`, `cart_items`, `orders`, `order_items`, `payments`, `invoices`, `refunds`) plus 2 supporting tables (`order_status_history` for audit logging and `invoice_sequences` for concurrency-safe sequential GST invoice numbering).

```mermaid
erDiagram
    users ||--o| customers : "has profile (1:1 optional)"
    users ||--o{ order_status_history : "changes status (1:N)"
    users ||--o{ refunds : "requests (1:N)"
    users ||--o{ refunds : "processes (1:N)"

    customers ||--o{ carts : "owns (1:N)"
    customers ||--o{ orders : "places (1:N)"
    customers ||--o{ invoices : "billed on (1:N)"

    carts ||--o{ cart_items : "contains (1:N)"
    carts ||--o| orders : "converted to (1:1 optional)"

    products ||--o{ cart_items : "referenced in (1:N)"
    products ||--o{ order_items : "ordered as (1:N)"

    orders ||--|{ order_items : "contains (1:N)"
    orders ||--o{ payments : "paid via (1:N)"
    orders ||--o| invoices : "generates (1:1 optional)"
    orders ||--o{ refunds : "has (1:N)"
    orders ||--o{ order_status_history : "tracks (1:N)"

    payments ||--o{ refunds : "refunded by (1:N)"

    users {
        uuid id PK
        string email UK
        string password_hash
        string name
        UserRole role
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    customers {
        uuid id PK
        uuid user_id FK,UK
        string business_name
        string contact_name
        string email UK
        string phone
        string address_line1
        string address_line2
        string city
        string state
        varchar_2 state_code
        varchar_10 pincode
        varchar_15 gstin
        datetime created_at
        datetime updated_at
    }

    products {
        uuid id PK
        string sku UK
        string name
        string description
        string category
        string fabric_type
        int gsm
        string color
        string unit
        varchar_8 hsn_code
        decimal_5_2 gst_rate
        decimal_12_2 unit_price
        int stock_quantity
        int min_order_qty
        boolean is_active
        string image_url
        datetime created_at
        datetime updated_at
    }

    carts {
        uuid id PK
        uuid customer_id FK
        CartStatus status
        datetime created_at
        datetime updated_at
    }

    cart_items {
        uuid id PK
        uuid cart_id FK
        uuid product_id FK
        int quantity
        datetime created_at
        datetime updated_at
    }

    orders {
        uuid id PK
        string order_number UK
        uuid customer_id FK
        uuid cart_id FK,UK
        string idempotency_key UK
        OrderStatus status
        PaymentStatus payment_status
        string place_of_supply
        varchar_2 place_of_supply_code
        boolean is_intra_state
        decimal_14_2 subtotal
        decimal_14_2 total_cgst
        decimal_14_2 total_sgst
        decimal_14_2 total_igst
        decimal_14_2 total_tax
        decimal_6_2 round_off
        decimal_14_2 total_amount
        json shipping_address
        string notes
        datetime completed_at
        datetime cancelled_at
        datetime created_at
        datetime updated_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        string product_name
        string sku
        varchar_8 hsn_code
        string unit
        int quantity
        decimal_12_2 unit_price
        decimal_14_2 taxable_amount
        decimal_5_2 gst_rate
        decimal_5_2 cgst_rate
        decimal_5_2 sgst_rate
        decimal_5_2 igst_rate
        decimal_14_2 cgst_amount
        decimal_14_2 sgst_amount
        decimal_14_2 igst_amount
        decimal_14_2 total_amount
        datetime created_at
        datetime updated_at
    }

    payments {
        uuid id PK
        uuid order_id FK
        string payment_reference UK
        PaymentMethod method
        PaymentStatus status
        decimal_14_2 amount
        varchar_3 currency
        datetime paid_at
        json metadata
        datetime created_at
        datetime updated_at
    }

    invoices {
        uuid id PK
        string invoice_number UK
        uuid order_id FK,UK
        uuid customer_id FK
        datetime invoice_date
        varchar_7 financial_year
        string seller_name
        string seller_address
        string seller_state
        varchar_2 seller_state_code
        varchar_15 seller_gstin
        string customer_name
        string customer_business_name
        string customer_address
        string customer_state
        varchar_2 customer_state_code
        varchar_15 customer_gstin
        string place_of_supply
        varchar_2 place_of_supply_code
        boolean is_intra_state
        decimal_14_2 subtotal
        decimal_14_2 cgst_amount
        decimal_14_2 sgst_amount
        decimal_14_2 igst_amount
        decimal_14_2 total_tax
        decimal_6_2 round_off
        decimal_14_2 total_amount
        InvoiceStatus status
        json line_items_snapshot
        datetime created_at
        datetime updated_at
    }

    refunds {
        uuid id PK
        string refund_number UK
        uuid order_id FK
        uuid payment_id FK
        uuid requested_by_id FK
        uuid processed_by_id FK
        string idempotency_key UK
        RefundType type
        decimal_14_2 amount
        string reason
        RefundStatus status
        string admin_notes
        datetime processed_at
        datetime created_at
        datetime updated_at
    }

    order_status_history {
        uuid id PK
        uuid order_id FK
        OrderStatus from_status
        OrderStatus to_status
        uuid changed_by_id FK
        string reason
        datetime created_at
    }

    invoice_sequences {
        varchar_7 financial_year PK
        int last_number
        datetime updated_at
    }
```

## Key Relationship & Constraint Notes

- **Unique Constraints**: `users.email`, `customers.user_id`, `customers.email`, `products.sku`, `cart_items(cart_id, product_id)`, `orders.order_number`, `orders.cart_id`, `orders.idempotency_key`, `payments.payment_reference`, `invoices.invoice_number`, `invoices.order_id`, `refunds.refund_number`, `refunds.idempotency_key`.
- **Precision**: All monetary values use `DECIMAL(12,2)` or `DECIMAL(14,2)` and tax rates use `DECIMAL(5,2)`.
- **Immutability**: `invoices.line_items_snapshot` permanently captures line items, HSN codes, GST rates, and tax amounts at the time of invoice issuance.
- **Concurrency Safety**: `invoice_sequences` stores the per-financial-year counter updated atomically via `UPSERT ... INCREMENT 1` inside a PostgreSQL transaction.
