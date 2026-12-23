import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';
import { connectionConfig, databaseError } from './config.js';
import { applyMigrations } from './migrations.js';
let pool: pg.Pool | undefined;
try {
  pool = new pg.Pool(connectionConfig(process.env, true));
  await applyMigrations(drizzle(pool, { schema }));
  console.log('Migrations applied. Default business settings initialized; no demo data inserted.');
} catch (error) {
  console.error(databaseError(error));
  process.exitCode = 1;
} finally {
  await pool?.end();
}
