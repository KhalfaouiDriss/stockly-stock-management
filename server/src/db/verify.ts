import pg from 'pg';
import { connectionConfig, databaseError } from './config.js';
let pool: pg.Pool | undefined;
try {
  pool = new pg.Pool(connectionConfig(process.env, true));
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const tables = [
      'business_settings',
      'categories',
      'suppliers',
      'locations',
      'products',
      'inventory_levels',
      'stock_movements',
      'purchase_orders',
      'purchase_order_items',
    ];
    const counts: Record<string, number> = {};
    for (const table of tables)
      counts[table] = Number(
        (await client.query(`SELECT count(*) AS count FROM public.${table}`)).rows[0].count,
      );
    const settings = (await client.query('SELECT id FROM public.business_settings')).rows;
    const guard = (
      await client.query(
        "SELECT 1 FROM pg_trigger WHERE tgrelid='public.stock_movements'::regclass AND tgname='immutable_stock_ledger' AND tgenabled='O'",
      )
    ).rowCount;
    await client.query('COMMIT');
    if (settings.length !== 1 || settings[0].id !== 1 || !guard)
      throw new Error('Schema verification failed');
    console.log(JSON.stringify({ counts, settings: 'initialized', ledger: 'immutable' }, null, 2));
    if (
      process.argv.includes('--empty') &&
      tables.some((t) => t !== 'business_settings' && counts[t] !== 0)
    ) {
      console.error(
        'Expected an empty workspace, but business records already exist. Nothing was deleted.',
      );
      process.exitCode = 1;
    } else
      console.log(
        process.argv.includes('--empty')
          ? 'Verified: one settings row and ZERO business records.'
          : 'Database structure verified (read-only).',
      );
  } finally {
    client.release();
  }
} catch (error) {
  console.error(databaseError(error));
  process.exitCode = 1;
} finally {
  await pool?.end();
}
