import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool, sql } from './index.js';
import { fileURLToPath } from 'node:url';
await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
// The ledger is append-only even for direct SQL clients. TRUNCATE is reserved for explicit demo reset.
await db.execute(
  sql`CREATE OR REPLACE FUNCTION protect_stock_ledger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Stock movements are immutable'; END; $$`,
);
await db.execute(sql`DROP TRIGGER IF EXISTS immutable_stock_ledger ON stock_movements`);
await db.execute(
  sql`CREATE TRIGGER immutable_stock_ledger BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION protect_stock_ledger()`,
);
console.log('Database migrated; immutable ledger enabled.');
await pool.end();
