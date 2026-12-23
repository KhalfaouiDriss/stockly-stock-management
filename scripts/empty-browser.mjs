import './browser-env.mjs';
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
if (!process.env.STOCKLY_TEST_DATABASE?.startsWith('stockly_test_empty_'))
  throw new Error('Run npm run test:empty:browser; this test only mutates an isolated database.');
const base = process.env.BROWSER_BASE_URL;
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [],
  checks = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('response', (r) => {
  if (r.status() >= 500) errors.push('Server error ' + r.status());
});
const record = (s) => {
  checks.push(s);
  console.log('✓ ' + s);
};
const routes = [
  '/',
  '/inventory',
  '/locations',
  '/movements',
  '/orders',
  '/suppliers',
  '/reports',
  '/settings',
];
const dialog = () => page.getByRole('dialog');
const close = () => dialog().getByRole('button', { name: 'Close dialog', exact: true }).click();
const get = async (path) => (await context.request.get(base + '/api' + path)).json();
const saved = async (text) => {
  await expect(page.getByRole('status')).toContainText(text);
  await expect(dialog()).toHaveCount(0);
};
mkdirSync('.run', { recursive: true });
mkdirSync('docs/screenshots', { recursive: true });
try {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of routes) {
      await page.goto(base + path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toContainText(
        /Atlas|Sofia|Shoreditch|Hackney|Bristol|demo data|Your data stays local/i,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        scan.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      ).toEqual([]);
      if (path === '/' && width === 1440) {
        await expect(page.locator('.kpi.featured')).toContainText('£0.00');
        await expect(page.getByLabel('View stock health report')).toHaveText('—');
        await page.screenshot({ path: 'docs/screenshots/empty-overview.png', fullPage: true });
      }
      record(`Empty ${path} at ${width}px: no demo identity, overflow, or axe violations`);
    }
  }
  let w = await get('/workspace');
  for (const key of ['products', 'suppliers', 'categories', 'locations', 'orders', 'recent'])
    expect(w[key]).toEqual([]);
  for (const kind of ['inventory', 'movements']) {
    const r = await context.request.get(base + '/api/export/' + kind);
    expect(r.ok()).toBe(true);
    expect((await r.text()).trim().split('\r\n')).toHaveLength(1);
  }
  record('Page reads and CSV downloads leave the empty database unchanged');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base + '/');
  for (const name of ['Add product', 'Receive stock', 'New transfer', 'New purchase order']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(dialog()).toContainText('A few essentials first');
    await expect(dialog().locator('input,select')).toHaveCount(0);
    await close();
  }
  record('Stock, transfer, product, and PO actions guide setup instead of submitting invalid IDs');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog().getByRole('button', { name: 'Add category', exact: true }).click();
  await dialog().getByLabel('Category name').fill('Office supplies');
  await dialog().getByRole('button', { name: 'Create category', exact: true }).click();
  await saved('Category created');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog().getByRole('button', { name: 'Add supplier', exact: true }).click();
  await dialog().getByLabel('Supplier name').fill('Office supplier');
  await dialog().getByRole('button', { name: 'Save supplier', exact: true }).click();
  await saved('Supplier saved');
  await page.getByRole('button', { name: 'Add location', exact: true }).click();
  await dialog().getByLabel('Location name').fill('Main office');
  await dialog().getByRole('button', { name: 'Save location', exact: true }).click();
  await saved('Location saved');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog().getByLabel('Product name', { exact: true }).fill('Notebook');
  await dialog().getByLabel('SKU', { exact: true }).fill('NOTE-001');
  await dialog().getByLabel('Category', { exact: true }).selectOption({ label: 'Office supplies' });
  await dialog().getByLabel('Supplier', { exact: true }).selectOption({ label: 'Office supplier' });
  await dialog().getByLabel('Cost price', { exact: false }).fill('2.50');
  await dialog().getByLabel('Selling price', { exact: false }).fill('5.00');
  await dialog().getByRole('button', { name: 'Create product', exact: true }).click();
  await saved('Product added');
  record('First category, supplier, location, and product created entirely through the UI');
  await page.getByRole('button', { name: 'New transfer', exact: true }).click();
  await expect(dialog()).toContainText('Transfers need two locations');
  await close();
  await page.getByRole('button', { name: 'Receive stock', exact: true }).click();
  await dialog().getByLabel('Quantity', { exact: true }).fill('12');
  await dialog().getByLabel('Reason', { exact: true }).fill('Opening receipt');
  await dialog().getByRole('button', { name: 'Confirm stock change' }).click();
  await saved('Stock updated');
  await expect(page.locator('.kpi.featured')).toContainText('£30.00');
  record('One-location transfer guard and first receipt update live dashboard totals');
  await page.getByRole('button', { name: 'New purchase order', exact: true }).click();
  await dialog().getByLabel('Product', { exact: true }).selectOption({ label: 'Notebook' });
  await dialog().getByLabel('Quantity', { exact: true }).fill('3');
  await dialog().getByLabel('Initial status').selectOption('ORDERED');
  await dialog().getByRole('button', { name: 'Create purchase order', exact: true }).click();
  await saved('Purchase order created');
  await page.goto(base + '/orders');
  await page.locator('.order-number').first().click();
  await dialog().getByRole('button', { name: 'Fill remaining quantities' }).click();
  await dialog().getByRole('button', { name: 'Receive delivery' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('received');
  await close();
  w = await get('/workspace');
  expect(w.kpis.units).toBe(15);
  expect(w.products).toHaveLength(1);
  record('First purchase order can be created and received without seeded reference data');
  await page.goto(base + '/settings');
  await expect(page.locator('.settings-categories')).toContainText('Office supplies');
  await page.getByLabel('Business name').fill('Office workspace');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Workspace settings saved');
  await page.reload();
  await expect(page.getByLabel('Business name')).toHaveValue('Office workspace');
  record('Category management and real business identity persist');
  expect(errors).toEqual([]);
  record('No unexpected console, page, or server errors');
  writeFileSync(
    'docs/empty-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        checks,
        errors,
        database: 'Disposable local PostgreSQL database; no hosted test fixtures',
      },
      null,
      2,
    ) + '\n',
  );
} catch (error) {
  await page.screenshot({ path: '.run/empty-failure.png', fullPage: true });
  throw error;
} finally {
  await browser.close();
}
