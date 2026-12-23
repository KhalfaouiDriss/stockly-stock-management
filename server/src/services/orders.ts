import { db, rows, sql } from '../db/index.js';
import { assert } from './errors.js';
import { changeStock } from './stock.js';
export async function createOrder(input: {
  supplierId: number;
  locationId: number;
  status: 'DRAFT' | 'ORDERED';
  notes: string;
  items: { productId: number; quantity: number; unitCost: string }[];
}) {
  return db.transaction(async (tx) => {
    assert(
      new Set(input.items.map((i) => i.productId)).size === input.items.length,
      400,
      'Each product can appear only once',
    );
    const [sequence] = await rows(
      sql`SELECT nextval(pg_get_serial_sequence('purchase_orders','id')) AS id`,
      tx,
    );
    const id = Number(sequence.id),
      number = `PO-${String(id).padStart(5, '0')}`;
    const [order] = await rows(
      sql`INSERT INTO purchase_orders(id,number,supplier_id,location_id,status,notes) VALUES(${id},${number},${input.supplierId},${input.locationId},${input.status}::order_status,${input.notes}) RETURNING *`,
      tx,
    );
    for (const item of input.items) {
      const [product] = await rows(
        sql`SELECT * FROM products WHERE id=${item.productId} FOR SHARE`,
        tx,
      );
      assert(product && !product.archived, 400, 'Choose an active product');
      assert(
        product.supplier_id === input.supplierId,
        400,
        'Products must belong to the selected supplier',
      );
      await tx.execute(
        sql`INSERT INTO purchase_order_items(order_id,product_id,quantity,unit_cost) VALUES(${id},${item.productId},${item.quantity},${item.unitCost})`,
      );
    }
    return order;
  });
}
export async function receiveOrder(id: number, items: { itemId: number; quantity: number }[]) {
  return db.transaction(async (tx) => {
    const [order] = await rows(sql`SELECT * FROM purchase_orders WHERE id=${id} FOR UPDATE`, tx);
    assert(order, 404, 'Purchase order not found');
    assert(
      ['ORDERED', 'PARTIALLY_RECEIVED'].includes(order.status),
      409,
      'Only ordered or partially received orders can be received',
    );
    assert(
      new Set(items.map((i) => i.itemId)).size === items.length,
      400,
      'Duplicate receiving line',
    );
    const lines = await rows(
      sql`SELECT * FROM purchase_order_items WHERE order_id=${id} ORDER BY product_id FOR UPDATE`,
      tx,
    );
    const receipts = items.map((input) => {
      const line = lines.find((l) => l.id === input.itemId);
      assert(line, 400, 'Line does not belong to this purchase order');
      return { input, line };
    });
    // Different POs can list the same products in opposite order. Always acquire
    // inventory locks in product order, independent of the PO item sequence.
    receipts.sort((a, b) => a.line.product_id - b.line.product_id);
    for (const { input, line } of receipts) {
      assert(
        line.received + input.quantity <= line.quantity,
        409,
        'Received quantity exceeds outstanding quantity',
      );
      await changeStock(tx, {
        productId: line.product_id,
        locationId: order.location_id,
        quantity: input.quantity,
        type: 'IN',
        reason: 'Purchase order received',
        reference: order.number,
      });
      await tx.execute(
        sql`UPDATE purchase_order_items SET received=received+${input.quantity} WHERE id=${line.id}`,
      );
    }
    const [remaining] = await rows(
      sql`SELECT sum(quantity-received)::int AS quantity FROM purchase_order_items WHERE order_id=${id}`,
      tx,
    );
    const status = remaining.quantity === 0 ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    await tx.execute(sql`UPDATE purchase_orders SET status=${status}::order_status WHERE id=${id}`);
    return { id, status };
  });
}
export async function setOrderStatus(id: number, status: 'ORDERED' | 'CANCELLED') {
  return db.transaction(async (tx) => {
    const [order] = await rows(sql`SELECT * FROM purchase_orders WHERE id=${id} FOR UPDATE`, tx);
    assert(order, 404, 'Purchase order not found');
    assert(
      status === 'ORDERED' ? order.status === 'DRAFT' : ['DRAFT', 'ORDERED'].includes(order.status),
      409,
      'This status transition is not allowed. Received stock cannot be cancelled.',
    );
    return (
      await rows(
        sql`UPDATE purchase_orders SET status=${status}::order_status WHERE id=${id} RETURNING *`,
        tx,
      )
    )[0];
  });
}
