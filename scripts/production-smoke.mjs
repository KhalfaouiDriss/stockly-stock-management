import './browser-env.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
const apiURL = `http://127.0.0.1:${process.env.API_PORT || 4000}`;
const uiURL = `http://127.0.0.1:${process.env.CLIENT_PORT || 5174}`;
for (const url of [apiURL, uiURL]) {
  let occupied = false;
  try {
    await fetch(url, { signal: AbortSignal.timeout(1000) });
    occupied = true;
  } catch {}
  if (occupied)
    throw new Error(`Stop Stockly development services before this check (${url} is occupied).`);
}
mkdirSync('.run', { recursive: true });
const processes = [];
let browser;
try {
  for (const [command, args, name] of [
    ['node', ['server/dist/index.js'], 'api'],
    ['npm', ['run', 'preview', '-w', 'client'], 'ui'],
  ]) {
    const log = openSync(`.run/production-${name}.log`, 'w');
    processes.push(
      spawn(command, args, { env: process.env, detached: true, stdio: ['ignore', log, log] }),
    );
  }
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      const [api, ui] = await Promise.all([fetch(apiURL + '/api/health'), fetch(uiURL)]);
      if (api.ok && ui.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!ready) throw new Error('Built services failed readiness. Inspect .run/production-*.log.');
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const paths = [
    '/',
    '/inventory',
    '/locations',
    '/movements',
    '/orders',
    '/suppliers',
    '/reports',
    '/settings',
  ];
  for (const path of paths) {
    const response = await page.goto(uiURL + path);
    expect(response.ok()).toBe(true);
    expect(await response.text()).not.toContain('/@vite/client');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await page.locator('main').innerText()).not.toContain('Workspace unavailable');
    console.log(`✓ Production ${path}`);
  }
  expect(errors).toEqual([]);
  const health = await (await fetch(apiURL + '/api/health')).json();
  expect(health.database).toBe('connected');
  writeFileSync(
    '.run/production-results.json',
    JSON.stringify({ paths, errors, health, date: new Date().toISOString() }, null, 2),
  );
  console.log('All eight built pages and the compiled API passed; no browser errors.');
} finally {
  await browser?.close();
  await Promise.all(
    processes.map(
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
}
