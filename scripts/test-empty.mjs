import './browser-env.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, openSync } from 'node:fs';
import pg from 'pg';
const base =
  process.env.TEST_DATABASE_URL || 'postgresql://stockly:stockly_local@127.0.0.1:5433/stockly';
const admin = new pg.Client({ connectionString: base });
const name = `stockly_test_empty_${process.pid}_${Date.now()}`;
const children = [];
let created = false;
const port = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
try {
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  created = true;
  const url = new URL(base);
  url.pathname = '/' + name;
  const apiPort = await port(),
    uiPort = await port();
  const env = {
    ...process.env,
    DATABASE_URL: url.toString(),
    DIRECT_URL: '',
    DATABASE_URL_UNPOOLED: '',
    VERCEL: '',
    NODE_ENV: 'test',
    API_PORT: String(apiPort),
    CLIENT_PORT: String(uiPort),
    BROWSER_BASE_URL: `http://127.0.0.1:${uiPort}`,
    STOCKLY_TEST_DATABASE: name,
  };
  const migrated = spawnSync('npm', ['run', 'db:init'], { env, stdio: 'inherit' });
  if (migrated.status !== 0) throw new Error('Empty database initialization failed');
  mkdirSync('.run', { recursive: true });
  for (const [command, args, label] of [
    ['node', ['node_modules/tsx/dist/cli.mjs', 'server/src/index.ts'], 'api'],
    ['npm', ['run', 'dev', '-w', 'client'], 'ui'],
  ]) {
    const log = openSync(`.run/empty-${label}.log`, 'w');
    const child = spawn(command, args, { env, detached: true, stdio: ['ignore', log, log] });
    children.push(child);
  }
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const [a, b] = await Promise.all([
        fetch(`http://127.0.0.1:${apiPort}/api/health`),
        fetch(env.BROWSER_BASE_URL),
      ]);
      if (a.ok && b.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!ready)
    throw new Error('Isolated empty-workspace servers did not start; inspect .run/empty-*.log.');
  const result = await new Promise((resolve) => {
    const child = spawn('node', ['scripts/empty-browser.mjs'], { env, stdio: 'inherit' });
    child.on('exit', resolve);
  });
  if (result !== 0) process.exitCode = Number(result) || 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await Promise.all(
    children.map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null) {
            resolve();
            return;
          }
          child.once('exit', resolve);
          try {
            process.kill(-child.pid, 'SIGTERM');
          } catch {
            resolve();
          }
        }),
    ),
  );
  if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
