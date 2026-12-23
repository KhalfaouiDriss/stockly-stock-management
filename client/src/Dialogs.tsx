import { useState, useRef, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  ArrowLeftRight,
  Package,
  MapPin,
  ClipboardList,
  Printer,
  Archive,
  RotateCcw,
  Search,
  Check,
  Truck,
} from 'lucide-react';
import { useApp } from './context';
import { api } from './api';
import { Modal, Field, Badge, ProductIcon, Empty } from './ui';
import type { ModalState, Product, Movement, Workspace } from './types';
export function Dialogs({ modal, close }: { modal: NonNullable<ModalState>; close: () => void }) {
  const { data, open } = useApp();
  const missing = prerequisites(data, modal);
  const titles = {
    category: 'Create a category',
    product: modal.id ? 'Edit product' : 'A new addition',
    productDetail: 'Product details',
    stock: 'Make a stock adjustment',
    transfer: 'Give your stock a new home',
    supplier: modal.id ? 'Edit supplier' : 'Meet your next partner',
    location: modal.id ? 'Edit location' : 'A new place for good things',
    locationDetail: 'Inside this location',
    order: 'Something good is on the way',
    orderDetail: 'Purchase order',
    command: 'Where would you like to go?',
  };
  return (
    <Modal
      title={titles[modal.type]}
      onClose={close}
      wide={['order', 'orderDetail', 'productDetail', 'locationDetail'].includes(modal.type)}
    >
      {missing.length ? (
        <div className="prerequisite">
          <Empty title="A few essentials first">{missing.map((m) => m.message).join(' ')}</Empty>
          <div className="button-group">
            {missing.map((m) => (
              <button
                key={m.type}
                className="button primary"
                onClick={() => open({ type: m.type })}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      ) : modal.type === 'category' ? (
        <CategoryForm close={close} />
      ) : modal.type === 'product' ? (
        <ProductForm id={modal.id} close={close} />
      ) : modal.type === 'productDetail' ? (
        <ProductDetail id={modal.id!} />
      ) : modal.type === 'stock' ? (
        <StockForm id={modal.id} close={close} />
      ) : modal.type === 'transfer' ? (
        <TransferForm close={close} />
      ) : modal.type === 'supplier' ? (
        <SupplierForm id={modal.id} close={close} />
      ) : modal.type === 'location' ? (
        <LocationForm id={modal.id} close={close} />
      ) : modal.type === 'locationDetail' ? (
        <LocationDetail id={modal.id!} />
      ) : modal.type === 'order' ? (
        <OrderForm supplierId={modal.id} close={close} />
      ) : modal.type === 'orderDetail' ? (
        <OrderDetail id={modal.id!} />
      ) : (
        <CommandPalette close={close} />
      )}
    </Modal>
  );
}
function prerequisites(data: Workspace, modal: NonNullable<ModalState>) {
  const missing: {
    type: 'category' | 'supplier' | 'location' | 'product';
    label: string;
    message: string;
  }[] = [];
  const active = data.products.some((p) => !p.archived);
  if (modal.type === 'product') {
    if (!data.categories.length)
      missing.push({
        type: 'category',
        label: 'Add category',
        message: 'Create a category to organise your products.',
      });
    if (!data.suppliers.length)
      missing.push({
        type: 'supplier',
        label: 'Add supplier',
        message: 'Add a supplier for your products.',
      });
  }
  if (['stock', 'transfer', 'order'].includes(modal.type)) {
    if (!active)
      missing.push({
        type: 'product',
        label: 'Add product',
        message: 'Add an active product before recording stock or purchases.',
      });
    const required = modal.type === 'transfer' ? 2 : 1;
    if (data.locations.length < required)
      missing.push({
        type: 'location',
        label: 'Add location',
        message:
          required === 2
            ? 'Transfers need two locations.'
            : 'Create a location to hold your stock.',
      });
    if (modal.type === 'order' && !data.suppliers.length)
      missing.push({
        type: 'supplier',
        label: 'Add supplier',
        message: 'Add a supplier before creating an order.',
      });
  }
  return missing;
}
function CategoryForm({ close }: { close: () => void }) {
  const s = useSave(close);
  return (
    <Form onSubmit={(f) => s.save('/categories', 'POST', f, 'Category created')}>
      <div className="form-grid">
        <Field label="Category name" full>
          <input name="name" required maxLength={80} autoFocus placeholder="Enter category name" />
        </Field>
        <Field label="Category colour">
          <input name="color" type="color" defaultValue="#52725e" />
        </Field>
      </div>
      <FormEnd {...s} close={close} label="Create category" />
    </Form>
  );
}
function useSave(close?: () => void) {
  const { refresh, notify } = useApp();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function save(path: string, method: string, body: unknown, message: string) {
    setBusy(true);
    setError('');
    try {
      await api(path, method, body);
      await refresh();
      notify(message);
      close?.();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, save };
}
function FormEnd({
  busy,
  error,
  close,
  label = 'Save changes',
  disabled = false,
}: {
  busy: boolean;
  error: string;
  close: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="form-footer">
        <button type="button" className="button" onClick={close}>
          Cancel
        </button>
        <button className="button primary" disabled={busy || disabled}>
          {busy ? 'Saving…' : label}
        </button>
      </div>
    </>
  );
}
function Form({
  children,
  onSubmit,
}: {
  children: ReactNode;
  onSubmit: (f: Record<string, FormDataEntryValue>) => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      {children}
    </form>
  );
}
function ProductForm({ id, close }: { id?: number; close: () => void }) {
  const { data } = useApp();
  const p = data.products.find((p) => p.id === id);
  const s = useSave(close);
  return (
    <Form
      onSubmit={(f) =>
        s.save(
          id ? `/products/${id}` : '/products',
          id ? 'PUT' : 'POST',
          { ...f, archived: p?.archived || false },
          id ? 'Product updated' : 'Product added to your inventory',
        )
      }
    >
      <div className="form-grid">
        <Field label="Product name" full>
          <input
            autoFocus
            name="name"
            required
            maxLength={160}
            defaultValue={p?.name}
            placeholder="Enter product name"
          />
        </Field>
        <Field label="SKU">
          <input
            name="sku"
            required
            maxLength={50}
            defaultValue={p?.sku}
            placeholder="Your unique product code"
          />
        </Field>
        <Field label="Barcode">
          <input name="barcode" maxLength={60} defaultValue={p?.barcode} placeholder="Optional" />
        </Field>
        <Field label="Category">
          <select name="categoryId" required defaultValue={p?.category_id || ''}>
            <option value="" disabled>
              Select category
            </option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Supplier">
          <select name="supplierId" required defaultValue={p?.supplier_id || ''}>
            <option value="" disabled>
              Select supplier
            </option>
            {data.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Cost price (${data.settings.currency_symbol})`}>
          <input
            name="cost"
            type="number"
            min="0"
            step="0.01"
            max="9999999999.99"
            required
            defaultValue={p?.cost}
            placeholder="0.00"
          />
        </Field>
        <Field label={`Selling price (${data.settings.currency_symbol})`}>
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            max="9999999999.99"
            required
            defaultValue={p?.price}
            placeholder="0.00"
          />
        </Field>
        <Field label="Unit">
          <select name="unit" defaultValue={p?.unit || 'pcs'}>
            {['pcs', 'kg', 'box', 'pack', 'litre', 'metre'].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="Reorder point">
          <input
            name="reorderPoint"
            type="number"
            min="0"
            max="1000000"
            required
            defaultValue={p?.reorder_point ?? data.settings.low_stock_threshold}
          />
        </Field>
        <Field label="Description" full>
          <textarea
            name="description"
            maxLength={2000}
            rows={3}
            defaultValue={p?.description}
            placeholder="A little more about this product…"
          />
        </Field>
      </div>
      <p className="form-hint">
        New products start with zero stock. Record a stock receipt after saving to set your opening
        balance.
      </p>
      <FormEnd {...s} close={close} label={id ? 'Save product' : 'Create product'} />
    </Form>
  );
}
function ProductDetail({ id }: { id: number }) {
  const { data, money, date, open } = useApp();
  const [confirm, setConfirm] = useState(false);
  const s = useSave();
  const p = data.products.find((p) => p.id === id)!;
  const detail = useQuery({
    queryKey: ['product', id],
    queryFn: () => api<Product & { movements: Movement[] }>(`/products/${id}`),
  });
  if (!p) return <Empty title="Product not found" />;
  return (
    <>
      <div className="detail-hero">
        <ProductIcon large category={p.category_id} />
        <div>
          <Badge>{p.status}</Badge>
          <h2>{p.name}</h2>
          <p>
            {p.sku} · {p.category}
          </p>
        </div>
        <button className="button" onClick={() => open({ type: 'product', id })}>
          Edit product
        </button>
      </div>
      <p className="detail-description">{p.description}</p>
      <div className="detail-stats">
        <div>
          <small>On hand</small>
          <strong>
            {p.quantity} <small>{p.unit}</small>
          </strong>
        </div>
        <div>
          <small>Cost price</small>
          <strong>{money(p.cost)}</strong>
        </div>
        <div>
          <small>Retail price</small>
          <strong>{money(p.price)}</strong>
        </div>
        <div>
          <small>Gross margin</small>
          <strong>
            {Number(p.price) ? ((1 - Number(p.cost) / Number(p.price)) * 100).toFixed(1) : '0'}%
          </strong>
        </div>
      </div>
      <div className="detail-meta">
        <span>
          Supplier<strong>{p.supplier}</strong>
        </span>
        <span>
          Reorder point
          <strong>
            {p.reorder_point} {p.unit}
          </strong>
        </span>
        <span>
          Barcode<strong>{p.barcode || 'Not assigned'}</strong>
        </span>
      </div>
      <div className="section-title">
        <h3>Stock by location</h3>
        <button
          className="button small"
          disabled={p.archived}
          onClick={() => open({ type: 'stock', id })}
        >
          <Plus size={15} />
          Adjust stock
        </button>
      </div>
      <div className="location-levels">
        {data.locations.map((l) => (
          <div key={l.id}>
            <span>
              <MapPin size={16} />
              {l.name}
            </span>
            <strong>
              {p.levels.find((level) => level.locationId === l.id)?.quantity || 0}{' '}
              <small>{p.unit}</small>
            </strong>
          </div>
        ))}
      </div>
      <div className="section-title">
        <h3>Movement history</h3>
        <span className="muted">Most recent 100 entries</span>
      </div>
      {detail.isPending ? (
        <p>Loading history…</p>
      ) : detail.isError ? (
        <p role="alert">Unable to load movement history.</p>
      ) : !detail.data.movements.length ? (
        <Empty title="A fresh start">Record a receipt to begin this product’s story.</Empty>
      ) : (
        <div
          className="table-scroll detail-history"
          tabIndex={0}
          role="region"
          aria-label="Product movement history"
        >
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Location</th>
                <th>Change</th>
                <th>Balance</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {detail.data.movements.map((m) => (
                <tr key={m.id}>
                  <td>{date(m.created_at)}</td>
                  <td>
                    <Badge>{m.type}</Badge>
                  </td>
                  <td>{m.location}</td>
                  <td className={m.quantity > 0 ? 'positive' : ''}>
                    {m.quantity > 0 ? '+' : ''}
                    {m.quantity}
                  </td>
                  <td>{m.balance}</td>
                  <td>{m.reference || m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.error && <div className="form-error">{s.error}</div>}
      <div className="archive-area">
        {confirm ? (
          <div className="confirmation" role="alert">
            <p>
              Archive <strong>{p.name}</strong>? Its stock and history will be preserved. Stock
              changes will be disabled until you restore it.
            </p>
            <div className="button-group">
              <button className="button" onClick={() => setConfirm(false)}>
                Keep product
              </button>
              <button
                className="button danger"
                disabled={s.busy}
                onClick={async () => {
                  if (
                    await s.save(
                      `/products/${id}/archive`,
                      'POST',
                      { archived: true },
                      'Product archived',
                    )
                  )
                    setConfirm(false);
                }}
              >
                Confirm archive
              </button>
            </div>
          </div>
        ) : (
          <button
            className="text-button"
            disabled={s.busy}
            onClick={() =>
              p.archived
                ? s.save(`/products/${id}/archive`, 'POST', { archived: false }, 'Product restored')
                : setConfirm(true)
            }
          >
            {p.archived ? <RotateCcw size={15} /> : <Archive size={15} />}{' '}
            {p.archived ? 'Restore product' : 'Archive product'}
          </button>
        )}
      </div>
    </>
  );
}
function StockForm({ id, close }: { id?: number; close: () => void }) {
  const { data } = useApp();
  const [productId, setProductId] = useState(id || data.products.find((p) => !p.archived)?.id || 0),
    [locationId, setLocationId] = useState(data.locations[0]?.id || 0),
    [type, setType] = useState('IN');
  const s = useSave(close);
  const product = data.products.find((p) => p.id === productId);
  const balance = product?.levels.find((l) => l.locationId === locationId)?.quantity || 0;
  return (
    <Form
      onSubmit={(f) =>
        s.save(
          '/stock/adjust',
          'POST',
          { ...f, productId, locationId, type },
          'Stock updated and movement recorded',
        )
      }
    >
      <div className="form-grid">
        <Field label="Product" full>
          <select value={productId} onChange={(e) => setProductId(Number(e.target.value))}>
            {data.products
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.sku}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Location" full>
          <select value={locationId} onChange={(e) => setLocationId(Number(e.target.value))}>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="stock-balance">
        <Package size={22} />
        <span>
          Currently at this location
          <strong>
            {balance} {product?.unit}
          </strong>
        </span>
      </div>
      <div className="segmented">
        {[
          { value: 'IN', label: 'Stock in' },
          { value: 'OUT', label: 'Stock out' },
          { value: 'ADJUSTMENT', label: 'Set exact count' },
        ].map((t) => (
          <button
            className={type === t.value ? 'active' : ''}
            key={t.value}
            type="button"
            onClick={() => setType(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="form-grid">
        <Field label={type === 'ADJUSTMENT' ? 'New exact quantity' : 'Quantity'}>
          <input
            name="quantity"
            required
            type="number"
            min={type === 'ADJUSTMENT' ? 0 : 1}
            max="1000000"
            step="1"
            placeholder="0"
          />
        </Field>
        <Field label="Reference">
          <input name="reference" maxLength={100} placeholder="Invoice, delivery note…" />
        </Field>
        <Field label="Reason" full>
          <textarea
            name="reason"
            required
            maxLength={500}
            rows={3}
            placeholder="Why is this stock changing?"
          />
        </Field>
      </div>
      <p className="form-hint">
        {type === 'ADJUSTMENT'
          ? 'The difference between the current balance and this count is recorded as an adjustment.'
          : 'This creates a permanent entry in your movement ledger.'}
      </p>
      <FormEnd {...s} close={close} label="Confirm stock change" />
    </Form>
  );
}
function TransferForm({ close }: { close: () => void }) {
  const { data } = useApp();
  const s = useSave(close);
  const [pid, setPid] = useState(data.products.find((p) => !p.archived)?.id || 0),
    [from, setFrom] = useState(data.locations[0]?.id || 0),
    [to, setTo] = useState(data.locations[1]?.id || 0);
  const p = data.products.find((p) => p.id === pid);
  return (
    <Form
      onSubmit={(f) =>
        s.save(
          '/stock/transfer',
          'POST',
          { ...f, productId: pid, fromLocationId: from, toLocationId: to },
          'Stock transferred successfully',
        )
      }
    >
      <div className="form-grid">
        <Field label="Product" full>
          <select value={pid} onChange={(e) => setPid(Number(e.target.value))}>
            {data.products
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="From location">
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="To location">
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="stock-balance">
        <ArrowLeftRight size={22} />
        <span>
          Available to transfer
          <strong>
            {p?.levels.find((l) => l.locationId === from)?.quantity || 0} {p?.unit}
          </strong>
        </span>
      </div>
      <div className="form-grid">
        <Field label="Quantity to transfer" full>
          <input name="quantity" type="number" min="1" max="1000000" required placeholder="0" />
        </Field>
        <Field label="Transfer note" full>
          <textarea name="note" rows={3} maxLength={500} placeholder="Why is this stock moving?" />
        </Field>
      </div>
      <p className="form-hint">
        Both locations update together, with a linked entry for each side of the transfer.
      </p>
      <FormEnd {...s} close={close} label="Transfer stock" />
    </Form>
  );
}
function SupplierForm({ id, close }: { id?: number; close: () => void }) {
  const { data } = useApp();
  const p = data.suppliers.find((s) => s.id === id);
  const s = useSave(close);
  return (
    <Form
      onSubmit={(f) =>
        s.save(id ? `/suppliers/${id}` : '/suppliers', id ? 'PUT' : 'POST', f, 'Supplier saved')
      }
    >
      <div className="form-grid">
        <Field label="Supplier name" full>
          <input name="name" required maxLength={120} defaultValue={p?.name} />
        </Field>
        <Field label="Contact person" full>
          <input name="contact" maxLength={120} defaultValue={p?.contact} />
        </Field>
        <Field label="Email address">
          <input name="email" type="email" defaultValue={p?.email} />
        </Field>
        <Field label="Phone">
          <input name="phone" maxLength={50} defaultValue={p?.phone} />
        </Field>
        <Field label="Lead time (days)">
          <input
            name="leadTime"
            type="number"
            min="0"
            max="365"
            required
            defaultValue={p?.lead_time ?? 7}
          />
        </Field>
      </div>
      <FormEnd {...s} close={close} label="Save supplier" />
    </Form>
  );
}
function LocationForm({ id, close }: { id?: number; close: () => void }) {
  const { data } = useApp();
  const p = data.locations.find((l) => l.id === id);
  const s = useSave(close);
  return (
    <Form
      onSubmit={(f) =>
        s.save(id ? `/locations/${id}` : '/locations', id ? 'PUT' : 'POST', f, 'Location saved')
      }
    >
      <div className="form-grid">
        <Field label="Location name" full>
          <input name="name" required maxLength={120} defaultValue={p?.name} />
        </Field>
        <Field label="Type">
          <select name="type" defaultValue={p?.type || 'Warehouse'}>
            {['Store', 'Warehouse', 'Studio', 'Office'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Manager">
          <input name="manager" maxLength={120} defaultValue={p?.manager} />
        </Field>
        <Field label="Address" full>
          <textarea name="address" maxLength={500} defaultValue={p?.address} rows={3} />
        </Field>
      </div>
      <FormEnd {...s} close={close} label="Save location" />
    </Form>
  );
}
function LocationDetail({ id }: { id: number }) {
  const { data, money, open } = useApp();
  const l = data.locations.find((l) => l.id === id);
  if (!l) return <Empty title="Location not found" />;
  const items = data.products
    .map((p) => ({ ...p, local: p.levels.find((v) => v.locationId === id)?.quantity || 0 }))
    .filter((p) => p.local > 0);
  return (
    <>
      <div className="detail-hero">
        <span className="product-icon large">
          <MapPin size={32} />
        </span>
        <div>
          <h2>{l.name}</h2>
          <p>{l.address}</p>
        </div>
        <button className="button" onClick={() => open({ type: 'location', id })}>
          Edit location
        </button>
      </div>
      <div className="detail-stats">
        <div>
          <small>Total value</small>
          <strong>{money(l.value)}</strong>
        </div>
        <div>
          <small>Units</small>
          <strong>{l.units}</strong>
        </div>
        <div>
          <small>Manager</small>
          <strong className="small-value">{l.manager || 'Unassigned'}</strong>
        </div>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Location inventory">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Quantity</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>
                  <button
                    className="text-button"
                    onClick={() => open({ type: 'productDetail', id: p.id })}
                  >
                    {p.name}
                  </button>
                </td>
                <td>{p.sku}</td>
                <td>
                  {p.local} {p.unit}
                </td>
                <td>{money(p.local * Number(p.cost))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!items.length && (
        <Empty title="Ready for its first delivery">
          Receive or transfer stock into this location to get started.
        </Empty>
      )}
    </>
  );
}
function OrderForm({ supplierId, close }: { supplierId?: number; close: () => void }) {
  const { data, money } = useApp();
  const s = useSave(close);
  const [sid, setSid] = useState(
    supplierId || data.products.find((p) => !p.archived)?.supplier_id || data.suppliers[0]?.id || 0,
  );
  const [lines, setLines] = useState([{ key: 1, productId: 0, quantity: 1, unitCost: '0.00' }]);
  const available = data.products.filter((p) => !p.archived && p.supplier_id === sid);
  const key = useRef(1);
  const total = lines.reduce((n, l) => n + l.quantity * Number(l.unitCost), 0);
  function update(index: number, value: Partial<(typeof lines)[number]>) {
    setLines(lines.map((l, i) => (i === index ? { ...l, ...value } : l)));
  }
  return (
    <Form
      onSubmit={(f) =>
        s.save(
          '/orders',
          'POST',
          { ...f, supplierId: sid, items: lines.map(({ key, ...l }) => l) },
          'Purchase order created',
        )
      }
    >
      <div className="form-grid">
        <Field label="Supplier">
          <select
            value={sid}
            onChange={(e) => {
              setSid(Number(e.target.value));
              setLines([{ key: ++key.current, productId: 0, quantity: 1, unitCost: '0.00' }]);
            }}
          >
            {data.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deliver to">
          <select name="locationId" required>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="section-title">
        <h3>Order items</h3>
        <button
          type="button"
          className="text-button"
          disabled={lines.length >= available.length}
          onClick={() =>
            setLines([
              ...lines,
              { key: ++key.current, productId: 0, quantity: 1, unitCost: '0.00' },
            ])
          }
        >
          <Plus size={15} />
          Add line
        </button>
      </div>
      {!available.length && (
        <p className="form-error">
          This supplier has no active products. Add a product assigned to this supplier first.
        </p>
      )}
      <div className="order-lines">
        {lines.map((l, i) => (
          <div className="order-line" key={l.key}>
            <Field label="Product">
              <select
                required
                value={l.productId || ''}
                onChange={(e) => {
                  const p = data.products.find((p) => p.id === Number(e.target.value))!;
                  update(i, { productId: p.id, unitCost: p.cost });
                }}
              >
                <option value="" disabled>
                  Select product
                </option>
                {available
                  .filter(
                    (p) => p.id === l.productId || !lines.some((line) => line.productId === p.id),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Quantity">
              <input
                type="number"
                min="1"
                max="1000000"
                required
                value={l.quantity}
                onChange={(e) => update(i, { quantity: Number(e.target.value) })}
              />
            </Field>
            <Field label="Unit cost">
              <input
                type="number"
                min="0"
                max="9999999999.99"
                step="0.01"
                required
                value={l.unitCost}
                onChange={(e) => update(i, { unitCost: e.target.value })}
              />
            </Field>
            <button
              type="button"
              className="icon-button"
              disabled={lines.length === 1}
              aria-label={`Remove line ${i + 1}`}
              onClick={() => setLines(lines.filter((_, index) => i !== index))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="order-total">
        Order total<strong>{money(total)}</strong>
      </div>
      <div className="form-grid">
        <Field label="Initial status" full>
          <select name="status">
            <option value="DRAFT">Draft — review before ordering</option>
            <option value="ORDERED">Ordered — ready to receive</option>
          </select>
        </Field>
        <Field label="Notes" full>
          <textarea
            name="notes"
            rows={3}
            maxLength={2000}
            placeholder="Delivery instructions, references…"
          />
        </Field>
      </div>
      <FormEnd {...s} close={close} disabled={!available.length} label="Create purchase order" />
    </Form>
  );
}
function OrderDetail({ id }: { id: number }) {
  const { data, money, date } = useApp();
  const o = data.orders.find((o) => o.id === id)!;
  const s = useSave();
  const [quantities, setQuantities] = useState<Record<number, string>>({}),
    [confirm, setConfirm] = useState(false);
  if (!o) return <Empty title="Order not found" />;
  const canReceive = ['ORDERED', 'PARTIALLY_RECEIVED'].includes(o.status);
  async function receive(e: FormEvent) {
    e.preventDefault();
    const items = o.items
      .map((i) => ({ itemId: i.id, quantity: Number(quantities[i.id] || 0) }))
      .filter((i) => i.quantity > 0);
    if (
      await s.save(
        `/orders/${id}/receive`,
        'POST',
        { items },
        'Delivery received. Inventory is up to date.',
      )
    )
      setQuantities({});
  }
  return (
    <>
      <div className="po-print-brand">{data.settings.business_name}</div>
      <div className="detail-hero">
        <span className="product-icon large">
          <ClipboardList size={32} />
        </span>
        <div>
          <Badge>{o.status}</Badge>
          <h2>{o.number}</h2>
          <p>Created {date(o.created_at)}</p>
        </div>
        <button className="button no-print" onClick={() => window.print()}>
          <Printer size={16} />
          Print order
        </button>
      </div>
      <div className="po-addresses">
        <div>
          <small>SUPPLIER</small>
          <strong>{o.supplier}</strong>
          <p>{data.suppliers.find((s) => s.id === o.supplier_id)?.email}</p>
        </div>
        <div>
          <small>DELIVER TO</small>
          <strong>{o.location}</strong>
          <p>{data.locations.find((l) => l.id === o.location_id)?.address}</p>
        </div>
      </div>
      <div className="receiving-progress">
        <div>
          <span>Receiving progress</span>
          <strong>
            {o.received} / {o.units} units
          </strong>
        </div>
        <div className="progress">
          <i style={{ width: `${o.units ? (o.received / o.units) * 100 : 0}%` }} />
        </div>
      </div>
      <form onSubmit={receive}>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Purchase order lines">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Unit cost</th>
                <th>Ordered</th>
                <th>Received</th>
                <th>Line total</th>
                {canReceive && <th className="no-print">Receive now</th>}
              </tr>
            </thead>
            <tbody>
              {o.items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <strong>{i.name}</strong>
                    <small>{i.sku}</small>
                  </td>
                  <td>{money(i.unit_cost)}</td>
                  <td>{i.quantity}</td>
                  <td>{i.received}</td>
                  <td>{money(i.quantity * Number(i.unit_cost))}</td>
                  {canReceive && (
                    <td className="no-print">
                      <input
                        aria-label={`Receive ${i.name}`}
                        className="receive-input"
                        type="number"
                        min="0"
                        max={i.quantity - i.received}
                        step="1"
                        disabled={i.quantity === i.received}
                        value={quantities[i.id] || ''}
                        placeholder={String(i.quantity - i.received)}
                        onChange={(e) => setQuantities({ ...quantities, [i.id]: e.target.value })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="order-total">
          Total<strong>{money(o.total)}</strong>
        </div>
        {o.notes && (
          <div className="po-notes">
            <small>NOTES</small>
            <p>{o.notes}</p>
          </div>
        )}
        {s.error && (
          <div className="form-error" role="alert">
            {s.error}
          </div>
        )}
        {canReceive && (
          <div className="form-footer no-print">
            <button
              className="button"
              type="button"
              onClick={() =>
                setQuantities(
                  Object.fromEntries(o.items.map((i) => [i.id, String(i.quantity - i.received)])),
                )
              }
            >
              Fill remaining quantities
            </button>
            <button
              className="button primary"
              disabled={s.busy || !Object.values(quantities).some((n) => Number(n) > 0)}
            >
              <Check size={16} />
              {s.busy ? 'Receiving…' : 'Receive delivery'}
            </button>
          </div>
        )}
      </form>
      {o.status === 'DRAFT' && (
        <div className="form-footer no-print">
          <button
            className="button primary"
            disabled={s.busy}
            onClick={() =>
              s.save(
                `/orders/${id}/status`,
                'PATCH',
                { status: 'ORDERED' },
                'Purchase order marked as ordered',
              )
            }
          >
            <Truck size={17} />
            Mark as ordered
          </button>
        </div>
      )}
      {['DRAFT', 'ORDERED'].includes(o.status) && (
        <div className="archive-area no-print">
          {confirm ? (
            <div className="confirmation">
              <p>
                Cancel this purchase order? It will remain in your records and cannot be received.
              </p>
              <div className="button-group">
                <button className="button" onClick={() => setConfirm(false)}>
                  Keep order
                </button>
                <button
                  className="button danger"
                  disabled={s.busy}
                  onClick={async () => {
                    if (
                      await s.save(
                        `/orders/${id}/status`,
                        'PATCH',
                        { status: 'CANCELLED' },
                        'Purchase order cancelled',
                      )
                    )
                      setConfirm(false);
                  }}
                >
                  Confirm cancellation
                </button>
              </div>
            </div>
          ) : (
            <button className="text-button" onClick={() => setConfirm(true)}>
              Cancel purchase order
            </button>
          )}
        </div>
      )}
    </>
  );
}
function CommandPalette({ close }: { close: () => void }) {
  const { data, open } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const items = [
    ...[
      'Overview',
      'Inventory',
      'Locations',
      'Movements',
      'Purchase orders',
      'Suppliers',
      'Reports & analytics',
      'Settings',
    ].map((label, i) => ({
      label,
      group: 'Navigate',
      run: () => {
        close();
        navigate(
          [
            '/',
            '/inventory',
            '/locations',
            '/movements',
            '/orders',
            '/suppliers',
            '/reports',
            '/settings',
          ][i],
        );
      },
    })),
    ...(
      [
        { label: 'Add product', type: 'product' },
        { label: 'Receive stock', type: 'stock' },
        { label: 'New transfer', type: 'transfer' },
        { label: 'New purchase order', type: 'order' },
      ] as const
    ).map((a) => ({ label: a.label, group: 'Quick action', run: () => open({ type: a.type }) })),
    ...data.products.map((p) => ({
      label: p.name,
      group: p.sku,
      run: () => open({ type: 'productDetail', id: p.id }),
    })),
  ]
    .filter((i) => (i.label + ' ' + i.group).toLowerCase().includes(search.toLowerCase()))
    .slice(0, 12);
  return (
    <div
      className="command-palette"
      onKeyDown={(e) => {
        if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault();
          const elements = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>('input,button'),
          );
          const i = elements.indexOf(document.activeElement as HTMLElement);
          elements[
            (i + (e.key === 'ArrowDown' ? 1 : -1) + elements.length) % elements.length
          ]?.focus();
        }
      }}
    >
      <label className="command-input">
        <Search size={20} />
        <input
          autoFocus
          aria-label="Search commands and products"
          placeholder="Search pages, products, or actions…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <kbd>esc</kbd>
      </label>
      <div className="command-results">
        {items.map((item, i) => (
          <button key={i} onClick={item.run}>
            <span>{item.label}</span>
            <small>{item.group}</small>
          </button>
        ))}
      </div>
      {!items.length && <Empty title="No matches found" />}
      <p className="form-hint">↑ ↓ to navigate · Enter to select · Esc to close</p>
    </div>
  );
}
