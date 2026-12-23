import './browser-env.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
const base = process.env.BROWSER_BASE_URL || `http://127.0.0.1:${process.env.CLIENT_PORT || 5174}`;
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '.playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [],
  checks = [];
let expectedFailure = false;
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !expectedFailure) errors.push(m.text());
});
page.on('response', (r) => {
  if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`);
});
mkdirSync('docs/screenshots', { recursive: true });
mkdirSync('.run', { recursive: true });
const record = (s) => {
  checks.push(s);
  console.log(`✓ ${s}`);
};
const routes = [
  ['/', 'Everything, in good order'],
  ['/inventory', 'Your inventory'],
  ['/locations', 'Room to grow'],
  ['/movements', 'A moving story'],
  ['/orders', 'On the way'],
  ['/suppliers', 'Your supply circle'],
  ['/reports', 'Know your numbers'],
  ['/settings', 'Your workspace'],
];
const dialog = () => page.getByRole('dialog');
const close = async () => {
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await expect(dialog()).toHaveCount(0);
};
const saved = async (text) => {
  await expect(page.getByRole('status')).toContainText(text);
  await expect(dialog()).toHaveCount(0);
};
const get = async (path) => {
  const r = await context.request.get(base + '/api' + path);
  expect(r.ok()).toBeTruthy();
  return r.json();
};
const tag = String(Date.now()).slice(-8),
  productName = `Browser ceramic cup ${tag}`,
  sku = `BROWSER-${tag}`;
let originalSettings;
try {
  for (const [path, heading] of routes) {
    await page.goto(base + path);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    if (['/', '/inventory', '/locations', '/orders'].includes(path)) {
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `docs/screenshots/${path === '/' ? 'overview' : path.slice(1)}.png`,
        fullPage: true,
      });
    }
    record(`Desktop ${path}`);
  }
  originalSettings = await get('/settings');
  await page.goto(base + '/inventory');
  await page.getByLabel('Search products, SKU or barcode…').fill('AO-HOM-001');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Clear search').click();
  await page.getByLabel('Filter category').selectOption('1');
  await expect(page.locator('tbody tr')).toHaveCount(7);
  await page.getByLabel('Filter category').selectOption('');
  await page.getByLabel('Filter status').selectOption('Low');
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await page.getByLabel('Filter status').selectOption('');
  await page.getByLabel('Next page', { exact: true }).click();
  await expect(page.locator('.pagination')).toContainText('13–24');
  await page.getByLabel('Card view').click();
  await expect(page.locator('.product-card')).toHaveCount(12);
  await page.getByLabel('Table view').click();
  record('Inventory search, category/status filters, pagination, card/table views');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog().getByLabel('Product name', { exact: true }).fill(productName);
  await dialog().getByLabel('SKU', { exact: true }).fill(sku);
  await dialog().getByLabel('Barcode', { exact: true }).fill(`880${tag}`);
  await dialog().getByLabel('Category', { exact: true }).selectOption('1');
  await dialog().getByLabel('Supplier', { exact: true }).selectOption('1');
  await dialog().getByLabel('Cost price', { exact: false }).fill('12.34');
  await dialog().getByLabel('Selling price', { exact: false }).fill('29.95');
  await dialog().getByLabel('Reorder point').fill('5');
  await dialog().getByRole('button', { name: 'Create product', exact: true }).click();
  await saved('Product added');
  await page.getByLabel('Search products, SKU or barcode…').fill(sku);
  await page
    .getByRole('button', { name: new RegExp(productName) })
    .first()
    .click();
  await expect(dialog().getByRole('heading', { name: productName, exact: true })).toBeVisible();
  await dialog().getByRole('button', { name: 'Edit product', exact: true }).click();
  await dialog().getByLabel('Description').fill('Browser-tested handmade ceramic cup.');
  await dialog().getByRole('button', { name: 'Save product', exact: true }).click();
  await saved('Product updated');
  let p = (await get('/products')).find((p) => p.sku === sku);
  expect(p.description).toContain('Browser-tested');
  record('Create and edit a product');
  async function stock(kind, qty) {
    await page.getByLabel(`Adjust ${productName}`, { exact: true }).click();
    await dialog().getByRole('button', { name: kind, exact: true }).click();
    await dialog()
      .getByLabel(kind === 'Set exact count' ? 'New exact quantity' : 'Quantity', { exact: true })
      .fill(String(qty));
    await dialog().getByLabel('Reason', { exact: true }).fill('Browser stock verification');
    await dialog().getByRole('button', { name: 'Confirm stock change', exact: true }).click();
    await saved('Stock updated');
  }
  await stock('Stock in', 20);
  await stock('Stock out', 3);
  await stock('Set exact count', 25);
  expect((await get(`/products/${p.id}`)).quantity).toBe(25);
  record('Receive, withdraw, and set exact stock through the UI');
  await page.getByLabel(`Adjust ${productName}`, { exact: true }).click();
  await dialog().getByRole('button', { name: 'Stock out', exact: true }).click();
  await dialog().getByLabel('Quantity', { exact: true }).fill('999');
  await dialog().getByLabel('Reason', { exact: true }).fill('Must reject excessive withdrawal');
  expectedFailure = true;
  await dialog().getByRole('button', { name: 'Confirm stock change', exact: true }).click();
  await expect(dialog().getByRole('alert')).toContainText('Not enough stock');
  await close();
  expectedFailure = false;
  record('Negative-stock error is shown without losing inventory');
  await page.goto(base + '/locations');
  await page.getByRole('button', { name: 'New transfer', exact: true }).click();
  await dialog().getByLabel('Product', { exact: true }).selectOption(String(p.id));
  await dialog().getByLabel('From location').selectOption('1');
  await dialog().getByLabel('To location').selectOption('2');
  await dialog().getByLabel('Quantity to transfer').fill('5');
  await dialog().getByRole('button', { name: 'Transfer stock', exact: true }).click();
  await saved('Stock transferred');
  p = await get(`/products/${p.id}`);
  expect(p.quantity).toBe(25);
  expect(p.levels.find((l) => l.locationId === 2).quantity).toBe(5);
  record('Transfer stock and verify both persisted balances');
  await page.getByRole('button', { name: 'Add location', exact: true }).click();
  await dialog().getByLabel('Location name').fill(`Browser studio ${tag}`);
  await dialog().getByLabel('Type', { exact: true }).selectOption('Studio');
  await dialog().getByLabel('Manager').fill('Test manager');
  await dialog().getByLabel('Address').fill('12 Test Lane');
  await dialog().getByRole('button', { name: 'Save location', exact: true }).click();
  await saved('Location saved');
  const locationCard = page.locator('.location-card').filter({ hasText: `Browser studio ${tag}` });
  await locationCard.getByRole('button', { name: 'Edit location' }).click();
  await dialog().getByLabel('Manager').fill('Updated manager');
  await dialog().getByRole('button', { name: 'Save location' }).click();
  await saved('Location saved');
  await locationCard.getByRole('button', { name: 'View inventory' }).click();
  await expect(dialog()).toContainText('Updated manager');
  await expect(dialog()).toContainText('Ready for its first delivery');
  await close();
  record('Create/edit location and view its inventory');
  await page.goto(base + '/suppliers');
  await page.getByRole('button', { name: 'Add supplier', exact: true }).click();
  await dialog().getByLabel('Supplier name').fill(`Browser supplier ${tag}`);
  await dialog().getByLabel('Contact person').fill('Test contact');
  await dialog().getByLabel('Email address').fill('browser@example.com');
  await dialog().getByLabel('Lead time (days)').fill('3');
  await dialog().getByRole('button', { name: 'Save supplier' }).click();
  await saved('Supplier saved');
  const supplierCard = page
    .locator('.supplier-card')
    .filter({ hasText: `Browser supplier ${tag}` });
  await supplierCard.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog().getByLabel('Contact person').fill('Updated contact');
  await dialog().getByRole('button', { name: 'Save supplier' }).click();
  await saved('Supplier saved');
  await expect(supplierCard).toContainText('Updated contact');
  record('Create and edit supplier');
  await page.goto(base + '/orders');
  await page.getByRole('button', { name: 'New purchase order', exact: true }).click();
  await dialog().getByLabel('Supplier', { exact: true }).selectOption('1');
  await dialog().getByLabel('Deliver to').selectOption('2');
  await dialog().getByLabel('Product', { exact: true }).selectOption(String(p.id));
  await dialog().getByLabel('Quantity', { exact: true }).fill('10');
  await dialog().getByRole('button', { name: 'Create purchase order' }).click();
  await saved('Purchase order created');
  const o = (await get('/orders')).find((o) => o.items.some((i) => i.product_id === p.id));
  expect(o.status).toBe('DRAFT');
  await page.getByRole('button', { name: o.number, exact: true }).click();
  await dialog().getByRole('button', { name: 'Mark as ordered' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('ordered');
  await dialog().getByLabel(`Receive ${productName}`, { exact: true }).fill('4');
  await dialog().getByRole('button', { name: 'Receive delivery' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('partially received');
  await dialog().getByRole('button', { name: 'Fill remaining quantities' }).click();
  await dialog().getByRole('button', { name: 'Receive delivery' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('received');
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: '.run/purchase-order.pdf', format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  await close();
  expect((await get(`/products/${p.id}`)).quantity).toBe(35);
  record('Create PO, order it, partially receive, finish receiving, and print');
  await page.getByRole('button', { name: 'New purchase order', exact: true }).click();
  await dialog().getByLabel('Supplier', { exact: true }).selectOption('1');
  await dialog().getByLabel('Product', { exact: true }).selectOption(String(p.id));
  await dialog().getByRole('button', { name: 'Create purchase order' }).click();
  await saved('Purchase order created');
  const cancelled = (await get('/orders')).find(
    (x) => x.items.some((i) => i.product_id === p.id) && x.id !== o.id,
  );
  await page.getByRole('button', { name: cancelled.number, exact: true }).click();
  await dialog().getByRole('button', { name: 'Cancel purchase order', exact: true }).click();
  await dialog().getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('cancelled');
  await close();
  record('Cancel a purchase order with confirmation');
  await page.goto(base + '/inventory');
  await page.getByLabel('Search products, SKU or barcode…').fill(sku);
  await page
    .getByRole('button', { name: new RegExp(productName) })
    .first()
    .click();
  await dialog().getByRole('button', { name: 'Archive product', exact: true }).click();
  await dialog().getByRole('button', { name: 'Confirm archive' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('archived');
  await expect(dialog().getByRole('button', { name: 'Adjust stock', exact: true })).toBeDisabled();
  await dialog().getByRole('button', { name: 'Restore product' }).click();
  await expect(dialog().locator('.detail-hero .badge')).toHaveText('in stock');
  await close();
  record('Archive confirmation, disabled stock changes, and restore');
  await page.goto(base + '/movements');
  await page.getByLabel('Movement product').selectOption(String(p.id));
  await expect(page.locator('tbody tr')).toHaveCount(7);
  await page.getByLabel('Movement type').selectOption('TRANSFER_IN');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  let downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV' }).click();
  let download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('stockly-movements.csv');
  await download.saveAs('.run/movements.csv');
  record('Movement filters and CSV download');
  await page.goto(base + '/reports');
  await page.getByLabel('Summary period').selectOption('90');
  await expect(page.locator('.movement-summary-grid')).toContainText('transfer in');
  downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Inventory CSV' }).click();
  download = await downloadPromise;
  await download.saveAs('.run/inventory.csv');
  record('Live reports and inventory CSV download');
  await page.goto(base + '/settings');
  await page.getByLabel('Business name').fill('Browser verified workspace');
  await page.getByLabel('Currency code').selectOption('EUR');
  await page.getByLabel('Currency symbol').fill('€');
  await page.getByLabel('Default reorder point').fill('17');
  await page.getByLabel('Date format').selectOption('YYYY-MM-DD');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Workspace settings saved');
  await page.goto(base + '/');
  await expect(page.locator('.overview-ribbon')).toContainText('Browser verified workspace');
  await expect(page.locator('.kpi.featured')).toContainText('€');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await expect(dialog().getByLabel('Reorder point')).toHaveValue('17');
  await close();
  record('Persist settings and reflect currency/business/default reorder point');
  await page.keyboard.press('Control+k');
  await expect(dialog()).toBeVisible();
  await page.getByLabel('Search commands and products').fill('Inventory');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(dialog()).toHaveCount(0);
  record('Command palette keyboard navigation');
  await page.keyboard.press('Control+k');
  await page.getByLabel('Search commands and products').fill('Add product');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(dialog().getByLabel('Product name', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog()).toHaveCount(0);
  record('Command quick actions, initial form focus, Escape dismissal');
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [path, heading] of routes) {
      await page.goto(base + path);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
    }
    record(`All eight pages at ${width}px without page overflow`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.locator('.sidebar')).toHaveClass(/is-open/);
  await page.locator('.sidebar').getByRole('link', { name: 'Inventory' }).click();
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.locator('.sidebar')).not.toHaveClass(/is-open/);
  record('Mobile drawer navigation');
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await expect(dialog()).toBeVisible();
  expect(await dialog().evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await close();
  record('Mobile form layout');
  expect(errors).toEqual([]);
  record('No unexpected browser console errors or server failures');
  writeFileSync(
    '.run/browser-results.json',
    JSON.stringify({ checks, errors, date: new Date().toISOString() }, null, 2),
  );
} catch (error) {
  await page.screenshot({ path: '.run/browser-failure.png', fullPage: true });
  console.error('Browser check failed at', page.url());
  throw error;
} finally {
  if (originalSettings)
    await context.request.put(base + '/api/settings', { data: originalSettings });
  await browser.close();
}
console.log(
  `Passed ${checks.length} browser checks. Test fixtures remain identifiable by BROWSER SKU; reseed explicitly to reset the demo.`,
);
