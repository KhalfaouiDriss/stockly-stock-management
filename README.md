# Stockly

**Every item. Every location. Every movement — under control.**

A local inventory workspace for independent shops, warehouses, studios, and distributors. Stockly tracks products, suppliers, locations, purchases, stock balances, and an immutable movement history in PostgreSQL. It opens directly into the owner workspace, without a login or external services.

![Stockly overview](docs/screenshots/overview.png)

## Quick start

Requirements: **Node.js 22.12+**, npm, Docker Engine with Docker Compose v2, and available local ports **5433**, **4000**, and **5174**. Development and testing were verified with Node 24 and PostgreSQL 17.

```bash
# Optional: defaults work without this file.
cp .env.example .env

# Install dependencies, start PostgreSQL, migrate, and load the demo.
npm run setup

# Start API and UI together.
npm run dev
```

Open **http://localhost:5174**. API health: **http://localhost:4000/api/health**.

`setup` includes `db:seed`: use it on a new demo installation. For an existing workspace, use `npm ci && npm run db:up && npm run db:migrate`, then `npm run dev`, to preserve records.

On Linux/macOS you can keep development services running after closing your terminal:

```bash
npm run dev:background
npm run dev:status
npm run dev:stop
```

Background process IDs and logs are stored in ignored `.run/`. PostgreSQL has its own Docker restart policy and named volume; `dev:stop` only stops the API and UI started by this helper.

## What works

- **Overview:** live cost and retail valuations, units, replenishment alerts, open orders and stock health; 14/30/90-day in/out charts, category distribution, location values, recent movements, and top products.
- **Inventory:** searchable SKU/name/barcode directory, category/location/status filters, sorting, pagination, card/table views, product creation/editing, confirmed archive and restore, per-location balances and movement history.
- **Stock operations:** receipts, withdrawals, exact counts, and paired location transfers. Insufficient stock produces a clear error without changing either balances or history.
- **Locations and suppliers:** create/edit directories, stock breakdowns, contact details, lead times, assigned product counts, and open order counts.
- **Purchase orders:** multiple lines, supplier-specific products, draft/ordered/partially received/received/cancelled states, partial or full receiving, cancellation confirmation, and a printable order.
- **Movement ledger:** immutable entries with reason, reference, signed quantity, resulting balance, and timestamp; searchable and filterable by type, product, location, and inclusive date range.
- **Reports:** valuation by category/location, reorder suggestions, movement summaries, and real inventory/movement CSV downloads with spreadsheet-formula escaping.
- **Settings:** business name, currency code/symbol, date format, and the default reorder point, persisted in PostgreSQL. Currency changes display only; they do not convert prices.
- **Everyday UX:** Ctrl/Cmd+K navigation and product search, quick actions, keyboard-operable dialogs, toasts, skeletons, empty/error states, focus styling, and responsive mobile navigation.

![Inventory directory](docs/screenshots/inventory.png)

## Design

Warm ivory surfaces, forest-green navigation, pale lime highlights, and muted terracotta status accents give the workspace an editorial feel. Locally bundled **Fraunces** headings pair with **DM Sans** interface text. Lucide icons, CSS illustrations, compact charts, and subtle transitions require no image service, remote font service, or paid API. Wide tables scroll within their panels on small screens; the whole page remains within the viewport. Purchase-order print CSS removes navigation and receiving controls.

## Commands

| Command                           | Purpose                                                                    |
| --------------------------------- | -------------------------------------------------------------------------- |
| `npm run setup`                   | Install, start database, migrate, and **replace demo data**                |
| `npm run db:up`                   | Start the PostgreSQL container and wait for health                         |
| `npm run db:down`                 | Stop/remove container; retain its named volume                             |
| `npm run db:migrate`              | Apply checked-in migrations and install the ledger guard                   |
| `npm run db:seed`                 | **Replace all workspace records** with deterministic demo fixtures         |
| `npm run db:generate`             | Generate a Drizzle migration after changing the schema                     |
| `npm run dev`                     | Run API and UI together in the foreground                                  |
| `npm run dev:background`          | Start detached development processes and check readiness                   |
| `npm run dev:stop` / `dev:status` | Manage the helper's development process                                    |
| `npm test`                        | Real-Postgres integration tests in an isolated temporary database          |
| `npm run test:production`         | Smoke-test built API/UI on the configured ports (stop dev services first)  |
| `npm run test:a11y`               | Run axe accessibility checks on pages and dialogs against the running demo |
| `npm run screenshots`             | Refresh desktop and mobile screenshots from the running workspace          |
| `npm run test:browser`            | Chromium checks against the running UI/API; creates test fixtures          |
| `npm run typecheck`               | Check server and client TypeScript                                         |
| `npm run build`                   | Compile the API and create an optimized Vite bundle                        |
| `npm run format` / `format:check` | Format or verify source/document formatting                                |

