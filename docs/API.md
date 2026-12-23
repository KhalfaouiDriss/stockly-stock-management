# Stockly REST API

Base URL: `http://localhost:4000/api`. JSON requests use `Content-Type: application/json`. Local requests use loopback; on Vercel the same routes are served under the live origin. The existing shared-workspace access model is unchanged.

## Conventions

- IDs are positive integers. Money is sent as nonnegative decimal strings with at most two decimal places, such as `"12.34"`.
- Required stock quantities and order quantities are whole numbers, at most 1,000,000 per operation. Exact counts may be zero. Inventory balances cannot exceed 100,000,000 per product/location.
- Successful creation generally returns `201`; reads, edits, receipts, and status changes return `200`.
- Error responses use `{ "error": "Human-readable reason" }`: `400` for invalid input, `404` for missing records, `409` for stock/state/uniqueness conflicts, and `500` for unexpected failures. Unknown routes return JSON `404`.
- Mutations take camelCase keys. Drizzle entity responses (`POST/PUT` products, suppliers, locations; settings) use camelCase. SQL aggregate reads and stock/order transaction responses use snake_case. Inventory levels nested in a product use `{ locationId, quantity, name }`.
- Delete is intentionally unavailable: archive products, cancel eligible orders, and correct stock using new movements. Existing ledger entries cannot be modified.

## Workspace

`GET /health` checks database connectivity and returns `{ "status": "ok", "database": "connected" }`.

`GET /workspace` returns `{ products, locations, suppliers, categories, orders, settings, kpis, recent }` from one consistent PostgreSQL snapshot. KPI values include decimal strings `cost_value` and `retail_value`, plus numeric `units`. Directories include their aggregate counts and values. Recent movements are the eight latest entries.

## Products

