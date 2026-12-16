import { Link } from 'react-router-dom';
import { MapPin, Star } from 'lucide-react';
import { formatINR } from '../utils/format';

export default function HotelCard({ hotel, to }) {
  return (
    <Link to={to || `/hotels/${hotel.slug}`} className="card card-hover hotel-card">
      <div className="hotel-card-media">
        <img src={hotel.photos[0]} alt={`Representative sample photo for ${hotel.name}`} loading="lazy" />
        <span className="badge">
          <Star size={12} fill="#b8862f" color="#b8862f" /> {hotel.demoRating.toFixed(1)} demo rating
        </span>
      </div>
      <div className="hotel-card-body">
        <div>
          <h3>{hotel.name}</h3>
          <div className="hotel-card-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MapPin size={13} /> {hotel.area}, Indore
            </span>
          </div>
        </div>
        <p className="muted" style={{ fontSize: '0.85rem', margin: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {hotel.description}
        </p>
        <div className="chip-row">
          {(hotel.amenities || []).slice(0, 3).map((a) => (
            <span className="chip" key={a}>{a}</span>
          ))}
        </div>
        <div className="hotel-card-foot">
          <span className="muted tiny">Sample rate from</span>
          <span className="price-tag">
            {formatINR(hotel.priceFrom)} <small>/ night</small>
          </span>
        </div>
      </div>
    </Link>
  );
}
