import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Plus,
  ArrowDownToLine,
  ArrowLeftRight,
  ClipboardList,
  Wallet,
  Package,
  TriangleAlert,
  ShoppingBag,
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  MapPin,
} from 'lucide-react';
import { useApp } from './context';
import { api } from './api';
import { ProductIcon, Badge, Empty } from './ui';
export function Dashboard() {
  const { data, money, open, date } = useApp();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const trend = useQuery({
    queryKey: ['trend', days],
    queryFn: () =>
      api<{ day: string; incoming: number; outgoing: number }[]>(`/analytics/trend?days=${days}`),
  });
  const active = data.products.filter((p) => !p.archived),
    low = active.filter((p) => p.quantity <= p.reorder_point),
    health = active.length
      ? Math.round(((active.length - low.length) / active.length) * 100)
      : null;
  const openOrders = data.orders.filter((o) =>
    ['ORDERED', 'PARTIALLY_RECEIVED'].includes(o.status),
  );
  const categoryData = data.categories.map((c) => ({ ...c, value: Number(c.value) }));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="live-dot" /> THE BIG PICTURE
          </div>
          <h1>
            Everything, in good order<span className="serif-dot">.</span>
          </h1>
          <p>Your shelves, your spaces, your next move. All right here.</p>
        </div>
        <button className="button primary" onClick={() => open({ type: 'product' })}>
          <Plus size={17} />
          Add product
        </button>
      </div>
      <div className="overview-ribbon">
        <span>
          <span className="ribbon-icon">✳</span>
          <strong>{data.settings.business_name}</strong>
          <span className="ribbon-separator" />A clear view of what keeps you moving.
        </span>
        <span className="ribbon-date">{date(new Date().toISOString())}</span>
      </div>
      {!data.products.length && (
        <section className="panel setup-panel">
          <div>
            <h2>Start with your business</h2>
            <p>
              Your workspace is empty. Add categories, suppliers, and locations, then create your
              first product.
            </p>
          </div>
          <div className="button-group">
            <button className="button" onClick={() => open({ type: 'category' })}>
              Add category
            </button>
            <button className="button" onClick={() => open({ type: 'supplier' })}>
              Add supplier
            </button>
            <button className="button" onClick={() => open({ type: 'location' })}>
              Add location
            </button>
            <button className="text-button" onClick={() => navigate('/settings')}>
              Business settings
            </button>
          </div>
        </section>
      )}
      <section className="kpi-grid">
        <div className="kpi featured">
          <div className="kpi-label">
            Inventory value
            <Wallet size={18} />
          </div>
          <strong>{money(data.kpis.cost_value)}</strong>
          <div className="kpi-foot">
            <span className="mini-pill">Cost basis</span>
            <span>Across {data.locations.length} locations</span>
          </div>
          <div className="kpi-decoration" />
        </div>
        <div className="kpi">
          <div className="kpi-label">
            Retail value
            <ShoppingBag size={18} />
          </div>
          <strong>{money(data.kpis.retail_value)}</strong>
          <div className="kpi-foot">
            <span className="dot green-dot" />
            Your stock’s selling potential
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">
            Units on hand
            <Package size={18} />
          </div>
          <strong>
            {data.kpis.units.toLocaleString()}
            <small>units</small>
          </strong>
          <div className="kpi-foot">Across {active.length} active products</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">
            Needs attention
            <TriangleAlert size={18} />
          </div>
          <strong>
            {low.length.toString().padStart(2, '0')}
            <small>items</small>
          </strong>
          <div className="kpi-foot">
            <span className="mini-pill amber">
              {low.filter((p) => p.quantity === 0).length} out of stock
            </span>
            <button onClick={() => navigate('/inventory?status=Low')}>Review stock</button>
          </div>
        </div>
        <div className="kpi compact">
          <div>
            <div className="kpi-label">
              Open purchase orders
              <ClipboardList size={16} />
            </div>
            <p>Ordered and partly received deliveries</p>
          </div>
          <button onClick={() => navigate('/orders')} aria-label="View open purchase orders">
            {openOrders.length.toString().padStart(2, '0')}
          </button>
        </div>
        <div className="kpi compact health">
          <div>
            <div className="kpi-label">
              Stock health score
              <Activity size={16} />
            </div>
            <p>Active products above their reorder point</p>
          </div>
          <button onClick={() => navigate('/reports')} aria-label="View stock health report">
            {health ?? '—'}
            {health !== null && <small>/100</small>}
          </button>
        </div>
      </section>
      <section className="dashboard-charts">
        <article className="panel movement-panel">
          <div className="panel-heading">
            <div>
              <h2>Stock in motion</h2>
              <p>The everyday rhythm of your inventory.</p>
            </div>
            <select
              aria-label="Movement chart period"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
          <div className="chart-legend">
            <span>
              <i style={{ background: '#365b44' }} />
              Stock in
            </span>
            <span>
              <i style={{ background: '#c2d77f' }} />
              Stock out
            </span>
            <span className="chart-unit">UNITS</span>
          </div>
          <div className="trend-chart">
            {trend.isError ? (
              <Empty title="Chart unavailable">Try reloading the workspace.</Empty>
            ) : trend.isPending ? (
              <p className="loading-inline">Loading stock activity…</p>
            ) : !trend.data?.some((day) => day.incoming || day.outgoing) ? (
              <Empty title="No stock activity in this period">
                Receipts and withdrawals will appear here as you record them.
              </Empty>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={trend.data || []}
                  margin={{ left: -22, right: 12, top: 12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="incoming" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#78996a" stopOpacity={0.24} />
                      <stop offset="100%" stopColor="#78996a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e7e9e1" />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    minTickGap={35}
                    tick={{ fill: '#858a7f', fontSize: 12 }}
                    tickFormatter={(s) =>
                      new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
                    }
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#858a7f', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #e0e5d9', fontSize: 13 }}
                    labelFormatter={(v) => date(String(v))}
                  />
                  <Area
                    isAnimationActive={false}
                    name="Stock in"
                    type="monotone"
                    dataKey="incoming"
                    stroke="#365b44"
                    strokeWidth={2.5}
                    fill="url(#incoming)"
                  />
                  <Area
                    isAnimationActive={false}
                    name="Stock out"
                    type="monotone"
                    dataKey="outgoing"
                    stroke="#b1c76c"
                    strokeWidth={2}
                    fill="#dce9ad"
                    fillOpacity={0.13}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="chart-foot">
            <Activity size={15} />
            <span>
              A live view of receipts and outgoing stock. Transfers stay within your business.
            </span>
          </div>
        </article>
        <article className="panel category-panel">
          <div className="panel-heading">
            <div>
              <h2>A well-balanced shelf</h2>
              <p>Inventory value by category</p>
            </div>
          </div>
          {Number(data.kpis.cost_value) > 0 ? (
            <>
              <div className="donut">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={categoryData}
                      dataKey="value"
                      innerRadius={65}
                      outerRadius={84}
                      paddingAngle={3}
                      cornerRadius={3}
                      stroke="none"
                    >
                      {categoryData.map((c) => (
                        <Cell key={c.id} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => money(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <strong>{data.categories.length}</strong>
                  <span>categories</span>
                </div>
              </div>
              <div className="category-legend">
                {categoryData.map((c) => (
                  <div key={c.id}>
                    <span>
                      <i style={{ background: c.color }} />
                      {c.name}
                    </span>
                    <strong>
                      {Number(data.kpis.cost_value)
                        ? Math.round((c.value / Number(data.kpis.cost_value)) * 100)
                        : 0}
                      %
                    </strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Empty title="No inventory value yet">
              Create products and receive stock to see the category breakdown.
            </Empty>
          )}
        </article>
      </section>
      <section className="quick-actions">
        <span className="eyebrow">MAKE YOUR NEXT MOVE</span>
        {[
          { label: 'Receive stock', icon: ArrowDownToLine, type: 'stock' as const },
          { label: 'New transfer', icon: ArrowLeftRight, type: 'transfer' as const },
          { label: 'New purchase order', icon: ClipboardList, type: 'order' as const },
        ].map((a) => (
          <button key={a.label} onClick={() => open({ type: a.type })}>
            <a.icon size={18} />
            {a.label}
            <Plus size={15} />
          </button>
        ))}
      </section>
      <section className="dashboard-bottom">
        <article className="panel attention-panel">
          <div className="panel-heading">
            <div>
              <h2>
                A little attention needed <span className="count-bubble">{low.length}</span>
              </h2>
              <p>Restock these favourites before they’re missed.</p>
            </div>
            <button className="text-button" onClick={() => navigate('/inventory?status=Low')}>
              View inventory
            </button>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Replenishment table">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>On hand</th>
                  <th>Reorder</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {low.slice(0, 5).map((p) => (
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
                    <td className={p.quantity === 0 ? 'danger-text' : 'numeric'}>
                      {p.quantity} <small>{p.unit}</small>
                    </td>
                    <td>{Math.max(1, p.reorder_point * 2 - p.quantity)}</td>
                    <td>
                      <Badge>{p.status}</Badge>
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        aria-label={`Restock ${p.name}`}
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
          {!low.length && (
            <Empty title={active.length ? 'Everything is well stocked' : 'No products to review'}>
              {active.length
                ? 'No products need replenishment right now.'
                : 'Add your first products to begin tracking replenishment.'}
            </Empty>
          )}
        </article>
        <article className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>The latest movements</h2>
              <p>A trail of every change.</p>
            </div>
            <button className="text-button" onClick={() => navigate('/movements')}>
              View all
            </button>
          </div>
          {!data.recent.length && (
            <Empty title="No movements yet">
              Your first receipt, count, or transfer will appear here.
            </Empty>
          )}
          <div className="timeline">
            {data.recent.slice(0, 5).map((m) => (
              <div key={m.id} className="timeline-row">
                <span className={`timeline-icon ${m.quantity > 0 ? 'incoming' : 'outgoing'}`}>
                  {m.quantity > 0 ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                </span>
                <div>
                  <button onClick={() => open({ type: 'productDetail', id: m.product_id })}>
                    {m.product}
                  </button>
                  <small>
                    {m.location} · {m.type.replaceAll('_', ' ').toLowerCase()}
                  </small>
                </div>
                <strong className={m.quantity > 0 ? 'positive' : ''}>
                  {m.quantity > 0 ? '+' : ''}
                  {m.quantity}
                  <small>{date(m.created_at)}</small>
                </strong>
              </div>
            ))}
          </div>
        </article>
      </section>
      <section className="dashboard-tertiary">
        <article className="panel health-panel">
          <div className="health-orbit">
            <span>
              {health ?? '—'}
              {health !== null && <small>/100</small>}
            </span>
          </div>
          <div>
            <div className="eyebrow">STOCK HEALTH</div>
            <h2>
              {health === null
                ? 'Ready when you are.'
                : health >= 80
                  ? 'Looking good. Keep it growing.'
                  : 'A few shelves need your care.'}
            </h2>
            <p>
              {health === null
                ? 'Add active products to measure stock health.'
                : `${health}% of active products are above their reorder point.`}
            </p>
            <span className="health-note">
              <Check size={14} />
              {openOrders.length} open purchase orders on your radar
            </span>
          </div>
        </article>
        <article className="panel">
          <div className="panel-heading">
            <h2>Your stock, everywhere</h2>
            <MapPin size={18} />
          </div>
          {!data.locations.length && (
            <Empty title="No locations yet">
              Add a location to track where your stock is kept.
            </Empty>
          )}
          {data.locations.map((l) => (
            <button
              className="location-bar"
              key={l.id}
              onClick={() => open({ type: 'locationDetail', id: l.id })}
            >
              <span>
                {l.name}
                <strong>{money(l.value)}</strong>
              </span>
              <div>
                <i
                  style={{
                    width: `${Number(data.kpis.cost_value) ? (Number(l.value) / Number(data.kpis.cost_value)) * 100 : 0}%`,
                  }}
                />
              </div>
            </button>
          ))}
        </article>
      </section>
      <article className="panel top-products">
        <div className="panel-heading">
          <div>
            <h2>The heavy lifters</h2>
            <p>Your top products by inventory value.</p>
          </div>
          <button className="text-button" onClick={() => navigate('/reports')}>
            Explore reports
          </button>
        </div>
        {!active.length && (
          <Empty title="No products yet">Your products will appear here as you add them.</Empty>
        )}
        <div className="top-product-grid">
          {[...active]
            .sort((a, b) => Number(b.cost) * b.quantity - Number(a.cost) * a.quantity)
            .slice(0, 4)
            .map((p) => (
              <button key={p.id} onClick={() => open({ type: 'productDetail', id: p.id })}>
                <ProductIcon category={p.category_id} />
                <span>
                  {p.name}
                  <strong>{money(Number(p.cost) * p.quantity)}</strong>
                </span>
              </button>
            ))}
        </div>
      </article>
    </>
  );
}
