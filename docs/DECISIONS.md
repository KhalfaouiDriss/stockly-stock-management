# Implementation decisions

## Product and scope

The original build brief and subsequent clean-production cutover request define the scope. This implementation finishes the interrupted local monorepo rather than replacing its working API or introducing a hosted service. All application work stays in this repository. PostgreSQL uses Docker Compose and the mandated host port 5433; Express uses 4000 and Vite uses 5174. There is no authentication wall. Local services bind to loopback; Vercel hosts the existing shared workspace through its Express and Vite services. The database cutover does not change application authentication.

Atlas & Oak Supply Co. is a fictional multi-location specialty retailer. Its maker-oriented catalog gives categories, low-stock cases, location transfers, and supplier-specific purchasing realistic examples. Supplier email domains use `.example` and no email is sent. Demo data is optional and guarded for local development only. Runtime identity uses the business profile; hard-coded demo owner names and initials have been removed.

## Storage and transaction boundaries

Drizzle ORM provides schema definitions, migrations, and typed inserts/updates. Parameterized SQL handles aggregate read models and locking where SQL expresses the business rules directly. Express routes validate inputs with Zod, delegate stock/order operations to services, and translate expected errors into useful HTTP responses.

Inventory is the current balance for a unique `(product, location)` pair. Movements are an append-only explanation of every change. Receipts and withdrawals use positive input quantities; the service assigns the movement's sign. Exact-count adjustments calculate the signed difference while holding the inventory lock. A zero-difference count is still a valid audited observation. Products begin at zero without silently inventing an opening movement.

Stock updates create missing inventory rows, lock them, validate the resulting balance, update inventory, and append a movement within one transaction. Transfers create paired movements with a shared reference. A product advisory lock serializes opposite-direction transfers. Purchase-order receiving locks the order, validates each submitted line, updates stock and received counts, and derives the next status in one transaction. Receipt lines acquire inventory locks in product-ID order, independent of their order-entry sequence. A real concurrent integration test caught and now guards the opposite-entry-order deadlock. Database constraints supplement service checks. Ledger update/delete protection is installed by the migration runner, and is verified with direct SQL tests. Explicit demo reset uses `TRUNCATE` inside a transaction; this is deliberately outside normal application workflows.

Catalog cost and selling price use PostgreSQL `numeric(14,2)`. Order unit cost is captured separately and never silently changes catalog cost. Authoritative order totals and valuation aggregates are computed with PostgreSQL decimal arithmetic. UI previews are presentation only. Valuation includes archived products because archiving does not remove physical inventory. Replenishment and health consider active products only.

## Purchase-order lifecycle

A PO can be created as draft or ordered. Drafts can become ordered; drafts and unreceived ordered POs can be cancelled. Receiving is allowed only for ordered or partially received POs. Full receipt becomes received; any outstanding units leave it partially received. Received stock cannot be undone by cancellation. Corrections require explicit stock movements with a reason. Orders and their line items are retained as historical records. A supplier can only be ordered its currently assigned active products. Duplicate product lines and duplicate receiving lines are rejected.

PO numbers come from the database sequence (`PO-00001`), so concurrent creation cannot collide. Sequence gaps on rolled-back creation are normal. Quantity units are whole numbers for this MVP, even when the unit label is kg or litre; fractional quantities would require a coordinated schema/API/UI change.

## Read models, freshness, and reporting

The workspace endpoint uses a repeatable-read, read-only transaction so its cards, directories, stock totals, and charts' source data agree. Chart/ledger endpoints are separate queries. React Query invalidates all affected views after a successful mutation, refetches on window focus, and polls at 30-second intervals so another tab's changes eventually appear.

The workspace returns the whole catalog, appropriate for the local small-business demo. Product search/filter/sort and pagination run in the client. Ledger search/filter/pagination run in PostgreSQL. This keeps the implementation simple but is not a design for millions of catalog rows. Movement dates use the database's UTC day boundaries; visible dates follow the configured workspace format. Business-wide in/out charts exclude transfers and count adjustments; the ledger and movement summary retain both.

Low stock means total quantity is at or below the product's reorder point. Suggested replenishment is `max(1, 2 × reorder point − on hand)`. Stock health is the percentage of active products strictly above their reorder points (unmeasured, displayed as an em dash, for an empty active catalog). The business default threshold is copied into new product forms; changing it does not rewrite existing product policies. Currency is a formatting preference and never an exchange-rate conversion.

CSV exports include quoted fields, doubled embedded quotes, UTF-8 BOM, and protection for values that spreadsheets could interpret as formulas. Movement exports respect ledger filters and read successive batches in one repeatable-read snapshot, so the endpoint does not truncate history at the normal 10,000-row page limit. A regression test exports 10,001 matching entries. Neither a financial accounting system nor inventory forecasting is implied by these reports.

## UI and accessibility

Handcrafted CSS with shared tokens was selected because the partially implemented React screens already had a coherent component structure. Forest navigation, ivory surfaces, lime accents, Fraunces headings, and DM Sans controls create the requested editorial style without a generic admin kit. Fonts are packaged locally. Charts use Recharts and icons use Lucide; there are no paid APIs or external image requests.

