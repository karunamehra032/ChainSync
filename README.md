# ChainSync ERP — MERN Wholesale Distribution & Order Management System

A full-stack **TypeScript MERN** (MongoDB, Express, React, Node.js) application implementing complete wholesale distribution workflows across **Admin**, **Salesman**, and **Customer (Shopkeeper)** roles.

---

## Table of Contents
1. [Architecture & Project Structure](#architecture--project-structure)
2. [Database Design (MongoDB Collections & Relationships)](#database-design)
3. [Business Workflows & Decisions](#business-workflows--decisions)
4. [Concurrency & MongoDB Transaction Handling](#concurrency--mongodb-transaction-handling)
5. [Installation & Running Locally](#installation--running-locally)
6. [Demo Login Credentials](#demo-login-credentials)
7. [API Routes & Examples](#api-routes--examples)
8. [Automated Tests](#automated-tests)

---

## Architecture & Project Structure

```text
business logistic/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── src/
│   │   ├── config/          # Environment variables & MongoDB connection / replica-set detection
│   │   ├── models/          # 11 Mongoose schemas (users, products, inventory, customers, suppliers, etc.)
│   │   ├── middleware/      # JWT auth, role authorization, Zod validation, central error handler
│   │   ├── validators/      # Zod request schemas
│   │   ├── services/        # Pure business logic & stock-safe operations
│   │   ├── controllers/     # Thin HTTP request/response adapters
│   │   ├── routes/          # Express route definitions with role guards
│   │   ├── utils/           # AppError, pagination, currency rounding, optional transaction wrapper
│   │   ├── scripts/seed.ts  # Demo dataset seeder
│   │   ├── app.ts
│   │   └── server.ts
│   └── tests/
│       └── workflows.test.ts
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── api/             # Axios instance with JWT interceptor & error extraction
        ├── context/         # AuthContext & ToastContext
        ├── components/      # Layout, StatusBadge, PaginationControls
        ├── pages/           # Role-based dashboards, catalog, inventory, orders, dispatch, invoices, payments, POs
        ├── types/
        └── utils/
```

---

## Database Design

All user logins live in **one `users` collection** distinguished by `role: 'admin' | 'salesman' | 'customer'`.

| Collection | Purpose | Key Relationships & Constraints |
|---|---|---|
| `users` | Single login & profile collection for all roles | Unique `email`, `role` (`admin` \| `salesman` \| `customer`), hashed `passwordHash` |
| `products` | Product catalog & pricing | Unique `sku`, `purchasePrice`, `sellingPrice`, `taxRate`, `lowStockThreshold` |
| `inventory` | Separate live stock balances | Unique `productId` → `products`, `physicalQuantity`, `reservedQuantity`, virtual `availableQuantity` |
| `customers` | Shopkeeper business details | Unique `userId` → `users`, `assignedSalesmanId` → `users` |
| `suppliers` | Vendor business & contact info | Unique `email` |
| `orders` | Sales orders booked for shopkeepers | `customerId` → `customers`, `salesmanId` → `users`, item price/tax snapshots |
| `salesInvoices` | Invoices issued by company to shopkeeper | Unique `invoiceNumber`, unique `orderId` → `orders`, `paidAmount`, `outstandingAmount`, `paymentStatus` |
| `payments` | Customer settlements against sales invoices | `invoiceId` → `salesInvoices`, `customerId` → `customers`, unique `(invoiceId, reference)` |
| `purchaseOrders` | Replenishment orders to suppliers | Unique `poNumber`, `supplierId` → `suppliers`, `orderedQuantity` & `receivedQuantity` per line |
| `purchaseInvoices` | Supplier bills recorded on goods receipt | Separate from `salesInvoices`; unique `(supplierId, supplierInvoiceNumber)`, `purchaseOrderId` → `purchaseOrders` |
| `stockMovements` | Immutable inventory audit log | `productId` → `products`, `movementType`, `physicalDelta`, `reservedDelta`, `performedBy` → `users` |

---

## Business Workflows & Decisions

1. **Product & Inventory Separation**:
   - Creating a product validates SKU uniqueness, creates the `Product`, creates the corresponding `Inventory` record, and writes an `opening_stock` entry to `stockMovements`.
2. **Customer & Salesman Territory Scoping (Salesman + Admin Onboarding)**:
   - Admin creates shopkeeper accounts (`User` + `Customer`) and assigns or reassigns a `salesman`.
   - Salesmen can also onboard new shopkeepers directly from the field (`POST /api/customers`), and the backend automatically locks `assignedSalesmanId` to that salesman so they can book orders immediately without waiting for Admin.
   - Backend enforces territory isolation: salesmen can only list, view, and book orders for customers assigned to them (`403 Forbidden` otherwise).
3. **Sales Order Booking (No Premature Stock Deduction)**:
   - Salesman books an order with status `pending`.
   - Product `unitPrice` and `taxRate` are snapshotted into the order items so future catalog price edits never alter historical orders.
   - Physical and reserved inventory are **not** changed when an order is merely booked, and no sales invoice is created yet.
4. **Order Approval & Stock Reservation**:
   - Available stock is computed as `physicalQuantity - reservedQuantity`.
   - Admin can approve full quantities (`approved`), approve partial quantities (`partially_approved`), or `reject`.
   - Approving atomically increments `reservedQuantity` and logs `order_reserved` in `stockMovements`.
   - Cancelling an approved/partially approved order atomically releases `reservedQuantity` and logs `order_reservation_released`.
5. **Dispatch & Delivery**:
   - Only `approved` or `partially_approved` orders can be dispatched (prevents duplicate dispatch).
   - Dispatching decrements both `physicalQuantity` and `reservedQuantity` by `approvedQuantity`, stores carrier/tracking details, and logs `order_dispatched`.
   - Delivery marks `dispatched` orders as `delivered` with receiver confirmation.
6. **Sales Invoice & Partial/Full Payments**:
   - Sales invoices can only be generated after an order is `dispatched` or `delivered`, and only one invoice per order is permitted (enforced via unique `orderId` index).
   - Payments support partial and multiple settlements against one invoice, recalculating `paidAmount`, `outstandingAmount`, and `paymentStatus` (`unpaid` → `partial` → `paid`).
   - Overpayments (`amount > outstandingAmount`) and duplicate payment references on the same invoice are rejected.
7. **Supplier Procurement (Purchase Orders & Purchase Invoices)**:
   - PO lifecycle: `draft` → `ordered` → `partially_received` → `received` (or `cancelled` before receipt).
   - Receiving goods increments `physicalQuantity`, logs `purchase_received` in `stockMovements`, updates `receivedQuantity`, and creates a `PurchaseInvoice` in `purchaseInvoices` (kept completely separate from `salesInvoices`).

---

## Concurrency & MongoDB Transaction Handling

- `withOptionalTransaction` checks `db.admin().command({ hello: 1 })` at runtime.
- **When connected to a MongoDB Replica Set / Atlas**: critical multi-document operations (product+inventory creation, order approval/reservation, dispatch, cancellation, goods receipt, and payments) execute inside full ACID `session.withTransaction(...)` transactions.
- **When connected to a Standalone local MongoDB** (where multi-document transactions are unsupported): the service layer uses **atomic conditional `findOneAndUpdate` guards** (e.g., `$expr: { $gte: [{ $subtract: ['$physicalQuantity', '$reservedQuantity'] }, qty] }` for stock reservation, `status: 'pending'` / `status: { $in: ['approved', 'partially_approved'] }` state claims for approval/dispatch, and `outstandingAmount >= amount` for payments) together with **compensation rollbacks** if a subsequent step in a multi-item operation fails. This prevents two concurrent requests from double-reserving stock, double-dispatching an order, or overpaying an invoice even without a replica set.

---

## Installation & Running Locally

### Prerequisites
- **Node.js** v18+ (tested with v22.18.0)
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

> **Windows Note:** If you have MongoDB Server installed as a Windows Service and it is stopped, start it in an elevated PowerShell/Command Prompt before seeding or starting the backend:
> ```powershell
> net start MongoDB
> ```

### 1. Configure Environment Variables
Copy the example env files:
```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

### 2. Install Dependencies
```powershell
cd backend
npm install

cd ..\frontend
npm install
```

### 3. Seed Demo Data
```powershell
cd backend
npm run seed
```
This creates:
- 1 Admin
- 2 Salesmen
- 5 Customers (with login accounts and salesman assignments)
- 5 Products with initial inventory & opening stock movements
- 2 Suppliers

### 4. Run Backend & Frontend
In terminal 1 (Backend on `http://localhost:5000`):
```powershell
cd backend
npm run dev
```

In terminal 2 (Frontend on `http://localhost:5173`):
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Demo Login Credentials

All seeded demo accounts use the password **`Demo@1234`**:

| Role | Name | Email | Password |
|---|---|---|---|
| **Admin** | System Admin | `admin@wholesale.local` | `Demo@1234` |
| **Salesman 1** | Rajesh Sharma | `salesman1@wholesale.local` | `Demo@1234` |
| **Salesman 2** | Anita Verma | `salesman2@wholesale.local` | `Demo@1234` |
| **Customer 1** | Vikram Patel (Sunrise Supermart) | `customer1@wholesale.local` | `Demo@1234` |
| **Customer 2** | Priya Nair (Metro Grocers) | `customer2@wholesale.local` | `Demo@1234` |
| **Customer 3** | Daniel Brooks (City Corner Store) | `customer3@wholesale.local` | `Demo@1234` |
| **Customer 4** | Meera Iyer (Green Valley Traders) | `customer4@wholesale.local` | `Demo@1234` |
| **Customer 5** | Carlos Mendez (Harbor Retail Mart) | `customer5@wholesale.local` | `Demo@1234` |

*(The login page also includes one-click demo fill buttons.)*

---

## API Routes & Examples

All endpoints (except `POST /api/auth/login` and `GET /api/health`) require `Authorization: Bearer <token>`.

### Authentication
- `POST /api/auth/login` — Login with `{ "email": "admin@wholesale.local", "password": "Demo@1234" }`
- `GET /api/auth/me` — Current authenticated user profile

### Dashboard
- `GET /api/dashboard` — Role-specific live metrics (`admin`, `salesman`, or `customer`)

### Users (Admin only)
- `GET /api/users?role=salesman&page=1&limit=20`
- `POST /api/users` — Create salesman/admin/user
- `PATCH /api/users/:id` — Update or activate/deactivate user

### Products & Inventory
- `GET /api/products?search=rice&page=1&limit=15` (`admin`, `salesman`)
- `POST /api/products` (`admin`) — Creates product + inventory + opening stock movement
  ```json
  {
    "name": "Extra Virgin Olive Oil (5L)",
    "sku": "OLV-EXV-05",
    "unit": "can",
    "purchasePrice": 30,
    "sellingPrice": 45,
    "taxRate": 10,
    "lowStockThreshold": 5,
    "initialStock": 20
  }
  ```
- `PATCH /api/products/:id` (`admin`)
- `GET /api/inventory` (`admin`, `salesman`)
- `GET /api/inventory/movements` (`admin`)
- `POST /api/inventory/adjust` (`admin`) — `{ "productId": "...", "delta": 10, "notes": "Cycle count" }`

### Customers & Suppliers
- `GET /api/customers` (`admin`, `salesman`, `customer` — scoped automatically)
- `POST /api/customers` (`admin`, `salesman` — auto-assigned to self when created by a salesman)
- `PATCH /api/customers/:id/assign-salesman` (`admin`) — `{ "salesmanId": "..." }`
- `GET /api/suppliers`, `POST /api/suppliers`, `PATCH /api/suppliers/:id` (`admin`)

### Sales Orders
- `GET /api/orders?status=pending&page=1` (`admin`, `salesman`, `customer`)
- `GET /api/orders/:id`
- `POST /api/orders` (`salesman`, `admin`) — `{ "customerId": "...", "items": [{ "productId": "...", "quantity": 6 }] }`
- `POST /api/orders/:id/approve` (`admin`) — Optional `{ "items": [{ "productId": "...", "approvedQuantity": 4 }] }` for partial approval
- `POST /api/orders/:id/reject` (`admin`) — `{ "reason": "..." }`
- `POST /api/orders/:id/cancel` (`admin`, `salesman` for own pending)
- `POST /api/orders/:id/dispatch` (`admin`) — `{ "carrier": "FastFreight", "trackingNumber": "FF-10023" }`
- `POST /api/orders/:id/deliver` (`admin`) — `{ "receivedBy": "Shop Manager" }`

### Sales Invoices & Payments
- `GET /api/sales-invoices` (`admin`, `salesman`, `customer`)
- `GET /api/sales-invoices/:id`
- `POST /api/sales-invoices` (`admin`) — `{ "orderId": "..." }`
- `GET /api/payments` (`admin`, `customer`)
- `POST /api/payments` (`admin`) — `{ "invoiceId": "...", "amount": 100, "paymentMethod": "bank_transfer", "reference": "TXN-001" }`

### Purchase Orders & Purchase Invoices (Admin only)
- `GET /api/purchase-orders`, `GET /api/purchase-orders/:id`, `POST /api/purchase-orders`
- `POST /api/purchase-orders/:id/submit`, `POST /api/purchase-orders/:id/cancel`
- `POST /api/purchase-orders/:id/receive` — `{ "supplierInvoiceNumber": "SUP-INV-01", "items": [{ "productId": "...", "receivedQuantity": 25 }] }`
- `GET /api/purchase-invoices`

---

## Automated Tests

The backend includes an end-to-end Vitest + Supertest + `mongodb-memory-server` test suite covering:
1. Full 15-step business workflow (product creation → customer creation → salesman order → admin approval & stock reservation → dispatch & physical inventory update → delivery → sales invoice → partial payment → customer portal verification → purchase order & goods receipt).
2. Negative & edge cases: duplicate SKU, invalid quantity, unauthorized role & unassigned customer access, insufficient stock / concurrent double-reservation guard, order cancellation releasing reserved stock, duplicate dispatch prevention, overpayment prevention, and duplicate payment reference prevention.

Run tests:
```powershell
cd backend
npm test
```