| Method | Path                    | Result                                                                                  |
| ------ | ----------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/products`             | All products, aggregate on-hand, status, category/supplier names, per-location balances |
| GET    | `/products/:id`         | Product with its latest 100 movements                                                   |
| POST   | `/products`             | Create product at zero stock                                                            |
| PUT    | `/products/:id`         | Replace editable fields                                                                 |
| POST   | `/products/:id/archive` | Archive/restore with `{ "archived": true/false }`                                       |

Product create/update body:

```json
{
  "name": "Ceramic espresso cup",
  "sku": "AO-HOM-035",
  "barcode": "5060123456789",
  "description": "Made for the morning ritual.",
  "categoryId": 1,
  "supplierId": 1,
  "cost": "8.50",
  "price": "22.00",
  "unit": "pcs",
  "reorderPoint": 10,
  "archived": false
}
```

`name`, `sku`, `categoryId`, `supplierId`, `cost`, and `price` are required. Valid units: `pcs`, `kg`, `box`, `pack`, `litre`, `metre`. Optional fields have defaults. The UI supplies the workspace default for `reorderPoint`; API calls omitting it use 10. Status is derived, never accepted as an editable field. Archived stock remains in physical valuations but cannot be moved until restored.

## Directories

`GET/POST /categories`: create with `{ "name": "Accessories", "color": "#82995f" }`.

`GET/POST /suppliers`, `PUT /suppliers/:id`:

```json
{
  "name": "Independent Maker Co.",
  "contact": "Alex Green",
  "email": "alex@example.com",
  "phone": "+44 20 7946 0100",
  "leadTime": 7
}
```

`name` is required; lead time is 0–365 days. An empty email is allowed.

`GET/POST /locations`, `PUT /locations/:id`:

```json
{
  "name": "West End Store",
  "type": "Store",
  "address": "12 Example Street",
  "manager": "Jamie Reed"
}
```

Valid types: `Store`, `Warehouse`, `Studio`, `Office`. Only `name` is required.

## Stock

`POST /stock/adjust`:

```json
{
  "productId": 1,
  "locationId": 1,
  "type": "IN",
  "quantity": 12,
  "reason": "Opening delivery",
  "reference": "DEL-104"
}
```

`type` is `IN`, `OUT`, or `ADJUSTMENT`. Both IN/OUT accept a positive input quantity; OUT records a negative movement. ADJUSTMENT interprets quantity as the **new exact balance**, including zero. `reason` is required; `reference` defaults to empty. The returned movement contains the signed change and resulting balance.

`POST /stock/transfer`:

```json
{
  "productId": 1,
  "fromLocationId": 1,
  "toLocationId": 2,
  "quantity": 4,
  "note": "Warehouse replenishment"
}
```

The locations must differ. Returns `{ reference, movements: [outgoing, incoming] }`. Both changes commit together or neither does. Missing destination, insufficient source stock, and archived products leave no partial transfer.

## Movements

`GET /movements` returns `{ items, total, page, limit }`. Defaults: page 1, limit 25; maximum limit 10,000.

Optional query parameters:

| Parameter                 | Values                                                     |
| ------------------------- | ---------------------------------------------------------- |
| `search`                  | Product name, SKU, reason, or reference (case-insensitive) |
| `type`                    | `IN`, `OUT`, `ADJUSTMENT`, `TRANSFER_IN`, `TRANSFER_OUT`   |
| `productId`, `locationId` | Positive IDs                                               |
| `from`, `to`              | `YYYY-MM-DD`; inclusive UTC day range                      |
| `page`, `limit`           | Positive integers                                          |

Records include product/SKU, location, movement type, signed quantity, resulting balance, reason/reference, and ISO timestamp. Results sort by timestamp then ID descending.

## Purchase orders

`GET /orders`, `GET /orders/:id` include supplier/location names, decimal total, ordered/received unit totals, and line items.

`POST /orders`:

```json
{
  "supplierId": 1,
  "locationId": 2,
  "status": "ORDERED",
  "notes": "Deliver to the loading entrance.",
  "items": [{ "productId": 1, "quantity": 40, "unitCost": "8.50" }]
}
```

Status defaults to `DRAFT`. There must be 1–100 lines. Products must be active, belong to the selected supplier, and appear only once. Order numbers are generated from a PostgreSQL sequence.

`PATCH /orders/:id/status` accepts `{ "status": "ORDERED" }` for drafts, or `{ "status": "CANCELLED" }` for draft/ordered POs. Orders with received stock cannot be cancelled.

`POST /orders/:id/receive`:

```json
{
  "items": [{ "itemId": 1, "quantity": 10 }]
}
```

Use **purchase-order item IDs**, not product IDs. Omit lines with no receipt. Every submitted quantity must be positive and no greater than that line's outstanding quantity. Receiving an invalid later line rolls back earlier lines. Repeated item IDs are rejected. The response is `{ id, status }`, where status is `PARTIALLY_RECEIVED` or `RECEIVED`. The order lock prevents concurrent requests from receiving beyond the ordered total.

## Analytics and downloads

- `GET /analytics/trend?days=30`: 14, 30, or 90 daily buckets `{ day, incoming, outgoing }`, including days with zero movement. IN/OUT only; transfers and count adjustments are not counted.
- `GET /analytics/summary?days=30`: 1–365 days; `{ type, entries, quantity }` totals by movement type, including transfers and adjustments.
- `GET /export/inventory`: CSV of the full inventory, including archived rows with their status.
- `GET /export/movements`: CSV of movements with the same optional filters as the ledger. Downloads use UTF-8 BOM, CRLF records, quoted cells, and spreadsheet-formula escaping.

## Settings

`GET /settings` returns the persisted camelCase settings row. `GET /workspace` includes its snake_case read model.

`PUT /settings`:

```json
{
  "businessName": "Atlas & Oak Supply Co.",
  "currencyCode": "GBP",
  "currencySymbol": "£",
  "lowStockThreshold": 10,
  "dateFormat": "DD/MM/YYYY"
}
```

All five fields are required. Currency code must be a supported three-letter currency; symbol is 1–8 characters. Date format is `DD/MM/YYYY`, `MM/DD/YYYY`, or `YYYY-MM-DD`. No price conversion or retroactive reorder-point rewrite takes place.

## Fresh installations

Run migrations before serving requests. They create only the default `business_settings` row (`My business`, GBP/£, reorder point 10, DD/MM/YYYY). All business collections, including categories, start empty. Empty collections return arrays, movement pagination returns a zero total, trend endpoints return zero-filled date buckets, and CSV exports return headers. A missing product/order returns 404; malformed IDs return 400 even when no records exist. No read endpoint silently seeds or creates records.

Create the first category, supplier, and location with their existing POST routes, then create a product and record an actual stock receipt. The UI supports this same sequence. Schema-only initialization and read-only verification commands are documented in the README.
