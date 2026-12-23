import './browser-env.mjs';
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
mkdirSync('docs/screenshots', { recursive: true });
try {
  for (const [path, name] of [
    ['/', 'overview'],
    ['/inventory', 'inventory'],
    ['/locations', 'locations'],
    ['/orders', 'orders'],
  ]) {
    await page.goto(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}${path}`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'docs/screenshots/mobile.png' });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Saved four desktop screenshots and a mobile screenshot with no console errors.');
} finally {
  await browser.close();
}
