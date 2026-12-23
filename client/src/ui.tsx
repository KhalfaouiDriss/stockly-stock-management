import {
  useEffect,
  useRef,
  useId,
  cloneElement,
  type ReactElement,
  type ReactNode,
  Component,
  type ErrorInfo,
} from 'react';
import {
  X,
  Package,
  Leaf,
  Coffee,
  NotebookPen,
  FlaskConical,
  ShoppingBag,
  Inbox,
  Search,
} from 'lucide-react';
export function Badge({ children }: { children: string }) {
  const style = /Out|CANCELLED/.test(children)
    ? 'red'
    : /Low|PARTIALLY|ORDERED/.test(children)
      ? 'amber'
      : /Archived|DRAFT/.test(children)
        ? 'neutral'
        : 'green';
  return (
    <span className={`badge ${style}`}>
      <span />
      {children.replaceAll('_', ' ').toLowerCase()}
    </span>
  );
}
const icons = [Package, Leaf, FlaskConical, NotebookPen, ShoppingBag, Coffee];
export function ProductIcon({
  category = 1,
  large = false,
}: {
  category?: number;
  large?: boolean;
}) {
  const Icon = icons[(category - 1) % 6] || Package;
  return (
    <span className={`product-icon category-${category} ${large ? 'large' : ''}`}>
      <Icon size={large ? 34 : 19} strokeWidth={1.5} />
    </span>
  );
}
export function Empty({
  title = 'Nothing here yet',
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={32} />
      <h3>{title}</h3>
      <p>{children || 'Try another search or add your first record.'}</p>
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  placeholder = 'Search…',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="searchbox">
      <Search size={17} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange('')}>
          <X size={14} />
        </button>
      )}
    </label>
  );
}
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = ref.current;
    (el?.querySelector<HTMLElement>('input,select,textarea') || el)?.focus();
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const elements = el?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
        );
        if (!elements?.length) return;
        const first = elements[0],
          last = elements[elements.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last || document.activeElement === el)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener('keydown', listener);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        className={`modal ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <header>
          <div>
            <div className="eyebrow">STOCKLY WORKSPACE</div>
            <h2 id="modal-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={21} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function Field({
  label,
  children,
  full = false,
}: {
  label: string;
  children: ReactElement<{ id?: string }>;
  full?: boolean;
}) {
  const id = useId();
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info);
  }
  render() {
    return this.state.error ? (
      <div className="fatal">
        <h1>Let’s get you back on track.</h1>
        <p>An unexpected interface error occurred. Your saved inventory is safe.</p>
        <button className="button primary" onClick={() => location.reload()}>
          Reload workspace
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function Skeleton() {
  return (
    <div className="loading-shell">
      <div className="skeleton heading" />
      <div className="kpi-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton card" />
        ))}
      </div>
      <div className="skeleton chart" />
      <p>Getting your workspace in order…</p>
    </div>
  );
}
