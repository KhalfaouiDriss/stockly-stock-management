import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, rows, sql } from '../src/db/index.js';
import { seed } from '../src/db/seed.js';
const api = request(app);
let sequence = 0;
async function product(overrides: Record<string, unknown> = {}) {
  const response = await api
    .post('/api/products')
    .send({
      name: 'Integration product',
      sku: `TEST-${++sequence}`,
      categoryId: 1,
      supplierId: 1,
      cost: '0.10',
      price: '0.30',
      reorderPoint: 5,
      ...overrides,
    })
    .expect(201);
  return response.body;
}
async function adjust(id: number, type = 'IN', quantity = 10, locationId = 1) {
  return api.post('/api/stock/adjust').send({
    productId: id,
    locationId,
    type,
    quantity,
    reason: 'Integration stock change',
    reference: 'TEST',
  });
}
async function detail(id: number) {
  return (await api.get(`/api/products/${id}`).expect(200)).body;
}
async function order(productId: number, status = 'ORDERED', items?: unknown[]) {
  return (
    await api
      .post('/api/orders')
      .send({
        supplierId: 1,
        locationId: 1,
        status,
        items: items || [{ productId, quantity: 10, unitCost: '0.10' }],
      })
      .expect(201)
  ).body;
}
async function orderDetail(id: number) {
  return (await api.get(`/api/orders/${id}`).expect(200)).body;
}
beforeAll(async () => {
  const actual = (await rows(sql`SELECT current_database() AS name`))[0].name;
  if (
    !process.env.STOCKLY_TEST_DATABASE ||
    actual !== process.env.STOCKLY_TEST_DATABASE ||
    !actual.startsWith('stockly_test_')
  )
    throw new Error(
      'Run npm test from the repository root; refusing to modify a non-test database.',
    );
  await seed();
}, 20000);
afterAll(async () => {
  await pool.end();
});

