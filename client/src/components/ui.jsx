import { useEffect } from 'react';
import { X, Inbox } from 'lucide-react';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
  formatINR,
  formatDate,
} from '../utils/format';

export function Spinner({ light = false }) {
  return <span className={`spinner ${light ? 'spinner-light' : ''}`} aria-label="Loading" />;
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="page-loader">
      <div className="stack-sm" style={{ alignItems: 'center' }}>
        <Spinner />
        <span className="muted tiny">{label}</span>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="empty-state">
      <Icon size={30} strokeWidth={1.6} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return <div className="notice notice-error" role="alert">{message}</div>;
}

export function Modal({ title, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose && onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, error, hint, htmlFor, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function StatusBadge({ status }) {
  const tone = BOOKING_STATUS_TONES[status] || 'default';
  const cls = tone === 'default' ? 'badge' : `badge badge-${tone}`;
  return <span className={cls}>{BOOKING_STATUS_LABELS[status] || status}</span>;
}

export function DemoNote({ children, style }) {
  return (
    <div className="demo-note" style={style}>
      {children || (
        <>
          <strong>Demo data.</strong> Rooms, prices, photos, ratings and availability are sample data. This project is a course demo and is not
          affiliated with any hotel.
        </>
      )}
    </div>
  );
}

export function PageHead({ eyebrow, title, text, actions }) {
  return (
    <div className="row-between" style={{ marginBottom: 22, alignItems: 'flex-end' }}>
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.5rem)', marginBottom: 6 }}>{title}</h1>
        {text && <p className="muted" style={{ margin: 0, maxWidth: 640 }}>{text}</p>}
      </div>
      {actions}
    </div>
  );
}

export function PriceBreakdown({ price, offer, compactLines = false }) {
  if (!price) return null;
  const lines = price.lines || [];
  const nightCount = lines.length || price.nightCount || 0;
  return (
    <div className="price-lines">
      {lines.length > 0 && (
        <div className={compactLines ? '' : 'night-lines'}>
          {lines.map((l) => (
            <div className="price-line" key={l.date} style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
              <span>
                {formatDate(l.date)}
                {l.discount > 0 ? ` · ${formatINR(l.baseRate)} − ${formatINR(l.discount)}` : ` · ${formatINR(l.baseRate)}`}
                {` + GST ${Math.round(l.gstRate * 100)}%`}
              </span>
              <span>{formatINR(l.total)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="price-line">
        <span>Room subtotal{nightCount ? ` (${nightCount} night${nightCount > 1 ? 's' : ''})` : ''}</span>
        <span>{formatINR(price.roomSubtotal)}</span>
      </div>
      {price.discountTotal > 0 && (
        <div className="price-line discount">
          <span>Offer discount{offer && offer.code ? ` (${offer.code})` : ''}</span>
          <span>− {formatINR(price.discountTotal)}</span>
        </div>
      )}
      <div className="price-line">
        <span>GST (12% up to ₹7,500/night, 18% above)</span>
        <span>{formatINR(price.taxTotal)}</span>
      </div>
      <div className="price-line total">
        <span>Total</span>
        <span>{formatINR(price.total)}</span>
      </div>
    </div>
  );
}
