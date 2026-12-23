import { connectionConfig, databaseError } from './config.js';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql, type SQL } from 'drizzle-orm';
import * as schema from './schema.js';
export const pool = new pg.Pool(connectionConfig());
pool.on('error', (error) => console.error(databaseError(error)));
export const db = drizzle(pool, { schema });
export type Executor = Pick<typeof db, 'execute'>;
export async function rows<T = Record<string, any>>(
  query: SQL,
  executor: Executor = db,
): Promise<T[]> {
  return (await executor.execute(query)).rows as T[];
}
export { sql };
