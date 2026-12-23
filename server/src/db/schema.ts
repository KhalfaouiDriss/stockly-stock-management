import {
  pgTable,
  pgEnum,
  serial,
  integer,
  varchar,
  text,
  numeric,
  timestamp,
  boolean,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
const created = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
export const movementType = pgEnum('movement_type', [
  'IN',
  'OUT',
  'ADJUSTMENT',
  'TRANSFER_IN',
  'TRANSFER_OUT',
]);
export const orderStatus = pgEnum('order_status', [
  'DRAFT',
  'ORDERED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
]);
export const settings = pgTable(
  'business_settings',
  {
    id: integer().primaryKey().default(1),
    businessName: varchar('business_name', { length: 120 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull().default('GBP'),
    currencySymbol: varchar('currency_symbol', { length: 8 }).notNull().default('£'),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(10),
    dateFormat: varchar('date_format', { length: 20 }).notNull().default('DD/MM/YYYY'),
  },
  (t) => [
    check('singleton', sql`${t.id}=1`),
    check('threshold_nonnegative', sql`${t.lowStockThreshold}>=0`),
  ],
);
export const categories = pgTable('categories', {
  id: serial().primaryKey(),
  name: varchar({ length: 80 }).notNull().unique(),
  color: varchar({ length: 7 }).notNull().default('#52725e'),
});
export const suppliers = pgTable(
  'suppliers',
  {
    id: serial().primaryKey(),
    name: varchar({ length: 120 }).notNull(),
    contact: text().notNull().default(''),
    email: text().notNull().default(''),
    phone: text().notNull().default(''),
    leadTime: integer('lead_time').notNull().default(7),
    createdAt: created(),
  },
  (t) => [check('lead_nonnegative', sql`${t.leadTime}>=0`)],
);
export const locations = pgTable('locations', {
  id: serial().primaryKey(),
  name: varchar({ length: 120 }).notNull(),
  type: varchar({ length: 40 }).notNull().default('Warehouse'),
  address: text().notNull().default(''),
  manager: varchar({ length: 120 }).notNull().default(''),
  createdAt: created(),
});
export const products = pgTable(
  'products',
  {
    id: serial().primaryKey(),
    sku: varchar({ length: 50 }).notNull().unique(),
    barcode: varchar({ length: 60 }).notNull().default(''),
    name: varchar({ length: 160 }).notNull(),
    description: text().notNull().default(''),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    cost: numeric({ precision: 14, scale: 2 }).notNull(),
    price: numeric({ precision: 14, scale: 2 }).notNull(),
    unit: varchar({ length: 20 }).notNull().default('pcs'),
    reorderPoint: integer('reorder_point').notNull().default(10),
    archived: boolean().notNull().default(false),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('product_name_idx').on(t.name),
    index('barcode_idx').on(t.barcode),
    index('product_category_idx').on(t.categoryId),
    index('product_supplier_idx').on(t.supplierId),
    check('product_money_positive', sql`${t.cost}>=0 AND ${t.price}>=0`),
    check('reorder_positive', sql`${t.reorderPoint}>=0`),
  ],
);
export const inventory = pgTable(
  'inventory_levels',
  {
    id: serial().primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id),
    quantity: integer().notNull().default(0),
  },
  (t) => [
    uniqueIndex('inventory_product_location').on(t.productId, t.locationId),
    index('inventory_location_idx').on(t.locationId),
    check('inventory_nonnegative', sql`${t.quantity}>=0`),
  ],
);
export const movements = pgTable(
  'stock_movements',
  {
    id: serial().primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id),
    type: movementType().notNull(),
    quantity: integer().notNull(),
    balance: integer().notNull(),
    reason: text().notNull(),
    reference: text().notNull().default(''),
    createdAt: created(),
  },
  (t) => [
    index('movement_date_idx').on(t.createdAt),
    index('movement_product_idx').on(t.productId),
    index('movement_location_idx').on(t.locationId),
    check('movement_balance_nonnegative', sql`${t.balance}>=0`),
    check(
      'movement_sign',
      sql`(${t.type} IN ('IN','TRANSFER_IN') AND ${t.quantity}>0) OR (${t.type} IN ('OUT','TRANSFER_OUT') AND ${t.quantity}<0) OR ${t.type}='ADJUSTMENT'`,
    ),
  ],
);
export const orders = pgTable(
  'purchase_orders',
  {
    id: serial().primaryKey(),
    number: varchar({ length: 30 }).notNull().unique(),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id),
    status: orderStatus().notNull().default('DRAFT'),
    notes: text().notNull().default(''),
    createdAt: created(),
  },
  (t) => [index('order_status_idx').on(t.status)],
);
export const orderItems = pgTable(
  'purchase_order_items',
  {
    id: serial().primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    quantity: integer().notNull(),
    received: integer().notNull().default(0),
    unitCost: numeric('unit_cost', { precision: 14, scale: 2 }).notNull(),
  },
  (t) => [
    uniqueIndex('order_product_unique').on(t.orderId, t.productId),
    check(
      'order_item_valid',
      sql`${t.quantity}>0 AND ${t.received}>=0 AND ${t.received}<=${t.quantity} AND ${t.unitCost}>=0`,
    ),
  ],
);