describe('workspace and reproducible demo', () => {
  it('has a healthy database and populated workspace', async () => {
    expect((await api.get('/api/health').expect(200)).body.database).toBe('connected');
    const w = (await api.get('/api/workspace').expect(200)).body;
    expect(w.products).toHaveLength(34);
    expect(w.locations).toHaveLength(3);
    expect(w.suppliers).toHaveLength(6);
    expect(w.categories).toHaveLength(6);
    expect(w.products.filter((p: any) => p.status === 'Low stock')).toHaveLength(4);
    expect(w.products.filter((p: any) => p.status === 'Out of stock')).toHaveLength(2);
    expect(w.orders.map((o: any) => o.status)).toEqual(
      expect.arrayContaining(['PARTIALLY_RECEIVED', 'RECEIVED', 'ORDERED', 'DRAFT', 'CANCELLED']),
    );
    expect(w.kpis.units).toBe(w.products.reduce((n: number, p: any) => n + p.quantity, 0));
  });
  it('has a fully reconciled 514-entry ledger', async () => {
    const mismatches = await rows(
      sql`SELECT i.id FROM inventory_levels i LEFT JOIN stock_movements m ON m.product_id=i.product_id AND m.location_id=i.location_id GROUP BY i.id HAVING i.quantity<>coalesce(sum(m.quantity),0)`,
    );
    expect(mismatches).toHaveLength(0);
    expect((await api.get('/api/movements?limit=1').expect(200)).body.total).toBe(514);
  });
  it('serves every read route and validates periods', async () => {
    for (const path of [
      '/products',
      '/products/1',
      '/categories',
      '/suppliers',
      '/locations',
      '/orders',
      '/orders/1',
      '/settings',
      '/analytics/summary?days=14',
      '/analytics/summary?days=90',
    ])
      await api.get('/api' + path).expect(200);
    for (const days of [14, 30, 90])
      expect((await api.get(`/api/analytics/trend?days=${days}`).expect(200)).body).toHaveLength(
        days,
      );
    await api.get('/api/analytics/trend?days=15').expect(400);
    await api.get('/api/analytics/summary?days=0').expect(400);
  });
});
describe('products and directories', () => {
  it('creates, reads, edits, archives, and restores a product', async () => {
    const p = await product({ barcode: '123456789', description: 'Test description' });
    expect((await detail(p.id)).cost).toBe('0.10');
    await api
      .put(`/api/products/${p.id}`)
      .send({ ...p, name: 'Updated product', cost: '12.34' })
      .expect(200);
    expect((await detail(p.id)).name).toBe('Updated product');
    await api.post(`/api/products/${p.id}/archive`).send({ archived: true }).expect(200);
    expect((await detail(p.id)).status).toBe('Archived');
    expect((await adjust(p.id)).status).toBe(409);
    await api.post(`/api/products/${p.id}/archive`).send({ archived: false }).expect(200);
    expect((await detail(p.id)).archived).toBe(false);
  });
  it('rejects duplicate SKUs, missing foreign keys, and invalid money', async () => {
    const p = await product();
    await api
      .post('/api/products')
      .send({ ...p })
      .expect(409);
    await api
      .post('/api/products')
      .send({ ...p, sku: 'BAD-FK', categoryId: 999999 })
      .expect(400);
    for (const cost of ['-1', '1.234', 'NaN'])
      await api
        .post('/api/products')
        .send({ ...p, sku: 'BAD-MONEY', cost })
        .expect(400);
    await api.post('/api/products').send({}).expect(400);
  });
  it('creates and edits suppliers and locations, and creates categories', async () => {
    const s = (
      await api
        .post('/api/suppliers')
        .send({ name: 'Test supplier', email: 'hello@example.com', leadTime: 4 })
        .expect(201)
    ).body;
    await api
      .put(`/api/suppliers/${s.id}`)
      .send({ ...s, contact: 'Updated contact' })
      .expect(200);
    expect((await api.get('/api/suppliers')).body.find((r: any) => r.id === s.id).contact).toBe(
      'Updated contact',
    );
    await api.post('/api/suppliers').send({ name: 'Invalid', email: 'not an email' }).expect(400);
    const l = (
      await api.post('/api/locations').send({ name: 'Test studio', type: 'Studio' }).expect(201)
    ).body;
    await api
      .put(`/api/locations/${l.id}`)
      .send({ ...l, manager: 'New manager' })
      .expect(200);
    expect((await api.get('/api/locations')).body.find((r: any) => r.id === l.id).manager).toBe(
      'New manager',
    );
    await api.post('/api/categories').send({ name: 'Test category', color: '#abcdef' }).expect(201);
    await api.post('/api/categories').send({ name: 'Bad category', color: 'red' }).expect(400);
  });
  it('persists settings and validates currency codes', async () => {
    const body = {
      businessName: 'Test workspace',
      currencyCode: 'EUR',
      currencySymbol: '€',
      lowStockThreshold: 6,
      dateFormat: 'YYYY-MM-DD',
    };
    await api.put('/api/settings').send(body).expect(200);
    expect((await api.get('/api/settings')).body.businessName).toBe(body.businessName);
    expect((await api.get('/api/workspace')).body.settings.currency_symbol).toBe('€');
    await api
      .put('/api/settings')
      .send({ ...body, currencyCode: 'ZZZ' })
      .expect(400);
  });
  it('returns clear validation and not-found responses', async () => {
    for (const path of ['/products/999999', '/orders/999999', '/unknown'])
      await api.get('/api' + path).expect(404);
    await api.get('/api/products/nope').expect(400);
    for (const resource of ['products', 'suppliers', 'locations']) {
      const body = resource === 'products' ? await product() : { name: 'Missing' };
      await api.put(`/api/${resource}/999999`).send(body).expect(404);
    }
    await api.post('/api/products/999999/archive').send({ archived: true }).expect(404);
    await api
      .post('/api/products')
      .set('Content-Type', 'application/json')
      .send('{broken')
      .expect(400);
  });
});
describe('atomic stock and immutable ledger', () => {
  it('records in, out, exact adjustments, and a zero count with correct balances', async () => {
    const p = await product();
    let r = await adjust(p.id);
    expect(r.status).toBe(201);
    expect(r.body.balance).toBe(10);
    r = await adjust(p.id, 'OUT', 3);
    expect(r.body.quantity).toBe(-3);
    expect(r.body.balance).toBe(7);
    r = await adjust(p.id, 'ADJUSTMENT', 4);
    expect(r.body.quantity).toBe(-3);
    expect(r.body.balance).toBe(4);
    r = await adjust(p.id, 'ADJUSTMENT', 0);
    expect(r.body.balance).toBe(0);
    const p2 = await detail(p.id);
    expect(p2.quantity).toBe(0);
    expect(p2.movements).toHaveLength(4);
  });
  it('rejects negative stock without changing inventory or the ledger', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 4);
    const result = await adjust(p.id, 'OUT', 5);
    expect(result.status).toBe(409);
    expect(result.body.error).toMatch(/4 units available/);
    const current = await detail(p.id);
    expect(current.quantity).toBe(4);
    expect(current.movements).toHaveLength(1);
    expect((await adjust(p.id, 'IN', 0)).status).toBe(400);
    expect((await adjust(p.id, 'OUT', -1)).status).toBe(400);
    expect((await adjust(p.id, 'IN', 1.5)).status).toBe(400);
  });
  it('serializes concurrent withdrawals without overselling', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 10);
    const results = await Promise.all([adjust(p.id, 'OUT', 7), adjust(p.id, 'OUT', 7)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await detail(p.id)).quantity).toBe(3);
  });
  it('transfers atomically with paired movements and a shared reference', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 10);
    const result = await api
      .post('/api/stock/transfer')
      .send({
        productId: p.id,
        fromLocationId: 1,
        toLocationId: 2,
        quantity: 4,
        note: 'Move shelves',
      })
      .expect(201);
    expect(result.body.movements.map((m: any) => m.quantity)).toEqual([-4, 4]);
    expect(result.body.movements.every((m: any) => m.reference === result.body.reference)).toBe(
      true,
    );
    const p2 = await detail(p.id);
    expect(p2.quantity).toBe(10);
    expect(p2.levels.find((l: any) => l.locationId === 1).quantity).toBe(6);
    expect(p2.levels.find((l: any) => l.locationId === 2).quantity).toBe(4);
  });
  it('rolls back transfers on invalid destination or insufficient source stock', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 10);
    for (const [toLocationId, quantity, status] of [
      [999999, 3, 404],
      [2, 11, 409],
      [1, 3, 400],
    ])
      await api
        .post('/api/stock/transfer')
        .send({ productId: p.id, fromLocationId: 1, toLocationId, quantity })
        .expect(status);
    const current = await detail(p.id);
    expect(current.quantity).toBe(10);
    expect(current.movements).toHaveLength(1);
    expect(current.levels).toHaveLength(1);
  });
  it('handles opposing concurrent transfers without deadlock or lost units', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 10, 1);
    await adjust(p.id, 'IN', 10, 2);
    const results = await Promise.all([
      api
        .post('/api/stock/transfer')
        .send({ productId: p.id, fromLocationId: 1, toLocationId: 2, quantity: 3 }),
      api
        .post('/api/stock/transfer')
        .send({ productId: p.id, fromLocationId: 2, toLocationId: 1, quantity: 4 }),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect((await detail(p.id)).quantity).toBe(20);
  });
  it('prohibits direct SQL ledger updates and deletes', async () => {
    await expect(
      pool.query("UPDATE stock_movements SET reason='changed' WHERE id=1"),
    ).rejects.toThrow('immutable');
    await expect(pool.query('DELETE FROM stock_movements WHERE id=1')).rejects.toThrow('immutable');
    await expect(
      pool.query('UPDATE inventory_levels SET quantity=-1 WHERE id=1'),
    ).rejects.toThrow();
  });
  it('filters and paginates the ledger by search, type, product, location, and date', async () => {
    const p = await product();
    await adjust(p.id, 'IN', 3);
    const today = new Date().toISOString().slice(0, 10);
    const response = await api
      .get(
        `/api/movements?search=TEST&type=IN&productId=${p.id}&locationId=1&from=${today}&to=${today}&limit=1&page=1`,
      )
      .expect(200);
    expect(response.body.total).toBe(1);
    expect(response.body.items[0].product_id).toBe(p.id);
    expect(
      (await api.get(`/api/movements?productId=${p.id}&page=2&limit=1`)).body.items,
    ).toHaveLength(0);
    await api.get('/api/movements?from=invalid').expect(400);
  });
});
describe('purchase orders', () => {
  it('supports draft → ordered → partial → received, with exact decimal totals', async () => {
    const p = await product(),
      o = await order(p.id, 'DRAFT');
    let d = await orderDetail(o.id);
    expect(d.total).toBe('1.00');
    const line = d.items[0];
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: line.id, quantity: 1 }] })
      .expect(409);
    await api.patch(`/api/orders/${o.id}/status`).send({ status: 'ORDERED' }).expect(200);
    let r = await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: line.id, quantity: 4 }] })
      .expect(200);
    expect(r.body.status).toBe('PARTIALLY_RECEIVED');
    expect((await detail(p.id)).quantity).toBe(4);
    r = await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: line.id, quantity: 6 }] })
      .expect(200);
    expect(r.body.status).toBe('RECEIVED');
    expect((await detail(p.id)).quantity).toBe(10);
    d = await orderDetail(o.id);
    expect(d.received).toBe(10);
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: line.id, quantity: 1 }] })
      .expect(409);
    await api.patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(409);
  });
  it('rejects overreceiving and duplicate lines without changing stock', async () => {
    const p = await product(),
      o = await order(p.id),
      d = await orderDetail(o.id),
      line = d.items[0];
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: line.id, quantity: 11 }] })
      .expect(409);
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({
        items: [
          { itemId: line.id, quantity: 1 },
          { itemId: line.id, quantity: 1 },
        ],
      })
      .expect(400);
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({ items: [{ itemId: 999999, quantity: 1 }] })
      .expect(400);
    expect((await detail(p.id)).quantity).toBe(0);
    expect((await orderDetail(o.id)).received).toBe(0);
  });
  it('rolls back all receipt lines when a later line is invalid', async () => {
    const a = await product(),
      b = await product(),
      o = await order(a.id, 'ORDERED', [
        { productId: a.id, quantity: 5, unitCost: '0.10' },
        { productId: b.id, quantity: 5, unitCost: '0.10' },
      ]),
      d = await orderDetail(o.id);
    await api
      .post(`/api/orders/${o.id}/receive`)
      .send({
        items: [
          { itemId: d.items[0].id, quantity: 2 },
          { itemId: d.items[1].id, quantity: 6 },
        ],
      })
      .expect(409);
    expect((await detail(a.id)).movements).toHaveLength(0);
    expect((await detail(b.id)).quantity).toBe(0);
    expect((await orderDetail(o.id)).received).toBe(0);
  });
  it('serializes concurrent receiving and prevents double receipt', async () => {
    const p = await product(),
      o = await order(p.id),
      d = await orderDetail(o.id);
    const receive = () =>
      api
        .post(`/api/orders/${o.id}/receive`)
        .send({ items: [{ itemId: d.items[0].id, quantity: 10 }] });
    const result = await Promise.all([receive(), receive()]);
    expect(result.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await detail(p.id)).quantity).toBe(10);
  });
  it('cancels unreceived orders and rejects invalid transitions', async () => {
    const p = await product(),
      o = await order(p.id, 'DRAFT');
    await api.patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(200);
    await api.patch(`/api/orders/${o.id}/status`).send({ status: 'ORDERED' }).expect(409);
    await api.patch('/api/orders/999999/status').send({ status: 'ORDERED' }).expect(404);
  });
  it('rejects mismatched suppliers and duplicate products atomically', async () => {
    const p = await product({ supplierId: 2 });
    const before = (await api.get('/api/orders')).body.length;
    const line = { productId: p.id, quantity: 1, unitCost: '0.10' };
    await api
      .post('/api/orders')
      .send({ supplierId: 1, locationId: 1, items: [line] })
      .expect(400);
    await api
      .post('/api/orders')
      .send({ supplierId: 2, locationId: 1, items: [line, line] })
      .expect(400);
    expect((await api.get('/api/orders')).body).toHaveLength(before);
  });
});
describe('CSV downloads', () => {
  it('exports real inventory with spreadsheet-safe escaping', async () => {
    await product({ name: '=SUM(1,2) "test"' });
    const r = await api
      .get('/api/export/inventory')
      .expect(200)
      .expect('Content-Type', /text\/csv/)
      .expect('Content-Disposition', /attachment/);
    expect(r.text).toContain('"SKU","Name"');
    expect(r.text).toContain('"\'=SUM(1,2) ""test"""');
  });
  it('exports filtered movements and rejects unknown exports', async () => {
    const p = await product();
    await adjust(p.id);
    const r = await api.get(`/api/export/movements?productId=${p.id}`).expect(200);
    expect(r.text).toContain(p.sku);
    expect(r.text.trim().split('\r\n')).toHaveLength(2);
    await api.get('/api/export/unknown').expect(400);
  });
});

