import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import { EmptyState, ErrorNote, PageLoader } from '../components/ui';
import { BOOKING_STATUS_LABELS, formatDate, formatDateTime, formatINR, paymentMethodLabel, paymentStatusLabel } from '../utils/format';

export default function InvoicePage() {
  const { id } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get(`/api/bookings/${id}/invoice`)
      .then((res) => {
        if (alive) setInvoice(res.data.invoice);
      })
      .catch((err) => {
        if (!alive) return;
        const s = err.response && err.response.status;
        if (s === 404) setNotFound(true);
        else setError(errorMessage(err, 'Could not load this invoice.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id]);

  if (loading) return <PageLoader label="Preparing invoice…" />;
  if (notFound) {
    return (
      <div className="page container container-narrow">
        <EmptyState
          title="Invoice not found"
          text="This invoice does not exist or belongs to another guest."
          action={<Link to="/account/bookings" className="btn btn-outline">My bookings</Link>}
        />
      </div>
    );
  }
  if (error || !invoice) {
    return (
      <div className="page container container-narrow">
        <ErrorNote message={error || 'Could not load this invoice.'} />
      </div>
    );
  }

  const inv = invoice;
  const stay = inv.stay;

  return (
    <div className="page">
      <div className="container container-narrow">
        <div className="row-between no-print" style={{ marginBottom: 14 }}>
          <Link to={`/account/bookings/${id}`} className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} /> Back to booking
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Print / save as PDF
          </button>
        </div>

        <div className="invoice-sheet">
          <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <div className="brand" style={{ marginBottom: 4 }}>
                <span className="brand-mark">H</span>
                <span>HotelPro</span>
              </div>
              <div className="tiny muted">Course demo · Indore, Madhya Pradesh</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="eyebrow">Demo invoice</div>
              <strong style={{ fontSize: '1.15rem' }}>{inv.invoiceNumber}</strong>
              <div className="tiny muted">Issued {formatDateTime(inv.issuedAt)}</div>
            </div>
          </div>

          <div className="invoice-banner">
            Demo document only — not a tax invoice. Payment was simulated for a course project; no real money changed hands. This document is
            not affiliated with {inv.hotel.name}.
          </div>

          <div className="invoice-grid">
            <div>
              <div className="eyebrow">Billed to</div>
              <strong>{inv.guest.name}</strong>
              <div className="tiny muted">{inv.guest.email}</div>
              <div className="tiny muted">{inv.guest.phone}</div>
            </div>
            <div>
              <div className="eyebrow">Sample hotel listing</div>
              <strong>{inv.hotel.name}</strong>
              <div className="tiny muted">{inv.hotel.address}</div>
              <div className="tiny muted">{inv.hotel.area}, Indore</div>
            </div>
            <div>
              <div className="eyebrow">Booking</div>
              <strong className="mono">{inv.bookingReference}</strong>
              <div className="tiny muted">Status: {BOOKING_STATUS_LABELS[inv.bookingStatus] || inv.bookingStatus}</div>
              <div className="tiny muted">Source: {inv.source === 'walk_in' ? 'Walk-in (hotel desk)' : 'Online'}</div>
            </div>
            <div>
              <div className="eyebrow">Stay</div>
              <strong>{formatDate(stay.checkIn)} → {formatDate(stay.checkOut)}</strong>
              <div className="tiny muted">
                {stay.nights} night{stay.nights > 1 ? 's' : ''} · {stay.roomType}
                {stay.roomNumber ? ` · Room ${stay.roomNumber}` : ''}
              </div>
              <div className="tiny muted">
                {stay.adults} adult{stay.adults > 1 ? 's' : ''}
                {stay.children ? `, ${stay.children} child${stay.children > 1 ? 'ren' : ''}` : ''}
              </div>
            </div>
          </div>

          <table className="invoice-table">
            <thead>
              <tr>
                <th>Night</th>
                <th style={{ textAlign: 'right' }}>Base rate</th>
                <th style={{ textAlign: 'right' }}>Offer discount</th>
                <th style={{ textAlign: 'right' }}>GST</th>
                <th style={{ textAlign: 'right' }}>Night total</th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((l) => (
                <tr key={l.date}>
                  <td>{formatDate(l.date)}</td>
                  <td style={{ textAlign: 'right' }}>{formatINR(l.baseRate)}</td>
                  <td style={{ textAlign: 'right' }}>{l.discount > 0 ? `− ${formatINR(l.discount)}` : '—'}</td>
                  <td style={{ textAlign: 'right' }}>
                    {formatINR(l.gstAmount)} <span className="tiny muted">({Math.round(l.gstRate * 100)}%)</span>
                  </td>
                  <td style={{ textAlign: 'right' }}>{formatINR(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="invoice-totals">
            <div className="price-line"><span>Room subtotal</span><span>{formatINR(inv.roomSubtotal)}</span></div>
            {inv.discountTotal > 0 && (
              <div className="price-line discount">
                <span>Offer discount{inv.offer ? ` (${inv.offer.code})` : ''}</span>
                <span>− {formatINR(inv.discountTotal)}</span>
              </div>
            )}
            <div className="price-line"><span>GST</span><span>{formatINR(inv.taxTotal)}</span></div>
            <div className="price-line total"><span>Total</span><span>{formatINR(inv.total)}</span></div>
          </div>

          <div className="invoice-payment">
            <div>
              <div className="eyebrow">Payment (simulated)</div>
              <strong>{paymentMethodLabel(inv.payment.method)}</strong>
              <div className="tiny muted">
                Status: {paymentStatusLabel(inv.payment.status)}
                {inv.payment.reference ? ` · Ref ${inv.payment.reference}` : ''}
              </div>
            </div>
            <div className="invoice-stamp">DEMO</div>
          </div>

          <ul className="tiny muted" style={{ margin: '18px 0 0', paddingLeft: 18, lineHeight: 1.55 }}>
            {(inv.notes || []).map((n) => (
              <li key={n}>{n}</li>
            ))}
            <li>Hotel name and area come from public sources; rooms, rates, taxes and payments are sample data.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
