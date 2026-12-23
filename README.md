# Stockly

**Every item. Every location. Every movement — under control.**

Stockly is a React 19 / Vite / TypeScript inventory workspace backed by an Express TypeScript API and PostgreSQL. It tracks products, locations, suppliers, purchase orders, stock balances, and an immutable movement ledger.

**A fresh installation is empty.** Migrations insert only the default business-settings row. They do not create categories, suppliers, locations, products, orders, inventory levels, or movements. Demo data is an explicit local-development option.

![Empty Stockly workspace](docs/screenshots/empty-overview.png)

## Vercel → Supabase cutover

Follow [the deployment runbook](docs/VERCEL-SUPABASE.md) for the exact environment-variable swap, schema initialization, redeployment, validation, and rollback steps. The app connects through its server-side `DATABASE_URL`; Supabase API keys are not needed.

```bash
# Schema only; verifies one settings row and zero business records.
npm run db:init -- --env-file=/tmp/supabase-env.txt --session-pooler

# Read-only check, with no seeding or mutation.
npm run db:verify -- --env-file=/tmp/supabase-env.txt --session-pooler --empty
```

The env file is parsed as dotenv data and never committed or printed. `--session-pooler` changes the supplied Supabase shared-pooler connection to port 5432 for migrations; Vercel runtime uses the transaction pooler on 6543. Verified TLS is enabled, with Supabase's public root CA bundled for its recognized hosts.

## Local quick start

Requirements: Node.js 22.12+, npm, Docker Engine with Compose v2, and available local ports 5433, 4000, and 5174.

```bash
cp .env.example .env  # optional; local defaults work without a file
npm run setup        # install, start Docker PostgreSQL, migrate; never seed
npm run dev
```

Open **http://localhost:5174**. API health: **http://localhost:4000/api/health**. Local PostgreSQL listens on **5433**. The existing named volume is preserved by `db:down`.

For an existing checkout, `npm ci && npm run db:up && npm run db:migrate` preserves records and the business profile. `db:init` is intended for a fresh database: it verifies emptiness, but never deletes existing data if that verification fails.

On Linux/macOS, `npm run dev:background` starts detached API/UI processes; `npm run dev:status` and `npm run dev:stop` manage them. Logs are in ignored `.run/dev.log`. Docker's database lifecycle is separate.

## Onboard your business

1. Open **Settings** and enter the real business name, currency, date format, and default reorder point.
2. Create a **category** from Settings or the overview setup panel.
3. Add your first **supplier** and **location**.
4. Create a **product**, assign its category/supplier, and set cost, price, unit, and reorder point.
5. Use **Receive stock** or a purchase order to record actual inventory. Transfers require two locations.

There are no fake owner names, company initials, addresses, product records, or seeded categories in a fresh workspace. Forms explain missing prerequisites and link to the setup action. Empty dashboards show zero values and an unmeasured health score. Empty exports contain CSV headers only. Every saved record belongs to your actual workspace.

## Features and design

- **Overview:** cost/retail value, units, low-stock count, open orders, stock health, category/location valuation, 14/30/90-day movement charts, recent activity, and setup/stock actions.
- **Inventory:** name/SKU/barcode search; category/location/status filters; sorting, pagination, card/table views; create/edit/archive/restore; per-location stock and movement history.
- **Stock:** receipt, withdrawal, exact-count adjustment, and atomic paired transfers. Negative stock is rejected without partial writes.
- **Directories:** create/edit suppliers and locations; contact information, lead times, inventory breakdowns, product counts, and open orders.
- **Purchasing:** supplier-specific multi-line orders; draft, ordered, partial, received, and cancelled states; full/partial receiving; confirmed cancellation and printing.
- **Reports:** live valuation, reorder suggestions, movement summaries, and complete CSV exports with spreadsheet-formula escaping.
- **Settings:** real business profile and category creation, persisted in PostgreSQL. Currency changes formatting, not prices or exchange rates.
- **UX:** warm ivory surfaces, forest sidebar, lime highlights, locally bundled Fraunces/DM Sans, Lucide icons, responsive navigation, Ctrl/Cmd+K, accessible forms/dialogs, toasts, empty/error states, and print styles.

## Commands