describe('cross-order receiving concurrency', () => {
  it('receives overlapping orders entered in opposite product order without deadlocks', async () => {
    const products = [];
    for (let i = 0; i < 8; i++) products.push(await product());
    const lines = products.map((p) => ({ productId: p.id, quantity: 2, unitCost: '0.10' }));
    const a = await order(products[0].id, 'ORDERED', lines);
    const b = await order(products[0].id, 'ORDERED', [...lines].reverse());
    const [da, db] = await Promise.all([orderDetail(a.id), orderDetail(b.id)]);
    const receive = (o: any) =>
      api
        .post(`/api/orders/${o.id}/receive`)
        .send({ items: o.items.map((i: any) => ({ itemId: i.id, quantity: 2 })) });
    const result = await Promise.all([receive(da), receive(db)]);
    expect(result.map((r) => r.status)).toEqual([200, 200]);
    for (const p of products) expect((await detail(p.id)).quantity).toBe(4);
  });
});

describe('large ledger export', () => {
  it('exports every matching movement beyond the API page-size limit', async () => {
    const p = await product();
    await pool.query(
      "INSERT INTO stock_movements(product_id,location_id,type,quantity,balance,reason) SELECT $1,1,'ADJUSTMENT',0,0,'Verified zero count' FROM generate_series(1,10001)",
      [p.id],
    );
    const response = await api.get(`/api/export/movements?productId=${p.id}`).expect(200);
    expect(response.text.trim().split('\r\n')).toHaveLength(10002);
  });
});

describe('resettable demo', () => {
  it('repeats the seed without duplicating rows or changing catalog balances', async () => {
    await seed();
    const first = (await api.get('/api/workspace').expect(200)).body;
    await seed();
    const second = (await api.get('/api/workspace').expect(200)).body;
    const catalog = (w: any) => w.products.map((p: any) => [p.id, p.sku, p.cost, p.quantity]);
    expect(catalog(second)).toEqual(catalog(first));
    expect(second.kpis).toEqual(first.kpis);
    expect(second.products).toHaveLength(34);
    expect(second.orders).toHaveLength(6);
    expect((await api.get('/api/movements?limit=1')).body.total).toBe(514);
  });
});
