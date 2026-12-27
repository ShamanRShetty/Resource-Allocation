import { Link } from 'react-router-dom';
export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ResilienceHub home">
      <img src="/mark.svg" alt="" width="34" height="38" />
      <span>
        Resilience<span>Hub</span>
      </span>
    </Link>
  );
}