## Configuration

Put overrides in the root `.env`; do not commit it. The supplied values are for local development.

| Variable                   | Default                               | Use                                                   |
| -------------------------- | ------------------------------------- | ----------------------------------------------------- |
| `DATABASE_URL`             | Local Stockly PostgreSQL on port 5433 | API, migration, seed, and integration test connection |
| `POSTGRES_USER`            | `stockly`                             | Container database role                               |
| `POSTGRES_PASSWORD`        | `stockly_local`                       | Local container password                              |
| `POSTGRES_DB`              | `stockly`                             | Container database name                               |
| `DB_PORT`                  | `5433`                                | PostgreSQL host port                                  |
| `API_PORT`                 | `4000`                                | API listen port and Vite proxy destination            |
| `CLIENT_PORT`              | `5174`                                | UI listen port and allowed browser origin             |
| `BROWSER_BASE_URL`         | `http://127.0.0.1:5174`               | Optional smoke-test target                            |
| `PLAYWRIGHT_BROWSERS_PATH` | `.playwright` for browser checks      | Project-local browser installation                    |

If you change database credentials or `DB_PORT`, update `DATABASE_URL` accordingly. Docker's initialization variables only take effect when creating a new volume. Restart API/UI after changing environment settings. Both listen on loopback; PostgreSQL is mapped to `127.0.0.1:5433`.

## Demo data and reset

**Atlas & Oak Supply Co.** has 34 specialty goods across six categories, six suppliers, and three locations: Shoreditch Store, Hackney Warehouse, and Bristol Studio. Four products have low stock, two are out of stock, and six purchase orders cover all five statuses. One order is partially received and ready for further receiving. The seed creates 514 reconciled movements spanning the previous 60 days.

```bash
# Destructive to this workspace's records. Keep a backup of anything you need.
npm run db:seed
```

Seeding runs in one transaction, resets identifiers, and reproduces the same catalog and balances. Dates are relative to the day of the run so charts remain useful. It is an explicit development command; there is no destructive reset button in the UI. Re-running migrations preserves records. `docker compose down` retains `stockly_data`; adding `--volumes` would remove it.

## Verification

Start PostgreSQL, then run:

```bash
npm test
npm run typecheck
npm run build
npm run format:check
```

The test harness creates a uniquely named `stockly_test_*` database using the local PostgreSQL role, applies migrations, seeds it, runs integration tests, and drops only that temporary database in `finally`. A guard refuses to seed any other database from the test suite. The supplied Docker role can create databases. Directly running the server's Vitest command is intentionally unsupported; use root `npm test`.

Coverage includes product create/read/update/archive/restore, directories and settings, invalid input/foreign keys, exact decimal order totals, stock in/out/count, concurrent withdrawals, paired transfer atomicity and rollback, opposite-direction transfers, immutable SQL ledger protection, PO status transitions, partial/full receiving, concurrent receiving, over-receipt and multi-line rollback, filtering/pagination, analytics, and CSV downloads.

For real browser verification, leave API/UI running and install Chromium into this repository:

```bash
PLAYWRIGHT_BROWSERS_PATH=.playwright npx playwright install chromium
npm run test:browser
npm run test:a11y
```

The script visits all eight pages at desktop, tablet, and mobile widths, checks for page overflow and unexpected console/server errors, and performs create/edit, stock, transfer, PO, archive/restore, settings, command-palette, and CSV workflows. It saves screenshots under `docs/screenshots` and test artifacts under `.run`. **It adds uniquely identified browser fixtures to the target workspace** and restores the settings it changed; use only on a demo workspace. Run `npm run db:seed` afterward if you want the original demo back. On a minimal Linux machine, Playwright may report missing system libraries; install the packages listed in its diagnostic before rerunning.

To verify the compiled API and built client on the same configured ports:

```bash
npm run build
npm run dev:stop
npm run test:production
npm run dev:background
```

This read-only check starts the compiled API and Vite preview, visits all eight pages, checks console errors, and stops only its own processes afterward. It refuses to overwrite an existing port owner. Restart development services afterward even if a check fails.

## Architecture

