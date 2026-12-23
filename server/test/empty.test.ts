import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { db, pool, rows, sql } from '../src/db/index.js';
import { applyMigrations } from '../src/db/migrations.js';
const api = request(app);
beforeAll(async () => {
  const actual = (await rows(sql`SELECT current_database() AS name`))[0].name;
  if (actual !== process.env.STOCKLY_TEST_DATABASE || !actual.startsWith('stockly_test_'))
    throw new Error('Use root npm test with an isolated database.');
});
afterAll(async () => pool.end());
describe('schema-only workspace', () => {
  it('migrates only the singleton settings row and is repeatable', async () => {
    await applyMigrations(db);
    const w = (await api.get('/api/workspace').expect(200)).body;
    expect(w.settings.business_name).toBe('My business');
    expect(w.kpis).toEqual({ cost_value: '0', retail_value: '0', units: 0 });
    for (const key of ['products', 'suppliers', 'categories', 'locations', 'orders', 'recent'])
      expect(w[key]).toEqual([]);
    for (const table of [
      'categories',
      'suppliers',
      'locations',
      'products',
      'inventory_levels',
      'stock_movements',
      'purchase_orders',
      'purchase_order_items',
    ])
      expect(Number((await pool.query(`SELECT count(*) FROM ${table}`)).rows[0].count)).toBe(0);
    expect(await rows(sql`SELECT * FROM business_settings`)).toHaveLength(1);
  });
  it('serves empty directories, zero analytics, header-only exports, and clear missing records', async () => {
    for (const path of [
      '/products',
      '/locations',
      '/suppliers',
      '/categories',
      '/orders',
      '/analytics/summary',
    ])
      expect((await api.get('/api' + path).expect(200)).body).toEqual([]);
    expect((await api.get('/api/movements').expect(200)).body).toMatchObject({
      items: [],
      total: 0,
      page: 1,
    });
    for (const days of [14, 30, 90]) {
      const r = await api.get(`/api/analytics/trend?days=${days}`).expect(200);
      expect(r.body).toHaveLength(days);
      expect(r.body.every((d: any) => d.incoming === 0 && d.outgoing === 0)).toBe(true);
    }
    for (const kind of ['inventory', 'movements'])
      expect(
        (await api.get(`/api/export/${kind}`).expect(200)).text.trim().split('\r\n'),
      ).toHaveLength(1);
    for (const path of ['/products/1', '/orders/1']) await api.get('/api' + path).expect(404);
    await api.get('/api/orders/invalid').expect(400);
    await api.get('/api/health').expect(200);
  });
  it('preserves real business settings on subsequent migrations', async () => {
    const settings = {
      businessName: 'Actual business',
      currencyCode: 'EUR',
      currencySymbol: '€',
      lowStockThreshold: 3,
      dateFormat: 'YYYY-MM-DD',
    };
    await api.put('/api/settings').send(settings).expect(200);
    await applyMigrations(db);
    expect((await api.get('/api/settings').expect(200)).body.businessName).toBe('Actual business');
  });
  it('can onboard the first category, supplier, location, product, and receipt without any seed', async () => {
    const c = (
      await api
        .post('/api/categories')
        .send({ name: 'First category', color: '#52725e' })
        .expect(201)
    ).body;
    const s = (await api.post('/api/suppliers').send({ name: 'First supplier' }).expect(201)).body;
    const l = (await api.post('/api/locations').send({ name: 'First location' }).expect(201)).body;
    const p = (
      await api
        .post('/api/products')
        .send({
          name: 'First product',
          sku: 'FIRST-001',
          categoryId: c.id,
          supplierId: s.id,
          cost: '4.25',
          price: '8.50',
        })
        .expect(201)
    ).body;
    await api
      .post('/api/stock/adjust')
      .send({ productId: p.id, locationId: l.id, type: 'IN', quantity: 5, reason: 'First receipt' })
      .expect(201);
    const w = (await api.get('/api/workspace').expect(200)).body;
    expect(w.kpis).toEqual({ cost_value: '21.25', retail_value: '42.50', units: 5 });
    expect(w.products).toHaveLength(1);
    expect(w.recent).toHaveLength(1);
  });
});
