import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql, type SQL } from 'drizzle-orm';
import * as schema from './schema.js';
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgresql://stockly:stockly_local@127.0.0.1:5433/stockly',
  max: 12,
});
export const db = drizzle(pool, { schema });
export type Executor = Pick<typeof db, 'execute'>;
export async function rows<T = Record<string, any>>(
  query: SQL,
  executor: Executor = db,
): Promise<T[]> {
  return (await executor.execute(query)).rows as T[];
}
export { sql };
