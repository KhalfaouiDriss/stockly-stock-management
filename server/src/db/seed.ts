import { assertDemoSeedAllowed } from './config.js';
import { db, pool, sql } from './index.js';
import {
  categories,
  suppliers,
  locations,
  products,
  inventory,
  movements,
  settings,
  orders,
  orderItems,
} from './schema.js';
import { Decimal } from 'decimal.js';
export async function seed() {
  assertDemoSeedAllowed();
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE purchase_order_items,purchase_orders,stock_movements,inventory_levels,products,categories,suppliers,locations,business_settings RESTART IDENTITY CASCADE`,
    );
    await tx.insert(settings).values({
      businessName: 'Atlas & Oak Supply Co.',
      currencyCode: 'GBP',
      currencySymbol: '£',
      lowStockThreshold: 10,
      dateFormat: 'DD/MM/YYYY',
    });
    await tx.insert(categories).values([
      { name: 'Home & living', color: '#264d3c' },
      { name: 'Pantry & provisions', color: '#8ca678' },
      { name: 'Bath & body', color: '#d4e79a' },
      { name: 'Stationery', color: '#dca98f' },
      { name: 'Outdoor & travel', color: '#74959a' },
      { name: 'Coffee & tea', color: '#b5b19e' },
    ]);
    await tx.insert(suppliers).values([
      {
        name: 'Common Ground Ceramics',
        contact: 'Eleanor Shaw',
        email: 'hello@commonground.example',
        phone: '+44 20 7946 0101',
        leadTime: 14,
      },
      {
        name: 'Field & Found',
        contact: 'Oliver Reed',
        email: 'orders@fieldandfound.example',
        phone: '+44 117 496 0102',
        leadTime: 7,
      },
      {
        name: 'Botanical Works',
        contact: 'Amara Ellis',
        email: 'trade@botanicalworks.example',
        phone: '+44 161 496 0103',
        leadTime: 10,
      },
      {
        name: 'Paper & Press',
        contact: 'Theo Bennett',
        email: 'studio@paperandpress.example',
        phone: '+44 20 7946 0104',
        leadTime: 5,
      },
      {
        name: 'Northbound Goods',
        contact: 'Freya Collins',
        email: 'supply@northbound.example',
        phone: '+44 131 496 0105',
        leadTime: 12,
      },
      {
        name: 'Origin Roasters',
        contact: 'James Patel',
        email: 'wholesale@origin.example',
        phone: '+44 117 496 0106',
        leadTime: 4,
      },
    ]);
    await tx.insert(locations).values([
      {
        name: 'Shoreditch Store',
        type: 'Store',
        address: '28 Redchurch Street, London E2 7DP',
        manager: 'Sofia Chen',
      },
      {
        name: 'Hackney Warehouse',
        type: 'Warehouse',
        address: '14 Vyner Street, London E2 9DG',
        manager: 'Marcus Williams',
      },
      {
        name: 'Bristol Studio',
        type: 'Studio',
        address: '6 Stokes Croft, Bristol BS1 3PR',
        manager: 'Isla Thompson',
      },
    ]);
    const catalog: [string, number, string, string][] = [
      ['Speckled stoneware mug', 1, '8.50', '22.00'],
      ['Extra virgin olive oil', 2, '9.20', '18.00'],
      ['Botanical hand wash', 3, '6.40', '16.00'],
      ['Linen daily planner', 4, '7.80', '24.00'],
      ['Canvas market tote', 5, '12.00', '32.00'],
      ['House blend · 250g', 6, '6.50', '14.50'],
      ['Ribbed glass carafe', 1, '13.20', '34.00'],
      ['Oak serving board', 1, '22.50', '58.00'],
      ['Linen table napkins', 1, '16.00', '39.00'],
      ['Amber soy candle', 1, '9.80', '28.00'],
      ['Ceramic pour-over set', 1, '25.00', '64.00'],
      ['Woven storage basket', 1, '18.40', '45.00'],
      ['Wildflower honey', 2, '5.60', '12.50'],
      ['Smoked sea salt', 2, '3.80', '9.00'],
      ['Artisan dark chocolate', 2, '3.20', '7.50'],
      ['Sourdough cracker box', 2, '2.90', '6.50'],
      ['Preserved lemon jar', 2, '4.20', '10.00'],
      ['Cedarwood body oil', 3, '11.00', '29.00'],
      ['Oat milk soap bar', 3, '2.80', '8.00'],
      ['Sea mineral bath soak', 3, '6.20', '18.00'],
      ['Organic cotton towel', 3, '14.00', '36.00'],
      ['Botanical lip balm', 3, '2.10', '7.00'],
      ['Recycled notebook · A5', 4, '4.20', '14.00'],
      ['Brass ballpoint pen', 4, '9.50', '26.00'],
      ['Weekly desk pad', 4, '5.40', '16.00'],
      ['Letterpress card set', 4, '6.00', '18.00'],
      ['Insulated trail flask', 5, '16.50', '42.00'],
      ['Waxed canvas wash bag', 5, '19.00', '48.00'],
      ['Merino hiking socks', 5, '8.20', '22.00'],
      ['Picnic wool blanket', 5, '38.00', '95.00'],
      ['Ethiopia single origin', 6, '8.40', '18.00'],
      ['Ceremonial matcha tin', 6, '12.50', '28.00'],
      ['Earl Grey loose leaf', 6, '5.20', '13.00'],
      ['Stainless tea infuser', 6, '4.60', '12.00'],
    ];
    const now = new Date();
    now.setUTCHours(9, 0, 0, 0);
    const date = (days: number, hour = 0) =>
      new Date(now.getTime() - days * 86400000 + hour * 3600000);
    for (let i = 0; i < catalog.length; i++) {
      const [name, cat, cost, price] = catalog[i];
      const [p] = await tx
        .insert(products)
        .values({
          name,
          sku: `AO-${['HOM', 'PAN', 'BTH', 'PAP', 'OUT', 'COF'][cat - 1]}-${String(i + 1).padStart(3, '0')}`,
          barcode: `5060${String(100000000 + i).padStart(9, '0')}`,
          description:
            'Thoughtfully sourced for everyday rituals. Part of our independent makers collection.',
          categoryId: cat,
          supplierId: cat,
          cost,
          price,
          unit: 'pcs',
          reorderPoint: i < 6 ? 20 : 15,
          createdAt: date(65),
        })
        .returning();
      const total = i < 2 ? 0 : i < 6 ? [3, 5, 8, 12][i - 2] : 80 + ((i * 37) % 340);
      const counts = [
        Math.floor(total * 0.35),
        Math.floor(total * 0.5),
        total - Math.floor(total * 0.35) - Math.floor(total * 0.5),
      ];
      for (let loc = 1; loc <= 3; loc++) {
        let balance = counts[loc - 1] + 15;
        const history = [
          { day: 59, qty: balance, type: 'IN' as const, reason: 'Opening inventory' },
          { day: 42 - (i % 8), qty: -12, type: 'OUT' as const, reason: 'Retail fulfilment' },
          { day: 25 - (i % 12), qty: 18, type: 'IN' as const, reason: 'Supplier replenishment' },
          { day: 12 - (i % 6), qty: -9, type: 'OUT' as const, reason: 'Customer orders' },
          { day: i % 5, qty: -12, type: 'OUT' as const, reason: 'Retail fulfilment' },
        ];
        for (let j = 0; j < history.length; j++) {
          const h = history[j];
          if (j > 0) balance += h.qty;
          await tx.insert(movements).values({
            productId: p.id,
            locationId: loc,
            type: h.type,
            quantity: h.qty,
            balance,
            reason: h.reason,
            reference: `DEMO-${i + 1}-${loc}-${j + 1}`,
            createdAt: date(h.day, loc),
          });
        }
        await tx.insert(inventory).values({ productId: p.id, locationId: loc, quantity: balance });
      }
    }
    const states = [
      'PARTIALLY_RECEIVED',
      'ORDERED',
      'DRAFT',
      'RECEIVED',
      'ORDERED',
      'CANCELLED',
    ] as const;
    const pids = [
      [7, 8],
      [13, 14],
      [18, 19],
      [23, 24],
      [27, 28],
      [31, 32],
    ];
    for (let i = 0; i < 6; i++) {
      const [order] = await tx
        .insert(orders)
        .values({
          number: `PO-${String(i + 1).padStart(5, '0')}`,
          supplierId: i + 1,
          locationId: 2,
          status: states[i],
          notes: [
            'Please deliver between 9am and 4pm. Ring the warehouse bell.',
            'Seasonal replenishment — standard packaging preferred.',
          ][i % 2],
          createdAt: date(10 - i),
        })
        .returning();
      for (const pid of pids[i]) {
        const qty = 40 + (pid % 3) * 10,
          received = states[i] === 'RECEIVED' ? qty : states[i] === 'PARTIALLY_RECEIVED' ? 15 : 0;
        await tx.insert(orderItems).values({
          orderId: order.id,
          productId: pid,
          quantity: qty,
          received,
          unitCost: new Decimal(catalog[pid - 1][2]).toFixed(2),
        });
        if (received) {
          const result = await tx.execute(
            sql`UPDATE inventory_levels SET quantity=quantity+${received} WHERE product_id=${pid} AND location_id=2 RETURNING quantity`,
          );
          await tx.insert(movements).values({
            productId: pid,
            locationId: 2,
            type: 'IN',
            quantity: received,
            balance: Number(result.rows[0].quantity),
            reason: 'Purchase order received',
            reference: order.number,
            createdAt: new Date(),
          });
        }
      }
    }
  });
  console.log(
    'Seeded Atlas & Oak: 34 products, 3 locations, 6 suppliers, 6 orders and 514 movements.',
  );
}
if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  try {
    await seed();
  } catch {
    console.error(
      'Demo seeding refused or failed. Only explicit local development seeding is allowed.',
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
