import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Download,
  LayoutGrid,
  List,
  SlidersHorizontal,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Package,
} from 'lucide-react';
import { useApp } from './context';
import { SearchBox, Badge, ProductIcon, Empty } from './ui';
export function Inventory() {
  const { data, open, money } = useApp();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(''),
    [category, setCategory] = useState(''),
    [location, setLocation] = useState(''),
    [status, setStatus] = useState(params.get('status') || ''),
    [sort, setSort] = useState('name'),
    [cards, setCards] = useState(false),
    [page, setPage] = useState(1);
  const filtered = data.products
    .filter(
      (p) =>
        `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(search.toLowerCase()) &&
        (!category || p.category_id === Number(category)) &&
        (!location || p.levels.some((l) => l.locationId === Number(location) && l.quantity > 0)) &&
        (!status
          ? !p.archived
          : status === 'Low'
            ? !p.archived && p.quantity <= p.reorder_point
            : p.status === status),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'quantity'
          ? a.quantity - b.quantity
          : sort === 'value'
            ? Number(b.cost) * b.quantity - Number(a.cost) * a.quantity
            : Number(b.price) - Number(a.price),
    );
  const totalPages = Math.max(1, Math.ceil(filtered.length / 12)),
    currentPage = Math.min(page, totalPages),
    items = filtered.slice((currentPage - 1) * 12, currentPage * 12);
  const change = (fn: (v: string) => void) => (value: string) => {
    fn(value);
    setPage(1);
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A PLACE FOR EVERYTHING</div>
          <h1>
            Your inventory<span className="serif-dot">.</span>
          </h1>
          <p>A thoughtfully organised home for every product.</p>
        </div>
        <div className="button-group">
          <a className="button" href="/api/export/inventory">
            <Download size={16} />
            Export CSV
          </a>
          <button className="button primary" onClick={() => open({ type: 'product' })}>
            <Plus size={17} />
            Add product
          </button>
        </div>
      </div>
      <div className="inventory-summary">
        <span>
          <Package size={18} />
          <strong>{data.products.filter((p) => !p.archived).length}</strong> active products
        </span>
        <span>
          <i className="dot green-dot" />
          {data.products.filter((p) => p.status === 'In stock').length} in stock
        </span>
        <span>
          <i className="dot amber-dot" />
          {data.products.filter((p) => p.status === 'Low stock').length} running low
        </span>
        <span>
          <i className="dot red-dot" />
          {data.products.filter((p) => p.status === 'Out of stock').length} out of stock
        </span>
      </div>
      <section className="panel inventory-panel">
        <div className="inventory-toolbar">
          <SearchBox
            value={search}
            onChange={change(setSearch)}
            placeholder="Search products, SKU or barcode…"
          />
          <div className="view-switch">
            <button
              aria-label="Table view"
              className={!cards ? 'selected' : ''}
              onClick={() => setCards(false)}
            >
              <List size={18} />
            </button>
            <button
              aria-label="Card view"
              className={cards ? 'selected' : ''}
              onClick={() => setCards(true)}
            >
              <LayoutGrid size={17} />
            </button>
          </div>
        </div>
        <div className="filter-row">
          <SlidersHorizontal size={16} />
          <select
            aria-label="Filter category"
            value={category}
            onChange={(e) => change(setCategory)(e.target.value)}
          >
            <option value="">All categories</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter location"
            value={location}
            onChange={(e) => change(setLocation)(e.target.value)}
          >
            <option value="">All locations</option>
            {data.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => change(setStatus)(e.target.value)}
          >
            <option value="">Active products</option>
            {['In stock', 'Low', 'Out of stock', 'Archived'].map((s) => (
              <option key={s} value={s}>
                {s === 'Low' ? 'Needs reorder' : s}
              </option>
            ))}
          </select>
          <div className="sort-select">
            <ArrowDownUp size={14} />
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => change(setSort)(e.target.value)}
            >
              <option value="name">Name A–Z</option>
              <option value="quantity">Lowest stock</option>
              <option value="value">Highest value</option>
              <option value="price">Highest price</option>
            </select>
          </div>
        </div>
        {!items.length ? (
          <Empty title={data.products.length ? 'No products found' : 'No products yet'}>
            Try clearing a filter, or add a product to get started.
          </Empty>
        ) : cards ? (
          <div className="product-grid">
            {items.map((p) => (
              <button
                className="product-card"
                key={p.id}
                onClick={() => open({ type: 'productDetail', id: p.id })}
              >
                <div>
                  <ProductIcon category={p.category_id} large />
                  <Badge>{p.status}</Badge>
                </div>
                <small>{p.category}</small>
                <h3>{p.name}</h3>
                <p>{p.sku}</p>
                <footer>
                  <strong>{money(p.price)}</strong>
                  <span>
                    {p.quantity} {p.unit} on hand
                  </span>
                </footer>
              </button>
            ))}
          </div>
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Inventory table">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Product / SKU</th>
                  <th>Category / Supplier</th>
                  <th>Cost / Retail</th>
                  <th>Margin</th>
                  <th>On hand</th>
                  <th>Reorder at</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button
                        className="product-cell"
                        onClick={() => open({ type: 'productDetail', id: p.id })}
                      >
                        <ProductIcon category={p.category_id} />
                        <span>
                          <strong>{p.name}</strong>
                          <small>{p.sku}</small>
                        </span>
                      </button>
                    </td>
                    <td>
                      {p.category}
                      <small>{p.supplier}</small>
                    </td>
                    <td className="numeric">
                      {money(p.cost)}
                      <small>{money(p.price)}</small>
                    </td>
                    <td>
                      {Number(p.price) > 0
                        ? Math.round((1 - Number(p.cost) / Number(p.price)) * 100)
                        : 0}
                      %
                    </td>
                    <td>
                      <strong className={p.quantity === 0 ? 'danger-text' : ''}>
                        {p.quantity}
                      </strong>{' '}
                      <small className="inline">{p.unit}</small>
                    </td>
                    <td>{p.reorder_point}</td>
                    <td>
                      <Badge>{p.status}</Badge>
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        aria-label={`Adjust ${p.name}`}
                        disabled={p.archived}
                        onClick={() => open({ type: 'stock', id: p.id })}
                      >
                        <Plus size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="pagination">
          <span>
            Showing {filtered.length ? (currentPage - 1) * 12 + 1 : 0}–
            {Math.min(currentPage * 12, filtered.length)} of {filtered.length} products
          </span>
          <div>
            <button
              className="icon-button"
              disabled={currentPage === 1}
              aria-label="Previous page"
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {currentPage} / {totalPages}
            </span>
            <button
              className="icon-button"
              disabled={currentPage === totalPages}
              aria-label="Next page"
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