Forms use native labels and input constraints with server validation as the authority. Dialogs trap focus, restore focus on close, and respond to Escape. Destructive archive/cancel actions require an explicit second action; hard deletion is intentionally absent. Success/error toasts and inline server errors communicate outcomes. Keyboard navigation is supported in the command palette, and reduced-motion preferences are honored by CSS. Chart animation is disabled for stable rendering and legible live updates. Automated axe checks cover every main page, nine form/detail dialogs, and mobile inventory; these supplement keyboard checks rather than claiming a full human accessibility audit. Dense tables scroll inside their panels on small screens; purchase orders have dedicated print styling.

The settings date-format labels correspond to the actual slash-separated or ISO display. Business names and currency changes reflect in the shell and overview. Navigation, actions, empty states, and error states are functional rather than decorative controls. Location art is CSS/SVG presentation, not a remote dependency.

## Test isolation and operational choices

`npm test` creates a uniquely named temporary database in the real PostgreSQL container. It migrates and seeds that database, sets a guard variable checked by the suite, and drops it afterward. Tests never truncate the user's primary workspace. This requires `CREATEDB`, available to the supplied container role. Integration tests verify persisted effects and rollback/concurrency behavior, not mocked repositories.

The separate browser script drives the running demo through real forms and verifies persistence using API reads. It adds identifiable test fixtures and restores its settings changes. It does not silently reseed a user's workspace. For delivery verification the demo is explicitly reseeded after browser tests, leaving the original partially received PO available to try. Screenshots are captured from the real application; generated output and process logs are excluded from git.

The detached development helper records only its own process group and refuses to start over occupied ports. Docker manages PostgreSQL independently with a named volume, healthcheck, and restart policy. The standard `npm run dev` remains the simplest foreground workflow. Build artifacts and runtime logs are untracked.

## Dependency maintenance

The interrupted build's older Vitest dependency had critical transitive audit findings. It was upgraded and the integration suite rerun. Drizzle Kit's stable release retains a development-only legacy esbuild loader with moderate advisories. An automatic suggested downgrade would replace the current migration tooling with an incompatible older major release; no forced downgrade or unverified transitive override is applied. Migration generation is a local CLI operation, not an exposed esbuild development server. Runtime dependencies are audited separately. The remaining tooling findings are recorded in `docs/npm-audit-final.json` rather than hidden.

## Deliberate boundaries

This is a single shared-workspace application, now hosted on Vercel; it is not a multi-tenant system. Authentication, authorization, taxes, discounts, shipping, returns, batches/expiry, serial tracking, fractional units, weighted-average/FIFO valuation, background integrations, and backups-as-a-service are outside the brief. Suppliers and locations support creation/editing rather than deletion because inventory and immutable historical records reference them. Categories start empty and can be created from Settings or setup dialogs, as well as the API. All such limits are documented in the README.

## Clean Supabase production cutover

Schema initialization is now independent of the optional demo seed. Versioned migration `0001_empty_workspace` inserts only the neutral `business_settings` singleton with conflict-ignore semantics and installs the immutable-ledger guard transactionally. Existing settings/data are preserved. No data is imported from Neon. The default `setup` command never seeds. `db:init` migrates then verifies all eight business-data tables are empty; a failed emptiness check never triggers deletion. `db:verify` performs read-only checks.

The API uses the Supabase transaction pooler at runtime; migrations use an explicit `DIRECT_URL`, the supported `DATABASE_URL_UNPOOLED` alias, or a session-pooler URL derived only when requested with `--session-pooler`. Vercel defaults to three client connections per process with idle/lifetime limits and connection timeouts. No named prepared statements or session-persistent state is introduced. All transaction state stays inside explicit SQL transactions.

A real connection test found that the project's certificate chain requires the Supabase root CA. The public certificate was obtained over verified HTTPS from the URL in Supabase's official Studio configuration and bundled in a server-only module so Vercel packaging includes it. Its fingerprint is recorded in source provenance/verification notes; its validity ends in April 2031. TLS certificate and hostname verification remain enabled. Other hosts continue using their normal CA trust or an explicit `DATABASE_SSL_CA` override. The env file and all database credentials stay outside git and logs.

An empty catalog now has explicit first-use guidance and zero-state reporting. Product creation links to missing category/supplier setup; stock operations require a product and location; transfers require two locations; orders require their references. Categories are created through real forms rather than inserted as hidden defaults. Supplier selections with no active products cannot submit orders. No fake company identity, fake user, demo reset instructions, or local-only storage claims remain in the live UI.

Empty-workspace integration tests run before any optional demo fixtures in disposable local databases. The isolated browser suite starts its own API/UI and checks empty pages, mobile layouts, accessibility, prerequisite dialogs, and real first-record workflows. Hosted verification only reads after the schema/settings migration; it never creates test products or transactions. Tests use `TEST_DATABASE_URL` or Docker defaults, never the production `DATABASE_URL`.

The existing Vercel service routing is preserved. Credentials are swapped in Vercel's Production/server-service environment, followed by a fresh deployment. Migrations are an explicit operator step, not a side effect of the Vercel build or an API request. See `VERCEL-SUPABASE.md` for the cutover runbook and official-source references.