| Command                                              | Purpose                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run setup`                                      | Install dependencies, start local DB, migrate; no demo data                          |
| `npm run db:up` / `db:down`                          | Start/stop Docker PostgreSQL, retaining its volume                                   |
| `npm run db:migrate`                                 | Apply pending schema/default-settings migrations; preserve records                   |
| `npm run db:init -- [options]`                       | Migrate and verify an empty database                                                 |
| `npm run db:verify -- [options]`                     | Read-only schema/settings/ledger/count verification                                  |
| `npm run db:generate`                                | Generate a schema migration with Drizzle Kit                                         |
| `npm run db:seed:demo`                               | **Destructive local-only** demo reset; refuses remote/Vercel/production targets      |
| `npm run dev`                                        | Start API and UI together                                                            |
| `npm run dev:background` / `dev:stop` / `dev:status` | Manage background development services                                               |
| `npm test`                                           | Real-Postgres empty-workspace, config, and transactional integration tests           |
| `npm run test:empty:browser`                         | Empty-page, accessibility, and first-record workflows in a disposable local database |
| `npm run test:browser`                               | Legacy seeded-demo browser workflows; only for an explicit local demo                |
| `npm run test:a11y`                                  | Accessibility checks against a running populated workspace                           |
| `npm run test:production`                            | Read-only smoke test of built API/UI; stop dev services first                        |
| `npm run typecheck` / `build`                        | TypeScript checks / compiled API and Vite bundle                                     |
| `npm run format` / `format:check`                    | Format/check code and documentation                                                  |

`db:init` and `db:verify` accept `--env-file=/absolute/path`. `--session-pooler` is only for Supabase shared-pooler URLs. `db:verify -- --empty` additionally requires all eight business-data tables to be empty. Default verification accepts real business data and does not alter it.

## Environment variables

| Variable                                            | Purpose / default                                                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                      | Runtime Postgres connection; required on Vercel/in production; local Docker fallback in development |
| `DIRECT_URL`                                        | Optional connection to the same database for migrations and verification                            |
| `DATABASE_URL_UNPOOLED`                             | Migration alias used if `DIRECT_URL` is absent                                                      |
| `DB_POOL_MAX`                                       | Runtime pool size, 1–20; default 3 on Vercel, 12 locally; migration pool always 1                   |
| `DATABASE_SSL_CA`                                   | Optional PEM CA override, accepting real or escaped newlines                                        |
| `TEST_DATABASE_URL`                                 | Test server connection; defaults to local Docker, never hosted `DATABASE_URL`                       |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Docker initialization values; see `.env.example`                                                    |
| `DB_PORT`                                           | Local Docker host port, 5433                                                                        |
| `API_PORT`, `CLIENT_PORT`                           | Local API/UI ports, 4000 and 5174                                                                   |
| `PORT`, `HOST`                                      | Hosting-provided server listener overrides                                                          |
| `BROWSER_BASE_URL`                                  | Optional existing-workspace browser-test target; never use Production for mutating scripts          |
| `PLAYWRIGHT_BROWSERS_PATH`                          | Project-local Chromium installation, default `.playwright`                                          |

Changing Docker credentials/port requires updating the local URL too; initialization variables do not rewrite an existing volume. Do not use `VITE_DATABASE_URL` or expose credentials to the client. `.env*`, `.vercel/`, and the supplied Supabase env file are ignored by git.

## Tests

```bash
npm run db:up
npm test
PLAYWRIGHT_BROWSERS_PATH=.playwright npx playwright install chromium
npm run test:empty:browser
npm run typecheck
npm run build
npm run format:check
```

Tests use uniquely named temporary databases in local PostgreSQL. They migrate without seeding first and verify all empty read endpoints, settings preservation, zero-value analytics, header-only exports, and first-record onboarding. Separate tests cover seeded transaction scenarios, negative-stock rejection, concurrency, transfer rollback, PO receiving and rollback, immutable history, and exports beyond 10,000 rows. The seeded fixtures exist only inside temporary databases during these tests.

The empty browser harness starts isolated API/UI servers on temporary loopback ports, visits all eight pages at desktop and mobile widths, checks axe accessibility and console errors, then creates its first records through the UI. It shuts down its own processes and drops its temporary database. Existing local and hosted workspaces are untouched. See `docs/empty-verification.json` and `docs/supabase-verification.json` for this cutover's checks.

To check compiled artifacts: `npm run build`, stop foreground/background dev services, run `npm run test:production`, then restart development services. This production smoke check is read-only and stops the preview processes it starts.

## Optional local demo

Only on a disposable local development database:

```bash
npm run db:seed:demo
```

This deliberately replaces local records with the fictional Atlas & Oak catalog. `db:seed` remains a compatibility alias. The server-side seed guard requires explicit opt-in, a loopback database host, and a non-production/non-Vercel process. Remote URLs are refused even with opt-in. Never use demo commands in deployment pipelines. No seeding occurs during setup, migration, build, startup, or requests.

## Architecture and decisions

`client/src/` holds the workspace shell, pages, dialogs, API boundary, and design tokens. `server/src/routes/` validates requests with Zod; `services/` contains transactional stock/order logic and read models; `db/` holds connection configuration, schema, migrations, verification, and optional guarded seed. Checked-in SQL lives in `server/drizzle/`.

React Query refreshes the workspace and related queries after mutations and polls every 30 seconds. Inventory and PO writes lock affected rows and commit ledger/stock/status changes atomically. PostgreSQL constraints prohibit negative inventory and a trigger rejects ledger updates/deletes. Money is `numeric(14,2)` with authoritative totals calculated in SQL. See [API reference](docs/API.md) and [decisions](docs/DECISIONS.md).

## Troubleshooting and boundaries

- **No records after setup:** expected. Follow the real onboarding steps; do not seed Production.
- **Workspace unavailable:** check `/api/health`, environment scope, and migrations. The settings row comes from migrations, not a seed.
- **TLS error:** Supabase's public CA is bundled; for a changed/custom CA use `DATABASE_SSL_CA`. Do not disable verification.
- **Direct connection inaccessible:** use the session-pooler migration option; keep transaction pooling for Vercel runtime.
- **`db:init` says not empty:** it did not delete anything. Point at the intended fresh database; use ordinary migrations for an existing workspace.
- **Vercel still shows Neon data:** verify the Production/server-service `DATABASE_URL`, remove old overrides, and redeploy after saving it. Existing deployments retain their original environment.
- **Tests cannot create databases:** start Docker or provide a local test role with `CREATEDB`. Tests never clear the actual workspace as a fallback.
- **Scope:** the existing shared-workspace access model remains; this cutover adds no authentication. Whole-number quantities, one business/display currency, and catalog-cost valuation remain the current model.
- **Dependency audit:** the existing moderate development-only Drizzle Kit loader findings are documented in the audit files; this change does not force incompatible dependency downgrades.
