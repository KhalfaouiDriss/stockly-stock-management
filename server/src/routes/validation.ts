import { z } from 'zod';
export const id = z.coerce.number().int().positive().max(2147483647);
const text = (max: number) => z.string().trim().max(max);
const money = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(
    z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a nonnegative amount with up to two decimals'),
  );
export const productSchema = z.object({
  name: text(160).min(1),
  sku: text(50).min(1),
  barcode: text(60).default(''),
  description: text(2000).default(''),
  categoryId: id,
  supplierId: id,
  cost: money,
  price: money,
  unit: z.enum(['pcs', 'kg', 'box', 'pack', 'litre', 'metre']).default('pcs'),
  reorderPoint: z.coerce.number().int().min(0).max(1000000).default(10),
  archived: z.boolean().default(false),
});
export const supplierSchema = z.object({
  name: text(120).min(1),
  contact: text(120).default(''),
  email: z.union([z.email(), z.literal('')]).default(''),
  phone: text(50).default(''),
  leadTime: z.coerce.number().int().min(0).max(365).default(7),
});
export const locationSchema = z.object({
  name: text(120).min(1),
  type: z.enum(['Store', 'Warehouse', 'Studio', 'Office']).default('Warehouse'),
  address: text(500).default(''),
  manager: text(120).default(''),
});
export const stockSchema = z
  .object({
    productId: id,
    locationId: id,
    type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
    quantity: z.coerce.number().int().min(0).max(1000000),
    reason: text(500).min(1),
    reference: text(100).default(''),
  })
  .refine((v) => v.type === 'ADJUSTMENT' || v.quantity > 0, {
    message: 'Quantity must be positive',
    path: ['quantity'],
  });
export const transferSchema = z.object({
  productId: id,
  fromLocationId: id,
  toLocationId: id,
  quantity: z.coerce.number().int().min(1).max(1000000),
  note: text(500).default(''),
});
export const orderSchema = z.object({
  supplierId: id,
  locationId: id,
  status: z.enum(['DRAFT', 'ORDERED']).default('DRAFT'),
  notes: text(2000).default(''),
  items: z
    .array(
      z.object({
        productId: id,
        quantity: z.coerce.number().int().min(1).max(1000000),
        unitCost: money,
      }),
    )
    .min(1)
    .max(100),
});
export const receiveSchema = z.object({
  items: z
    .array(z.object({ itemId: id, quantity: z.coerce.number().int().min(1).max(1000000) }))
    .min(1)
    .max(100),
});
export const settingsSchema = z.object({
  businessName: text(120).min(1),
  currencyCode: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .refine((v) => {
      try {
        new Intl.NumberFormat('en', { style: 'currency', currency: v });
        return Intl.supportedValuesOf('currency').includes(v);
      } catch {
        return false;
      }
    }, 'Choose a valid currency code'),
  currencySymbol: text(8).min(1),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000000),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']),
});
export const movementQuery = z.object({
  search: text(160).optional(),
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT']).optional(),
  productId: id.optional(),
  locationId: id.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: id.default(1),
  limit: z.coerce.number().int().min(1).max(10000).default(25),
});
