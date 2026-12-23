import { db, rows, sql, type Executor } from '../db/index.js';
import { assert } from './errors.js';
export type StockInput = {
  productId: number;
  locationId: number;
  quantity: number;
  type: 'IN' | 'OUT' | 'ADJUSTMENT';
  reason: string;
  reference: string;
};
export async function changeStock(
  tx: Executor,
  input: {
    productId: number;
    locationId: number;
    quantity: number;
    type: string;
    reason: string;
    reference: string;
  },
  exact = false,
) {
  const [p] = await rows(
    sql`SELECT id,archived FROM products WHERE id=${input.productId} FOR SHARE`,
    tx,
  );
  assert(p, 404, 'Product not found');
  assert(!p.archived, 409, 'Restore this product before changing stock');
  const [location] = await rows(sql`SELECT id FROM locations WHERE id=${input.locationId}`, tx);
  assert(location, 404, 'Location not found');
  await tx.execute(
    sql`INSERT INTO inventory_levels(product_id,location_id,quantity) VALUES(${input.productId},${input.locationId},0) ON CONFLICT(product_id,location_id) DO NOTHING`,
  );
  const [level] = await rows(
    sql`SELECT quantity FROM inventory_levels WHERE product_id=${input.productId} AND location_id=${input.locationId} FOR UPDATE`,
    tx,
  );
  const delta = exact ? input.quantity - level.quantity : input.quantity;
  const balance = level.quantity + delta;
  assert(balance >= 0, 409, `Not enough stock: ${level.quantity} units available at this location`);
  assert(balance <= 100000000, 400, 'Stock limit exceeded');
  await tx.execute(
    sql`UPDATE inventory_levels SET quantity=${balance} WHERE product_id=${input.productId} AND location_id=${input.locationId}`,
  );
  const [movement] = await rows(
    sql`INSERT INTO stock_movements(product_id,location_id,type,quantity,balance,reason,reference) VALUES(${input.productId},${input.locationId},${input.type}::movement_type,${delta},${balance},${input.reason},${input.reference}) RETURNING *`,
    tx,
  );
  return movement;
}
export async function adjustStock(input: StockInput) {
  return db.transaction(async (tx) =>
    changeStock(
      tx,
      { ...input, quantity: input.type === 'OUT' ? -input.quantity : input.quantity },
      input.type === 'ADJUSTMENT',
    ),
  );
}
export async function transferStock(input: {
  productId: number;
  fromLocationId: number;
  toLocationId: number;
  quantity: number;
  note: string;
}) {
  assert(input.fromLocationId !== input.toLocationId, 400, 'Choose two different locations');
  return db.transaction(async (tx) => {
    // Product advisory lock serializes paired transfers and avoids opposite-direction deadlocks.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.productId})`);
    const reference = `TR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const out = await changeStock(tx, {
      productId: input.productId,
      locationId: input.fromLocationId,
      quantity: -input.quantity,
      type: 'TRANSFER_OUT',
      reason: input.note || 'Location transfer',
      reference,
    });
    const incoming = await changeStock(tx, {
      productId: input.productId,
      locationId: input.toLocationId,
      quantity: input.quantity,
      type: 'TRANSFER_IN',
      reason: input.note || 'Location transfer',
      reference,
    });
    return { reference, movements: [out, incoming] };
  });
}
