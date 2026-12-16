import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <div className="page container container-narrow">
      <EmptyState
        title="Page not found"
        text="That page does not exist. Try the hotel guide instead."
        action={<Link to="/" className="btn btn-primary">Go to home</Link>}
      />
    </div>
  );
}