```text
client/src/
  App.tsx, context.ts       Workspace shell, settings formatting, shared actions
  Dashboard.tsx            Live charts and stock overview
  Inventory.tsx, Pages.tsx  Directories, ledger, purchasing, reports, settings
  Dialogs.tsx, ui.tsx       Forms, details, command palette, shared UI primitives
  api.ts, types.ts          API boundary and response models
  styles.css               Tokens, layouts, responsive and print styles
server/src/
  app.ts, index.ts          Express middleware, startup, graceful shutdown
  routes/                  REST handlers and Zod validation
  services/                Stock/PO transactions, queries, business errors
  db/                      Drizzle schema, PostgreSQL pool, migrations, seed
server/drizzle/            Checked-in SQL migrations and Drizzle metadata
server/test/               Integration tests
scripts/                   Test isolation, browser verification, local processes
```

React Query invalidates workspace, detail, ledger, and analytics queries after mutations. It also refreshes on window focus and polls every 30 seconds for changes made in another tab. Dashboard aggregates use a consistent read-only PostgreSQL snapshot. Stock transactions lock inventory rows; PO receipts lock their order and update stock, received quantities, and status together. PostgreSQL constraints prevent negative inventory, and a trigger disallows ledger updates/deletes. Money is stored as `numeric(14,2)` and authoritative valuations/order totals are calculated in SQL.

The API uses camelCase fields for mutation bodies and Drizzle mutation responses. Aggregate/read models use database-style snake_case, with documented nested inventory keys. See [API reference](docs/API.md) and [implementation decisions](docs/DECISIONS.md).

## API at a glance

All routes are under `/api`. Validation errors return `400`, missing records `404`, stock/status conflicts `409`, and unexpected failures `500`, with `{ "error": "message" }` bodies.

| Resource                                    | Operations                                     |
| ------------------------------------------- | ---------------------------------------------- |
| `/health`, `/workspace`                     | Health check and consistent workspace snapshot |
| `/products`, `/products/:id`                | List, detail, create, replace fields           |
| `/products/:id/archive`                     | Archive or restore                             |
| `/categories`                               | List/create categories                         |
| `/suppliers`, `/locations`                  | List/create; `PUT /:id` edits                  |
| `/stock/adjust`, `/stock/transfer`          | Transactional stock changes                    |
| `/movements`                                | Filtered, paginated immutable ledger           |
| `/orders`, `/orders/:id`                    | List/create/detail purchase orders             |
| `/orders/:id/receive`, `/orders/:id/status` | Receive lines and transition order status      |
| `/analytics/trend`, `/analytics/summary`    | In/out trend and movement aggregates           |
| `/settings`                                 | Read/update business profile                   |
| `/export/inventory`, `/export/movements`    | CSV downloads                                  |

## Troubleshooting and scope

- **Cannot connect to Docker:** start Docker and ensure your account can use it; check `docker compose ps` and `docker compose logs db`.
- **Workspace unavailable:** inspect `http://localhost:4000/api/health` and `.run/dev.log`; run migrations and seed on a fresh database.
- **Port already in use:** the UI uses strict port selection and will not silently move. Stop only the conflicting Stockly process, or change the ports consistently in `.env`. No service uses host ports 5173, 3001, or 5432.
- **Empty charts:** select 90 days, or seed a demo database. Transfers are excluded from business-wide in/out trends because they do not change total stock.
- **Receiving fails:** the order must be ordered or partially received, the quantity must fit the outstanding balance, and its products must be active. Restore an archived product before receiving it.
- **Test database creation denied:** use the supplied local container role or a development role with `CREATEDB`; the test runner does not fall back to clearing your actual workspace.
- **Built UI:** `npm run build` writes `client/dist` and `server/dist`. Run `npm start -w server` and `npm run preview -w client` to preview the built artifacts locally; the API must remain available for the proxy. The dev-server helper runs development builds.
- **MVP boundaries:** whole-number stock quantities (including kg/litre), one business and display currency, catalog-cost valuation rather than FIFO/weighted cost, no tax/discount/shipping model, no authentication or internet deployment, and no third-party communications. Archiving retains physical stock and its value; historical supplier/location/ledger records are retained rather than hard-deleted.
- **Dependency audit:** runtime dependencies have no reported audit findings. Drizzle Kit's development-only legacy loader brings moderate esbuild advisories; it is used only for migration generation, never as an exposed server. See the checked-in audit report and decisions document. The test runner was upgraded to remove its critical findings.
