import { HeartHandshake } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Brand() {
  return (
    <Link to="/" className="brand">
      <HeartHandshake size={34} strokeWidth={2.1} aria-hidden="true" />
      ResilienceHub
    </Link>
  );
}
