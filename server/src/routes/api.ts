import { Router } from 'express';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, rows, sql } from '../db/index.js';
import { products, suppliers, locations, settings, categories } from '../db/schema.js';
import {
  workspace,
  productList,
  productDetail,
  movementList,
  movementExport,
  orderList,
  trend,
} from '../services/queries.js';
import { adjustStock, transferStock } from '../services/stock.js';
import { createOrder, receiveOrder, setOrderStatus } from '../services/orders.js';
import { assert } from '../services/errors.js';
import * as v from './validation.js';
export const api = Router();
api.get('/health', async (_req, res) => {
  await db.execute(sql`SELECT 1`);
  res.json({ status: 'ok', database: 'connected' });
});
api.get('/workspace', async (_req, res) => res.json(await workspace()));
api.get('/products', async (_req, res) => res.json(await productList()));
api.get('/products/:id', async (req, res) =>
  res.json(await productDetail(v.id.parse(req.params.id))),
);
api.post('/products', async (req, res) => {
  const body = v.productSchema.parse(req.body);
  res.status(201).json((await db.insert(products).values(body).returning())[0]);
});
api.put('/products/:id', async (req, res) => {
  const body = v.productSchema.parse(req.body);
  const [p] = await db
    .update(products)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(products.id, v.id.parse(req.params.id)))
    .returning();
  assert(p, 404, 'Product not found');
  res.json(p);
});
api.post('/products/:id/archive', async (req, res) => {
  const body = z.object({ archived: z.boolean() }).parse(req.body);
  const [p] = await db
    .update(products)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(products.id, v.id.parse(req.params.id)))
    .returning();
  assert(p, 404, 'Product not found');
  res.json(p);
});
api.get('/categories', async (_req, res) => res.json(await db.select().from(categories)));
api.post('/categories', async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(1).max(80),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    })
    .parse(req.body);
  res.status(201).json((await db.insert(categories).values(body).returning())[0]);
});
api.get('/suppliers', async (_req, res) => res.json(await db.select().from(suppliers)));
api.post('/suppliers', async (req, res) =>
  res
    .status(201)
    .json((await db.insert(suppliers).values(v.supplierSchema.parse(req.body)).returning())[0]),
);
api.put('/suppliers/:id', async (req, res) => {
  const [s] = await db
    .update(suppliers)
    .set(v.supplierSchema.parse(req.body))
    .where(eq(suppliers.id, v.id.parse(req.params.id)))
    .returning();
  assert(s, 404, 'Supplier not found');
  res.json(s);
});
api.get('/locations', async (_req, res) => res.json(await db.select().from(locations)));
api.post('/locations', async (req, res) =>
  res
    .status(201)
    .json((await db.insert(locations).values(v.locationSchema.parse(req.body)).returning())[0]),
);
api.put('/locations/:id', async (req, res) => {
  const [l] = await db
    .update(locations)
    .set(v.locationSchema.parse(req.body))
    .where(eq(locations.id, v.id.parse(req.params.id)))
    .returning();
  assert(l, 404, 'Location not found');
  res.json(l);
});
api.post('/stock/adjust', async (req, res) =>
  res.status(201).json(await adjustStock(v.stockSchema.parse(req.body))),
);
api.post('/stock/transfer', async (req, res) =>
  res.status(201).json(await transferStock(v.transferSchema.parse(req.body))),
);
api.get('/movements', async (req, res) =>
  res.json(await movementList(v.movementQuery.parse(req.query))),
);
api.get('/analytics/trend', async (req, res) =>
  res.json(
    await trend(
      z.coerce
        .number()
        .pipe(z.union([z.literal(14), z.literal(30), z.literal(90)]))
        .default(30)
        .parse(req.query.days),
    ),
  ),
);
api.get('/analytics/summary', async (req, res) => {
  const days = z.coerce.number().int().min(1).max(365).default(30).parse(req.query.days);
  res.json(
    await rows(
      sql`SELECT type,count(*)::int AS entries,sum(quantity)::int AS quantity FROM stock_movements WHERE created_at>=current_date-(${days}-1)*interval '1 day' GROUP BY type ORDER BY type`,
    ),
  );
});
api.get('/orders', async (_req, res) => res.json(await orderList()));
api.get('/orders/:id', async (req, res) => {
  const id = v.id.parse(req.params.id);
  const order = (await orderList()).find((o) => o.id === id);
  assert(order, 404, 'Purchase order not found');
  res.json(order);
});
api.post('/orders', async (req, res) =>
  res.status(201).json(await createOrder(v.orderSchema.parse(req.body))),
);
api.post('/orders/:id/receive', async (req, res) =>
  res.json(await receiveOrder(v.id.parse(req.params.id), v.receiveSchema.parse(req.body).items)),
);
api.patch('/orders/:id/status', async (req, res) =>
  res.json(
    await setOrderStatus(
      v.id.parse(req.params.id),
      z.object({ status: z.enum(['ORDERED', 'CANCELLED']) }).parse(req.body).status,
    ),
  ),
);
api.get('/settings', async (_req, res) => res.json((await db.select().from(settings))[0]));
api.put('/settings', async (req, res) => {
  const body = v.settingsSchema.parse(req.body);
  res.json(
    (
      await db
        .insert(settings)
        .values({ id: 1, ...body })
        .onConflictDoUpdate({ target: settings.id, set: body })
        .returning()
    )[0],
  );
});
function csvCell(value: unknown) {
  let s = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
api.get('/export/:kind', async (req, res) => {
  const kind = z.enum(['inventory', 'movements']).parse(req.params.kind);
  let data: Record<string, unknown>[];
  if (kind === 'inventory')
    data = (await productList()).map((p) => ({
      SKU: p.sku,
      Name: p.name,
      Category: p.category,
      Supplier: p.supplier,
      Cost: p.cost,
      Price: p.price,
      Quantity: p.quantity,
      Unit: p.unit,
      ReorderPoint: p.reorder_point,
      Status: p.status,
    }));
  else
    data = (await movementExport(v.movementQuery.parse(req.query))).map((m) => ({
      Date: new Date(m.created_at).toISOString(),
      Product: m.product,
      SKU: m.sku,
      Location: m.location,
      Type: m.type,
      Change: m.quantity,
      Balance: m.balance,
      Reason: m.reason,
      Reference: m.reference,
    }));
  const headers =
    kind === 'inventory'
      ? [
          'SKU',
          'Name',
          'Category',
          'Supplier',
          'Cost',
          'Price',
          'Quantity',
          'Unit',
          'ReorderPoint',
          'Status',
        ]
      : ['Date', 'Product', 'SKU', 'Location', 'Type', 'Change', 'Balance', 'Reason', 'Reference'];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="stockly-${kind}.csv"`);
  res.send(
    '\uFEFF' +
      [
        headers.map(csvCell).join(','),
        ...data.map((row) => headers.map((h) => csvCell(row[h])).join(',')),
      ].join('\r\n'),
  );
});
