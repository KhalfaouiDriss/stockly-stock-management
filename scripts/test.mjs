import { spawnSync } from 'node:child_process';
import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
const base =
  process.env.TEST_DATABASE_URL || 'postgresql://stockly:stockly_local@127.0.0.1:5433/stockly';
const admin = new pg.Client({ connectionString: base });
const name = `stockly_test_${process.pid}_${Date.now()}`;
let created = false;
try {
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  created = true;
  const url = new URL(base);
  url.pathname = `/${name}`;
  const env = {
    ...process.env,
    DATABASE_URL: url.toString(),
    DIRECT_URL: '',
    DATABASE_URL_UNPOOLED: '',
    VERCEL: '',
    NODE_ENV: 'test',
    ALLOW_DEMO_SEED: 'true',
    STOCKLY_TEST_DATABASE: name,
  };
  for (const args of [
    ['run', 'db:migrate', '-w', 'server'],
    ['run', 'db:verify', '-w', 'server', '--', '--empty'],
    ['run', 'test', '-w', 'server', '--', 'test/empty.test.ts', 'test/config.test.ts'],
    ['run', 'test', '-w', 'server', '--', 'test/api.test.ts'],
  ]) {
    const result = spawnSync('npm', args, { env, stdio: 'inherit' });
    if (result.status !== 0) {
      process.exitCode = result.status || 1;
      break;
    }
  }
} catch (error) {
  console.error('Integration database setup failed:', error.message);
  process.exitCode = 1;
} finally {
  if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
