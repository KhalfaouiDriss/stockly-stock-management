# Switch Vercel from Neon to an empty Supabase database

The application uses PostgreSQL directly through the Express API. It does not need a Supabase project URL, publishable/anon key, service-role API key, or browser-side database credentials. The existing `vercel.json` routes `/api/*` to the `server` service and all other paths to the Vite `client` service.

## Prepare the clean database

Use a **new Supabase project**. Do not import the Neon dump, demo seed, or browser test fixtures. Migrations create the nine application tables, enums, indexes, constraints, and immutable-ledger trigger. The only inserted application row is `business_settings` with ID 1, business name `My business`, GBP/£, reorder default 10, and DD/MM/YYYY. Categories are empty too.

From the Supabase **Connect** panel, copy the transaction pooler connection string for runtime and a session-pooler/direct connection for migrations. Supabase recommends pooled connections for serverless applications; transaction pooling uses port 6543, while session pooling uses port 5432. [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)

The supplied `/tmp/supabase-env.txt` is read as dotenv data, never sourced as shell code. It stays outside git. Its `DATABASE_URL` is the runtime transaction pooler; `DATABASE_URL_UNPOOLED` is supported as an alternate migration URL. `DIRECT_URL` takes precedence when provided.

```bash
npm ci

# Use the session port on the supplied Supabase shared-pooler host.
# This command migrates, then verifies exactly one settings row and zero business rows.
npm run db:init -- --env-file=/tmp/supabase-env.txt --session-pooler

# Read-only verification. Safe to rerun before cutover.
npm run db:verify -- --env-file=/tmp/supabase-env.txt --session-pooler --empty
```

For any other fresh PostgreSQL database, set `DATABASE_URL` in the environment and run `npm run db:init`. Use `DIRECT_URL` when migrations should use another connection to the **same database**. Without `--session-pooler`, connection preference is `DIRECT_URL`, then `DATABASE_URL_UNPOOLED`, then `DATABASE_URL`.

`db:init` is not a reset command. It never truncates or copies business data. If the database already has business records, the empty verification fails and leaves those records intact. For normal later releases use `npm run db:migrate`; it preserves existing settings and records. Migrations do not run automatically during Vercel builds or API requests.

## Vercel environment changes

1. Open the existing Stockly Vercel project, then **Settings → Environment Variables**.
2. Replace the existing **`DATABASE_URL`** with the exact Supabase transaction-pooler URL from `/tmp/supabase-env.txt`. Apply it to **Production** and ensure it is available to the **server** service. Do not add a `VITE_` prefix or paste it into source/config files.
3. Set **`DB_POOL_MAX=3`** for Production, or rely on the Vercel default of 3 in this change. The API uses one bounded node-postgres pool per process, connection timeouts, idle expiry, and no named prepared statements.
4. Remove obsolete Neon connection variables and any Neon integration binding that would restore or override `DATABASE_URL`. If keeping `DATABASE_URL_UNPOOLED` or `DIRECT_URL`, replace them with the corresponding Supabase migration connection to the same project. The runtime reads only `DATABASE_URL`; the other two are for migration/verification commands.
5. Keep Preview and Development connected to separate non-production databases, or deliberately replace those environments too. Check branch-specific overrides. Never run seed or mutating smoke-test scripts against Production.
6. Confirm the deployment uses the pushed `main` commit from this change. The normal build command must remain build-only; do not use `setup`, `db:seed`, `db:seed:demo`, or `test:browser` as a Vercel install/build/start command.

The runtime verifies TLS certificates and hostnames. The repository bundles Supabase's public root CA, sourced from the certificate URL in Supabase's official Studio configuration. This is a public trust certificate, not a secret. It is used only for recognized Supabase database/pooler hostnames. `DATABASE_SSL_CA` can override it if Supabase rotates the CA or another provider requires a private CA. No `NODE_TLS_REJECT_UNAUTHORIZED=0` or `rejectUnauthorized:false` is needed. [Supabase SSL guidance](https://supabase.com/docs/guides/platform/ssl-enforcement)

## Redeploy and validate

After saving the environment variables, go to **Deployments**, select the deployment built from the updated `main` commit, and choose **Redeploy** to Production. Pushing `main` may already trigger a deployment, but a deployment created **before** the environment change still uses the previous connection. A new deployment is required after the env swap. [Vercel environment-variable documentation](https://vercel.com/docs/environment-variables/managing-environment-variables)

Check the live origin:

- `/api/health` returns `{"status":"ok","database":"connected"}`.
- `/api/workspace` has `settings.business_name = "My business"`; products, categories, suppliers, locations, orders, and recent movements are empty arrays; inventory/retail values and units are zero.
- Overview shows setup actions, zero totals, and an unmeasured health score (`—`), not a fabricated 100% score.
- Inventory, locations, suppliers, movements, orders, and reports show meaningful empty states. CSV downloads contain headers only.
- Settings can update the real business name/currency and create categories. Add a category, supplier, and location before the first product; then receive stock. This is real onboarding, so do it only when ready to enter actual business data.

The new database was initialized and read-only API checks were performed during this task; see `supabase-verification.json`. The Vercel environment swap and redeployment remain your final cutover steps. Nothing was deleted or copied from Neon.

## Rollback and access boundary

Keep Neon available until the new deployment is validated. Rolling back to an old deployment restores that deployment's old environment and can reconnect the app to Neon. After real writes begin in Supabase, avoid switching databases casually: the databases are separate and no synchronization or data migration is included.

This change preserves the existing shared-workspace access model; it does not add authentication to the Express API. Supabase credentials stay server-side. Manage access to the live application through your existing Vercel/project controls before entering sensitive business data.

## Automated checks

```bash
npm run db:up
npm test
npm run test:empty:browser
npm run typecheck
npm run build
npm run format:check
```

`npm test` creates temporary databases on the local Docker PostgreSQL server (or explicit `TEST_DATABASE_URL`); it never falls back to a hosted `DATABASE_URL`. The new empty-workspace browser suite starts isolated API/UI processes on temporary loopback ports, uses a disposable local database, and drops it after the tests. These tests create fixtures **only in their temporary local databases**. They do not write to Supabase or Neon.
