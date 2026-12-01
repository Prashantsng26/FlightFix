# FlightFix — Aircraft Maintenance, Repair & Overhaul (MRO) Management System

FlightFix is a centralized full-stack Aircraft Maintenance, Repair & Overhaul (MRO) Management System built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, and **PostgreSQL**.

> **Academic & Operational Disclaimer**: FlightFix is an academic engineering project designed to model aviation MRO workflows, inventory control, procurement, and safety dataset analytics. All demonstration fleet records, personnel, suppliers, flight hours, and maintenance tasks are simulated. FlightFix is **not** an airworthiness certification authority and does **not** issue legally valid maintenance releases.

---

## Key Modules Implemented

1. **Authentication & RBAC** (`/login`, `/settings`): JWT-signed HTTP-only session cookies (`jose`), `bcryptjs` password hashing, and backend-enforced role permissions across 6 roles (`SYSTEM_ADMIN`, `MRO_MANAGER`, `MAINTENANCE_SUPERVISOR`, `MAINTENANCE_TECHNICIAN`, `INVENTORY_MANAGER`, `PROCUREMENT_OFFICER`).
2. **MRO Operational Dashboard** (`/dashboard`): 9 live PostgreSQL KPI cards, 7 Recharts analytical charts, date-range filtering, upcoming/overdue maintenance, low-stock alerts, and activity timeline.
3. **Aircraft Fleet Management** (`/aircraft`, `/aircraft/[id]`): Fleet registry, search/filter, add/edit/archive with active-work-order guard, and detailed aircraft profile with maintenance timeline & parts usage.
4. **Maintenance Planning & Tracking** (`/maintenance`): 8 maintenance categories, overdue alerts, list & schedule timeline views, and status progression.
5. **Work Order Management** (`/work-orders`): Validated state transitions, completion-notes & authorized-completer enforcement, labor + material cost calculation, and printable views.
6. **Spare Parts & Inventory Intelligence** (`/spare-parts`, `/inventory`): Reorder Point (ROP) and Economic Order Quantity (EOQ) calculations, batch-level serviceability & approval separation, and ACID transactional stock movements.
7. **Suppliers & Procurement** (`/suppliers`, `/procurement`): Supplier directory, multi-item purchase orders, role-restricted approval/rejection, and partial/full stock receiving.
8. **Technicians** (`/technicians`): Workforce roster, skill categories, active/completed workload, and labor hours.
9. **Aviation Defect & Safety Data** (`/defects`): FAA Service Difficulty Report (SDR) CSV import pipeline with validation, date normalization, deduplication, and `DatasetImport` provenance tracking.
10. **Analytics, Reports & Audit Logs** (`/analytics`, `/reports`, `/audit-logs`): 10 BI KPIs, Moving-Average demand forecasting, CSV/Excel/PDF exports for 9 report types, and immutable audit logs.

---

## Demonstration Login Credentials

All demonstration accounts use the password: **`FlightFix@2026`**

| Role | Email | Primary Access |
|---|---|---|
| System Administrator | `admin@flightfix.local` | Full access + User management |
| MRO Manager | `manager@flightfix.local` | Fleet, Maintenance, WO, PO Approvals, Analytics, Audit |
| Maintenance Supervisor | `supervisor@flightfix.local` | Maintenance scheduling, WO sign-off, Technicians |
| Maintenance Technician | `tech@flightfix.local` | Assigned WOs & progress updates |
| Inventory Manager | `inventory@flightfix.local` | Spare parts, Inventory batches & stock movements |
| Procurement Officer | `procurement@flightfix.local` | Suppliers, Purchase Orders & Approvals |

---

## Local Setup Instructions

### Prerequisites
- Node.js 20+ (tested on Node v26.7.0)
- PostgreSQL 16+
- Python 3 (optional, for regenerating `data/synthetic/` CSVs and ZIP)

### 1. Configure Environment Variables
```bash
cp .env.example .env
# Edit DATABASE_URL and AUTH_SECRET in .env
```

### 2. Install Dependencies & Run Database Migrations
```bash
npm install
npx prisma migrate dev
npm run db:seed
```

### 3. Run Development Server or Production Build
```bash
npm run dev       # Development server on http://localhost:3000
npm run build     # Production build
npm run start     # Production server
npm test          # Run Vitest unit tests
```

---

## Deployment (Vercel + Neon / Supabase)
1. Provision a PostgreSQL database on **Neon** or **Supabase**.
2. Set `DATABASE_URL` and `AUTH_SECRET` in Vercel Project Environment Variables.
3. Set Build Command to `npx prisma generate && npm run build`.
4. Run `npx prisma migrate deploy` and `npm run db:seed` against the hosted database.
