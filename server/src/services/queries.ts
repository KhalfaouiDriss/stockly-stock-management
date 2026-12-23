import { rows, sql, type Executor, db } from '../db/index.js';
import { assert } from './errors.js';
export async function productList(executor: Executor = db) {
  return rows(
    sql`
 SELECT p.*, c.name AS category,c.color,s.name AS supplier,coalesce(sum(i.quantity),0)::int AS quantity,
 CASE WHEN p.archived THEN 'Archived' WHEN coalesce(sum(i.quantity),0)=0 THEN 'Out of stock' WHEN coalesce(sum(i.quantity),0)<=p.reorder_point THEN 'Low stock' ELSE 'In stock' END AS status,
 coalesce((SELECT json_agg(json_build_object('locationId',il.location_id,'quantity',il.quantity,'name',l.name) ORDER BY l.name) FROM inventory_levels il JOIN locations l ON l.id=il.location_id WHERE il.product_id=p.id),'[]') AS levels
 FROM products p JOIN categories c ON c.id=p.category_id JOIN suppliers s ON s.id=p.supplier_id LEFT JOIN inventory_levels i ON i.product_id=p.id GROUP BY p.id,c.id,s.id ORDER BY p.name`,
    executor,
  );
}
export async function orderList(executor: Executor = db) {
  return rows(
    sql`
 SELECT po.*,s.name AS supplier,l.name AS location,
 coalesce(sum(pi.quantity*pi.unit_cost),0)::text AS total,coalesce(sum(pi.quantity),0)::int AS units,coalesce(sum(pi.received),0)::int AS received,
 coalesce(json_agg(json_build_object('id',pi.id,'product_id',pi.product_id,'name',p.name,'sku',p.sku,'quantity',pi.quantity,'received',pi.received,'unit_cost',pi.unit_cost::text) ORDER BY pi.id) FILTER (WHERE pi.id IS NOT NULL),'[]') AS items
 FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id JOIN locations l ON l.id=po.location_id LEFT JOIN purchase_order_items pi ON pi.order_id=po.id LEFT JOIN products p ON p.id=pi.product_id GROUP BY po.id,s.id,l.id ORDER BY po.created_at DESC`,
    executor,
  );
}
export async function workspace() {
  return db.transaction(async (tx) => {
    // One consistent read snapshot for all dashboard and directory numbers.
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    const products = await productList(tx);
    const orders = await orderList(tx);
    const categories = await rows(
      sql`SELECT c.*,coalesce(sum(i.quantity*p.cost),0)::text AS value FROM categories c LEFT JOIN products p ON p.category_id=c.id LEFT JOIN inventory_levels i ON i.product_id=p.id GROUP BY c.id ORDER BY c.id`,
      tx,
    );
    const locations = await rows(
      sql`SELECT l.*,count(DISTINCT i.product_id) FILTER(WHERE i.quantity>0)::int AS item_count,coalesce(sum(i.quantity),0)::int AS units,coalesce(sum(i.quantity*p.cost),0)::text AS value FROM locations l LEFT JOIN inventory_levels i ON i.location_id=l.id LEFT JOIN products p ON p.id=i.product_id GROUP BY l.id ORDER BY l.id`,
      tx,
    );
    const suppliers = await rows(
      sql`SELECT s.*,(SELECT count(*)::int FROM products p WHERE p.supplier_id=s.id AND NOT p.archived) AS product_count,(SELECT count(*)::int FROM purchase_orders po WHERE po.supplier_id=s.id AND po.status IN ('ORDERED','PARTIALLY_RECEIVED')) AS open_orders FROM suppliers s ORDER BY s.name`,
      tx,
    );
    const [settings] = await rows(sql`SELECT * FROM business_settings WHERE id=1`, tx);
    const [kpis] = await rows(
      sql`SELECT coalesce(sum(i.quantity*p.cost),0)::text AS cost_value,coalesce(sum(i.quantity*p.price),0)::text AS retail_value,coalesce(sum(i.quantity),0)::int AS units FROM inventory_levels i JOIN products p ON p.id=i.product_id`,
      tx,
    );
    const recent = await movementList({ limit: 8 }, tx);
    return {
      products,
      orders,
      categories,
      locations,
      suppliers,
      settings,
      kpis,
      recent: recent.items,
    };
  });
}
export type MovementFilters = {
  search?: string;
  type?: string;
  productId?: number;
  locationId?: number;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
};
export async function movementList(f: MovementFilters, executor: Executor = db) {
  const parts = [sql`true`];
  if (f.search)
    parts.push(
      sql`(p.name ILIKE ${'%' + f.search + '%'} OR p.sku ILIKE ${'%' + f.search + '%'} OR m.reference ILIKE ${'%' + f.search + '%'} OR m.reason ILIKE ${'%' + f.search + '%'})`,
    );
  if (f.type) parts.push(sql`m.type::text=${f.type}`);
  if (f.productId) parts.push(sql`m.product_id=${f.productId}`);
  if (f.locationId) parts.push(sql`m.location_id=${f.locationId}`);
  if (f.from) parts.push(sql`m.created_at>=${f.from}::date`);
  if (f.to) parts.push(sql`m.created_at<${f.to}::date+interval '1 day'`);
  const where = sql.join(parts, sql` AND `),
    limit = f.limit || 25,
    page = f.page || 1;
  const [count] = await rows(
    sql`SELECT count(*)::int AS total FROM stock_movements m JOIN products p ON p.id=m.product_id WHERE ${where}`,
    executor,
  );
  const items = await rows(
    sql`SELECT m.*,p.name AS product,p.sku,l.name AS location FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN locations l ON l.id=m.location_id WHERE ${where} ORDER BY m.created_at DESC,m.id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
    executor,
  );
  return { items, total: count.total, page, limit };
}
export async function trend(days: number) {
  return rows(
    sql`SELECT d.day::date::text AS day,coalesce(sum(CASE WHEN m.type='IN' THEN m.quantity ELSE 0 END),0)::int AS incoming,coalesce(sum(CASE WHEN m.type='OUT' THEN -m.quantity ELSE 0 END),0)::int AS outgoing FROM generate_series(current_date-(${days}-1)*interval '1 day',current_date,interval '1 day') AS d(day) LEFT JOIN stock_movements m ON m.created_at>=d.day AND m.created_at<d.day+interval '1 day' GROUP BY d.day ORDER BY d.day`,
  );
}
export async function productDetail(id: number) {
  const product = (await productList()).find((p) => p.id === id);
  assert(product, 404, 'Product not found');
  return { ...product, movements: (await movementList({ productId: id, limit: 100 })).items };
}

export async function movementExport(filters: MovementFilters) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    const result: Awaited<ReturnType<typeof movementList>>['items'] = [];
    for (let page = 1; ; page++) {
      const batch = await movementList({ ...filters, page, limit: 10000 }, tx);
      result.push(...batch.items);
      if (result.length >= batch.total) return result;
    }
  });
}
