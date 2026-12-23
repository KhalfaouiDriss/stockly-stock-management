import './browser-env.mjs';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '.playwright';
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const results = [];
for (const path of [
  '/',
  '/inventory',
  '/locations',
  '/movements',
  '/orders',
  '/suppliers',
  '/reports',
  '/settings',
]) {
  await page.goto(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}${path}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForLoadState('networkidle');
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  results.push({ path, violations: result.violations });
  console.log(
    path,
    result.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.length,
      example: v.nodes.slice(0, 2).map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  );
}

for (const [route, button, name] of [
  ['/inventory', 'Add product', 'product form'],
  ['/inventory', null, 'product detail'],
  ['/', 'Receive stock', 'stock form'],
  ['/', 'New transfer', 'transfer form'],
  ['/', 'New purchase order', 'order form'],
  ['/locations', 'Add location', 'location form'],
  ['/locations', 'View inventory', 'location detail'],
  ['/suppliers', 'Add supplier', 'supplier form'],
  ['/orders', null, 'order detail'],
]) {
  await page.goto(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}${route}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  if (button) await page.getByRole('button', { name: button, exact: true }).first().click();
  else
    await page
      .locator(route === '/orders' ? '.order-number' : '.product-cell')
      .first()
      .click();
  await page.waitForLoadState('networkidle');
  const violations = (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  ).violations;
  results.push({ path: name, violations });
  console.log(
    name,
    violations.map((v) => ({ id: v.id, nodes: v.nodes.length })),
  );
}
await page.goto(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}/inventory`);
await page.getByRole('heading', { level: 1 }).waitFor();
await page.setViewportSize({ width: 390, height: 844 });
results.push({
  path: 'mobile inventory',
  violations: (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
    .violations,
});
mkdirSync('.run', { recursive: true });
writeFileSync('.run/accessibility.json', JSON.stringify(results, null, 2));
await browser.close();
const count = results.reduce((n, r) => n + r.violations.length, 0);
console.log(`${count} rule violations across ${results.length} views.`);
if (count) process.exitCode = 1;
