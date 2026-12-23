import { useState, useEffect, useCallback, useRef } from 'react';
import { NavLink, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Layers3,
  LayoutDashboard,
  Package,
  MapPin,
  ArrowLeftRight,
  ClipboardList,
  Truck,
  ChartNoAxesCombined,
  Settings,
  Search,
  ChevronDown,
  Command,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Leaf,
} from 'lucide-react';
import { api } from './api';
import type { Workspace, ModalState } from './types';
import { AppContext } from './context';
import { Skeleton } from './ui';
import { Dashboard } from './Dashboard';
import { Inventory } from './Inventory';
import { Locations, Suppliers, Movements, Orders, Reports, SettingsPage } from './Pages';
import { Dialogs } from './Dialogs';
export const navigation = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/inventory', label: 'Inventory', icon: Package },
  { path: '/locations', label: 'Locations', icon: MapPin },
  { path: '/movements', label: 'Movements', icon: ArrowLeftRight },
  { path: '/orders', label: 'Purchase orders', icon: ClipboardList },
  { path: '/suppliers', label: 'Suppliers', icon: Truck },
  { path: '/reports', label: 'Reports & analytics', icon: ChartNoAxesCombined },
];
export default function App() {
  const workspace = useQuery({
    queryKey: ['workspace'],
    queryFn: () => api<Workspace>('/workspace'),
  });
  const client = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const sidebarRef = useRef<HTMLElement>(null);
  const [modal, setModal] = useState<ModalState>(null),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const open = useCallback((m: ModalState) => setModal(m), []);
  const close = useCallback(() => setModal(null), []);
  const notify = useCallback((message: string, error = false) => setToast({ message, error }), []);
  const refresh = useCallback(async () => {
    await client.invalidateQueries();
  }, [client]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobile(false);
        setModal((m) => (m?.type === 'command' ? null : { type: 'command' }));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  useEffect(() => {
    if (!mobile) return;
    const previous = document.activeElement as HTMLElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebarRef.current?.querySelector<HTMLElement>('nav a')?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobile(false);
      if (event.key !== 'Tab') return;
      const targets = sidebarRef.current?.querySelectorAll<HTMLElement>('a,button');
      if (!targets?.length) return;
      const first = targets[0],
        last = targets[targets.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, [mobile]);
  const data = workspace.data;
  const money = (n: string | number) => {
    if (!data) return String(n);
    return (
      data.settings.currency_symbol +
      new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
        Number(n),
      )
    );
  };
  const date = (s: string) => {
    const d = new Date(s);
    if (data?.settings.date_format === 'YYYY-MM-DD') return d.toLocaleDateString('sv-SE');
    return d.toLocaleDateString(data?.settings.date_format === 'MM/DD/YYYY' ? 'en-US' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };
  const page = navigation.find((n) => n.path === location.pathname)?.label || 'Settings';
  const low =
    data?.products.filter((p) => !p.archived && p.quantity <= p.reorder_point).length || 0;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {mobile && <div className="mobile-scrim" onClick={() => setMobile(false)} />}
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        aria-label="Workspace navigation"
        role={mobile ? 'dialog' : undefined}
        aria-modal={mobile || undefined}
        className={`sidebar ${mobile ? 'is-open' : ''}`}
      >
        <button
          className="mobile-close"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        >
          <X size={20} />
        </button>
        <NavLink to="/" className="brand">
          <span className="brand-symbol">
            <Layers3 size={28} />
          </span>
          stockly<span className="brand-period">.</span>
        </NavLink>
        <button
          className="workspace-switch"
          onClick={() => {
            setMobile(false);
            navigate('/settings');
          }}
        >
          <span className="workspace-avatar">
            <Layers3 size={20} />
          </span>
          <span>
            <strong>{data?.settings.business_name || 'Your workspace'}</strong>
            <small>Your workspace</small>
          </span>
          <ChevronDown size={16} />
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav onClick={() => setMobile(false)}>
          {navigation.map((n) => (
            <NavLink end={n.path === '/'} key={n.path} to={n.path}>
              <n.icon size={19} />
              <span>{n.label}</span>
              {n.path === '/inventory' && low > 0 && <b className="nav-count">{low}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <Leaf size={22} />
            <h3>
              A little more order.
              <br />A lot more possibility.
            </h3>
            <p>
              Good things start with
              <br />
              knowing what’s in stock.
            </p>
          </div>
          <NavLink className="settings-link" to="/settings">
            <Settings size={19} />
            Settings
          </NavLink>
          <div className="owner">
            <span>
              <Settings size={16} />
            </span>
            <div>
              <strong>Workspace</strong>
              <small>Business settings</small>
            </div>
            <span className="owner-status" title="Workspace settings" />
          </div>
        </div>
      </aside>
      <div className="app-shell" inert={mobile}>
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-toggle"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
              aria-expanded={mobile}
              aria-controls="workspace-navigation"
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>{page}</strong>
          </div>
          <div className="topbar-actions">
            <button
              aria-label="Search workspace"
              className="command-search"
              onClick={() => open({ type: 'command' })}
            >
              <Search size={16} />
              <span>Search anything…</span>
              <kbd>
                <Command size={11} /> K
              </kbd>
            </button>
            <span className="local-indicator">
              <span />
              Connected workspace
            </span>
            <button
              className="avatar"
              aria-label="Workspace settings"
              onClick={() => navigate('/settings')}
            >
              <Settings size={16} />
            </button>
          </div>
        </header>
        <main id="main">
          {workspace.isPending ? (
            <Skeleton />
          ) : workspace.isError ? (
            <div className="fatal">
              <AlertCircle size={32} />
              <h1>Workspace unavailable</h1>
              <p>{workspace.error.message}. Check that the API and database are running.</p>
              <button className="button primary" onClick={() => workspace.refetch()}>
                Try again
              </button>
            </div>
          ) : (
            data && (
              <AppContext.Provider value={{ data, open, money, date, notify, refresh }}>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/inventory" element={<Inventory />} />
                  <Route path="/locations" element={<Locations />} />
                  <Route path="/movements" element={<Movements />} />
                  <Route path="/orders" element={<Orders />} />
                  <Route path="/suppliers" element={<Suppliers />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route
                    path="*"
                    element={
                      <div className="empty">
                        <h1>Page not found</h1>
                        <NavLink to="/">Return to overview</NavLink>
                      </div>
                    }
                  />
                </Routes>
                {modal && (
                  <Dialogs key={modal.type + String(modal.id || '')} modal={modal} close={close} />
                )}
              </AppContext.Provider>
            )
          )}
        </main>
        <footer className="app-footer">
          <span>Thoughtfully in order.</span>
          <span>
            Stockly <span className="tiny-leaf">✳</span> Made for the everyday.
          </span>
        </footer>
      </div>
      {toast && (
        <div
          className={`toast ${toast.error ? 'error' : ''}`}
          role={toast.error ? 'alert' : 'status'}
        >
          {toast.error ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          <span>{toast.message}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}
