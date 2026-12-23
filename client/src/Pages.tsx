import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Plus,
  MapPin,
  User,
  Mail,
  Phone,
  Clock,
  Download,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Building2,
  Check,
  Save,
  Leaf,
  ClipboardList,
} from 'lucide-react';
import { useApp } from './context';
import { api } from './api';
import { Badge, Empty, SearchBox, Field, ProductIcon } from './ui';
import type { Movement } from './types';
export function Locations() {
  const { data, open, money } = useApp();
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">HERE, THERE, EVERYWHERE</div>
          <h1>
            Room to grow<span className="serif-dot">.</span>
          </h1>
          <p>One clear picture of every place you keep your stock.</p>
        </div>
        <div className="button-group">
          <button className="button" onClick={() => open({ type: 'transfer' })}>
            <ArrowLeftRight size={16} />
            New transfer
          </button>
          <button className="button primary" onClick={() => open({ type: 'location' })}>
            <Plus size={17} />
            Add location
          </button>
        </div>
      </div>
      {!data.locations.length && (
        <div className="panel">
          <Empty title="No locations yet">
            Add your first store, warehouse, or studio to start tracking stock by location.
          </Empty>
        </div>
      )}
      <div className="location-grid">
        {data.locations.map((l, i) => (
          <article className="panel location-card" key={l.id}>
            <div className={`location-art art-${i % 3}`}>
              <span className="location-type">{l.type}</span>
              <Building2 size={100} strokeWidth={0.6} />
              <span className="location-art-label">
                {data.settings.business_name}
                <br />
                {l.type}
              </span>
            </div>
            <div className="location-content">
              <h2>{l.name}</h2>
              <p>
                <MapPin size={15} />
                {l.address || 'Address not set'}
              </p>
              <p>
                <User size={15} />
                {l.manager || 'Manager not assigned'}
              </p>
              <div className="location-metrics">
                <span>
                  <small>Inventory value</small>
                  <strong>{money(l.value)}</strong>
                </span>
                <span>
                  <small>Products / units</small>
                  <strong>
                    {l.item_count} <small>/ {l.units}</small>
                  </strong>
                </span>
              </div>
              <footer>
                <button
                  className="button"
                  onClick={() => open({ type: 'locationDetail', id: l.id })}
                >
                  View inventory
                </button>
                <button
                  className="text-button"
                  onClick={() => open({ type: 'location', id: l.id })}
                >
                  Edit location
                </button>
              </footer>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
export function Suppliers() {
  const { data, open } = useApp();
  const [search, setSearch] = useState('');
  const items = data.suppliers.filter((s) =>
    (s.name + ' ' + s.contact).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">GOOD PEOPLE. GREAT PRODUCTS.</div>
          <h1>
            Your supply circle<span className="serif-dot">.</span>
          </h1>
          <p>The makers and partners who keep your shelves inspired.</p>
        </div>
        <button className="button primary" onClick={() => open({ type: 'supplier' })}>
          <Plus size={17} />
          Add supplier
        </button>
      </div>
      <div className="directory-tools">
        <SearchBox value={search} onChange={setSearch} placeholder="Find a supplier or contact…" />
        <span>{items.length} suppliers</span>
      </div>
      <div className="supplier-grid">
        {items.map((s) => (
          <article className="panel supplier-card" key={s.id}>
            <header>
              <span className={`supplier-avatar category-${(s.id % 6) + 1}`}>
                {s.name
                  .split(' ')
                  .filter((w) => w !== '&')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')}
              </span>
              <button className="text-button" onClick={() => open({ type: 'supplier', id: s.id })}>
                Edit
              </button>
            </header>
            <h2>{s.name}</h2>
            <p className="contact-name">{s.contact || 'No contact assigned'}</p>
            <div className="contact-details">
              <a href={`mailto:${s.email}`}>
                <Mail size={15} />
                {s.email || 'No email'}
              </a>
              <a href={`tel:${s.phone}`}>
                <Phone size={15} />
                {s.phone || 'No phone'}
              </a>
              <span>
                <Clock size={15} />
                {s.lead_time}-day lead time
              </span>
            </div>
            <footer>
              <span>
                <strong>{s.product_count}</strong> products
              </span>
              <span>
                <strong>{s.open_orders}</strong> open orders
              </span>
              <button
                className="icon-button"
                aria-label={`Create order for ${s.name}`}
                onClick={() => open({ type: 'order', id: s.id })}
              >
                <Plus size={17} />
              </button>
            </footer>
          </article>
        ))}
      </div>
      {!items.length && (
        <Empty title={data.suppliers.length ? 'No suppliers found' : 'No suppliers yet'}>
          {data.suppliers.length
            ? 'Try another search.'
            : 'Add your first supplier to create products and purchase orders.'}
        </Empty>
      )}
    </>
  );
}
export function Movements() {
  const { data, date, open } = useApp();
  const [search, setSearch] = useState(''),
    [type, setType] = useState(''),
    [product, setProduct] = useState(''),
    [location, setLocation] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (search) params.set('search', search);
  if (type) params.set('type', type);
  if (product) params.set('productId', product);
  if (location) params.set('locationId', location);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const query = useQuery({
    queryKey: ['movements', params.toString()],
    queryFn: () => api<{ items: Movement[]; total: number }>('/movements?' + params),
  });
  const filter = (fn: (s: string) => void) => (s: string) => {
    fn(s);
    setPage(1);
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">EVERY CHANGE, ACCOUNTED FOR</div>
          <h1>
            A moving story<span className="serif-dot">.</span>
          </h1>
          <p>The permanent record of what came in, went out, and moved around.</p>
        </div>
        <a className="button" href={'/api/export/movements?' + params}>
          <Download size={16} />
          Export CSV
        </a>
      </div>
      <div className="panel">
        <div className="inventory-toolbar">
          <SearchBox
            value={search}
            onChange={filter(setSearch)}
            placeholder="Search products, reasons, references…"
          />
          <button className="button primary" onClick={() => open({ type: 'stock' })}>
            <Plus size={16} />
            Record movement
          </button>
        </div>
        <div className="filter-row wrap">
          <select
            aria-label="Movement type"
            value={type}
            onChange={(e) => filter(setType)(e.target.value)}
          >
            <option value="">All movement types</option>
            {['IN', 'OUT', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Movement product"
            value={product}
            onChange={(e) => filter(setProduct)(e.target.value)}
          >
            <option value="">All products</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Movement location"
            value={location}
            onChange={(e) => filter(setLocation)(e.target.value)}
          >
            <option value="">All locations</option>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <label className="date-filter">
            From
            <input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => filter(setFrom)(e.target.value)}
            />
          </label>
          <label className="date-filter">
            To
            <input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => filter(setTo)(e.target.value)}
            />
          </label>
        </div>
        {query.isPending ? (
          <div className="loading-inline">Loading movements…</div>
        ) : query.isError ? (
          <Empty title="Could not load movements">{query.error.message}</Empty>
        ) : (
          <>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Stock movement ledger"
            >
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Location</th>
                    <th>Change</th>
                    <th>Balance</th>
                    <th>Reason / Reference</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <button
                          className="text-button"
                          onClick={() => open({ type: 'productDetail', id: m.product_id })}
                        >
                          {m.product}
                        </button>
                        <small>{m.sku}</small>
                      </td>
                      <td>
                        <Badge>{m.type}</Badge>
                      </td>
                      <td>{m.location}</td>
                      <td className={m.quantity > 0 ? 'positive' : 'danger-text'}>
                        <strong>
                          {m.quantity > 0 ? '+' : ''}
                          {m.quantity}
                        </strong>
                      </td>
                      <td>{m.balance}</td>
                      <td>
                        {m.reason}
                        <small>{m.reference || '—'}</small>
                      </td>
                      <td>{date(m.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!query.data.items.length && <Empty title="No movements match these filters" />}
            <div className="pagination">
              <span>{query.data.total} movements · append-only ledger</span>
              <div>
                <button
                  className="icon-button"
                  aria-label="Previous movements"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {page} / {Math.max(1, Math.ceil(query.data.total / 20))}
                </span>
                <button
                  className="icon-button"
                  aria-label="Next movements"
                  disabled={page * 20 >= query.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
export function Orders() {
  const { data, open, money, date } = useApp();
  const [status, setStatus] = useState(''),
    [search, setSearch] = useState('');
  const orders = data.orders.filter(
    (o) =>
      (!status || o.status === status) &&
      (o.number + ' ' + o.supplier).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">THE NEXT GOOD THING</div>
          <h1>
            On the way<span className="serif-dot">.</span>
          </h1>
          <p>From first order to the last box on the shelf.</p>
        </div>
        <button className="button primary" onClick={() => open({ type: 'order' })}>
          <Plus size={17} />
          New purchase order
        </button>
      </div>
      <div className="order-summary">
        {[
          {
            label: 'Open orders',
            value: data.orders.filter((o) => ['ORDERED', 'PARTIALLY_RECEIVED'].includes(o.status))
              .length,
          },
          {
            label: 'Awaiting delivery',
            value:
              data.orders.reduce(
                (sum, o) =>
                  ['ORDERED', 'PARTIALLY_RECEIVED'].includes(o.status)
                    ? sum + o.units - o.received
                    : sum,
                0,
              ) + ' units',
          },
          {
            label: 'Received orders',
            value: data.orders.filter((o) => o.status === 'RECEIVED').length,
          },
        ].map((s) => (
          <div className="panel" key={s.label}>
            <ClipboardList size={21} />
            <span>
              {s.label}
              <strong>{s.value}</strong>
            </span>
          </div>
        ))}
      </div>
      <div className="panel">
        <div className="inventory-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search order number or supplier…"
          />
          <select
            aria-label="Order status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>
                {s.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Purchase orders">
          <table>
            <thead>
              <tr>
                <th>Purchase order</th>
                <th>Supplier</th>
                <th>Destination</th>
                <th>Status</th>
                <th>Received</th>
                <th>Total</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <button
                      className="text-button order-number"
                      onClick={() => open({ type: 'orderDetail', id: o.id })}
                    >
                      {o.number}
                    </button>
                    <small>{o.items.length} line items</small>
                  </td>
                  <td>{o.supplier}</td>
                  <td>{o.location}</td>
                  <td>
                    <Badge>{o.status}</Badge>
                  </td>
                  <td>
                    <div className="progress">
                      <i style={{ width: `${o.units ? (o.received / o.units) * 100 : 0}%` }} />
                    </div>
                    <small>
                      {o.received} / {o.units} units
                    </small>
                  </td>
                  <td>{money(o.total)}</td>
                  <td>{date(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!orders.length && (
          <Empty title={data.orders.length ? 'No purchase orders found' : 'No purchase orders yet'}>
            Create an order after adding a supplier, a location, and products.
          </Empty>
        )}
      </div>
    </>
  );
}
export function Reports() {
  const { data, money, open } = useApp();
  const [days, setDays] = useState(30);
  const summary = useQuery({
    queryKey: ['summary', days],
    queryFn: () =>
      api<{ type: string; entries: number; quantity: number }[]>('/analytics/summary?days=' + days),
  });
  const low = data.products.filter((p) => !p.archived && p.quantity <= p.reorder_point);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CLARITY YOU CAN ACT ON</div>
          <h1>
            Know your numbers<span className="serif-dot">.</span>
          </h1>
          <p>A closer look at the value, balance, and rhythm of your business.</p>
        </div>
        <a href="/api/export/inventory" className="button">
          <Download size={16} />
          Inventory CSV
        </a>
      </div>
      <div className="report-grid">
        {[
          { title: 'Value by category', items: data.categories },
          { title: 'Value by location', items: data.locations },
        ].map((group) => (
          <article className="panel" key={group.title}>
            <div className="panel-heading">
              <h2>{group.title}</h2>
              <span className="eyebrow">COST BASIS</span>
            </div>
            {!group.items.length && (
              <Empty title="No valuation data yet">
                Add your categories and locations, then receive stock to see its value here.
              </Empty>
            )}
            {group.items.map((c) => (
              <div className="report-bar" key={c.id}>
                <span>
                  {c.name}
                  <strong>{money(c.value)}</strong>
                </span>
                <div>
                  <i
                    style={{
                      width: `${Number(data.kpis.cost_value) ? (Number(c.value) / Number(data.kpis.cost_value)) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
            <div className="report-total">
              Total inventory value<strong>{money(data.kpis.cost_value)}</strong>
            </div>
          </article>
        ))}
      </div>
      <article className="panel">
        <div className="panel-heading">
          <div>
            <h2>The replenishment list</h2>
            <p>Suggested quantities bring stock to twice the reorder point.</p>
          </div>
          <span className="count-bubble">{low.length}</span>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Replenishment report">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Supplier</th>
                <th>On hand</th>
                <th>Reorder point</th>
                <th>Suggested order</th>
                <th>Estimated cost</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {low.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button
                      className="product-cell"
                      onClick={() => open({ type: 'productDetail', id: p.id })}
                    >
                      <ProductIcon category={p.category_id} />
                      <strong>{p.name}</strong>
                    </button>
                  </td>
                  <td>{p.supplier}</td>
                  <td>{p.quantity}</td>
                  <td>{p.reorder_point}</td>
                  <td>
                    {Math.max(1, p.reorder_point * 2 - p.quantity)} {p.unit}
                  </td>
                  <td>{money(Math.max(1, p.reorder_point * 2 - p.quantity) * Number(p.cost))}</td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => open({ type: 'order', id: p.supplier_id })}
                    >
                      Order stock
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!low.length && <Empty title="No replenishment needed" />}
      </article>
      <article className="panel movement-summary">
        <div className="panel-heading">
          <div>
            <h2>Movement summary</h2>
            <p>Net unit changes, including internal transfers.</p>
          </div>
          <select
            aria-label="Summary period"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[14, 30, 90].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </div>
        <div className="movement-summary-grid">
          {summary.data?.map((s) => (
            <div key={s.type}>
              <Badge>{s.type}</Badge>
              <strong>
                {s.quantity > 0 ? '+' : ''}
                {s.quantity.toLocaleString()}
              </strong>
              <small>{s.entries} ledger entries</small>
            </div>
          ))}
        </div>
        {summary.isPending && <p className="loading-inline">Loading movement summary…</p>}
        {summary.data?.length === 0 && (
          <Empty title="No movements in this period">
            Receipts, withdrawals, counts, and transfers will appear here.
          </Empty>
        )}
        {summary.isError && <Empty title="Summary unavailable" />}
        <a
          className="text-button report-download"
          href={`/api/export/movements?from=${new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10)}`}
        >
          <Download size={15} />
          Download movements for this period
        </a>
      </article>
    </>
  );
}
export function SettingsPage() {
  const { data, refresh, notify, open } = useApp();
  const [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setSaving(true);
    setError('');
    try {
      await api('/settings', 'PUT', f);
      await refresh();
      notify('Workspace settings saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE YOURSELF AT HOME</div>
          <h1>
            Your workspace<span className="serif-dot">.</span>
          </h1>
          <p>The details that make Stockly yours.</p>
        </div>
      </div>
      <div className="settings-layout">
        <form className="panel settings-form" onSubmit={submit}>
          <div className="panel-heading">
            <div>
              <h2>Business profile</h2>
              <p>Used throughout your workspace and reports.</p>
            </div>
            <Building2 size={22} />
          </div>
          <div className="form-grid">
            <Field label="Business name" full>
              <input
                name="businessName"
                required
                maxLength={120}
                defaultValue={data.settings.business_name}
              />
            </Field>
            <Field label="Currency code">
              <select name="currencyCode" defaultValue={data.settings.currency_code}>
                {Intl.supportedValuesOf('currency').map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Currency symbol">
              <input
                name="currencySymbol"
                required
                maxLength={8}
                defaultValue={data.settings.currency_symbol}
              />
            </Field>
            <Field label="Default reorder point">
              <input
                name="lowStockThreshold"
                type="number"
                min="0"
                max="1000000"
                required
                defaultValue={data.settings.low_stock_threshold}
              />
            </Field>
            <Field label="Date format">
              <select name="dateFormat" defaultValue={data.settings.date_format}>
                <option>DD/MM/YYYY</option>
                <option>MM/DD/YYYY</option>
                <option>YYYY-MM-DD</option>
              </select>
            </Field>
          </div>
          <p className="form-hint">
            Currency changes how amounts are displayed; it does not convert existing prices. The
            reorder default applies to new products.
          </p>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <div className="form-footer">
            <button className="button primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
        <aside className="settings-aside">
          <Leaf size={32} />
          <h2>
            A workspace,
            <br />
            without the busywork.
          </h2>
          <p>Your business profile and inventory are saved in your connected database.</p>
          <div>
            <Check size={16} /> One shared business workspace
          </div>
          <div>
            <Check size={16} /> Settings saved across sessions
          </div>
          <div>
            <Check size={16} /> Every movement recorded
          </div>
          <hr />
          <h3>Your categories</h3>
          <p>Organise products with categories you create for your business.</p>
          {data.categories.length ? (
            <ul className="settings-categories">
              {data.categories.map((c) => (
                <li key={c.id}>
                  <i style={{ background: c.color }} />
                  {c.name}
                </li>
              ))}
            </ul>
          ) : (
            <p>No categories yet.</p>
          )}
          <button
            type="button"
            className="button primary"
            onClick={() => open({ type: 'category' })}
          >
            <Plus size={16} />
            Add category
          </button>
        </aside>
      </div>
    </>
  );
}
