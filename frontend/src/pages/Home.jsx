import { createElement, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowDown,
  Users,
  PackageCheck,
  MapPin,
  Contact,
  Package,
  Truck,
  HandHeart,
  ClipboardList,
  Route,
  House
} from 'lucide-react';
import { useAuth } from '../utils/authContext';
import api from '../utils/api';
import Brand from '../components/Brand';

const metrics = [
  [Users, 'beneficiaries', 'Registered beneficiaries'],
  [PackageCheck, 'aidDistributed', 'Completed distributions'],
  [Contact, 'activeWorkers', 'Active field workers'],
  [MapPin, 'regionsServed', 'Districts served']
];
const stages = [
  [
    ClipboardList,
    'Assess needs',
    'Field workers register households, record losses and flag urgent needs, even offline.'
  ],
  [Route, 'Coordinate aid', 'Relief teams match requests with available supplies and plan deliveries.'],
  [
    House,
    'Support recovery',
    'Local partners connect families to housing, work and counselling programs.'
  ]
];

export default function Home() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState();
  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/stats', { signal: controller.signal })
      .then((r) => setStats(r.data))
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setStats(null);
        }
      });
    return () => controller.abort();
  }, []);
  const destination = isAuthenticated ? '/dashboard' : '/login';
  function track(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code').trim();
    if (code) navigate('/track/' + encodeURIComponent(code));
  }
  return (
    <div className="landing">
      {!isAuthenticated && (
        <header className="public-head wrap">
          <Brand />
          <nav aria-label="Main">
            <a href="#impact">Our reach</a>
            <a href="#process">How it works</a>
          </nav>
          <Link className="sign-link" to="/login">
            Sign in <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </header>
      )}
      <section className="intro wrap">
        <div>
          <h1>
            Disaster relief,
            <br />
            <span>coordinated</span>
          </h1>
          <p>
            Bring field teams, local organizations and donors together to get essential supplies to
            families in need.
          </p>
          <div className="actions">
            <Link to={destination} className="entry">
              {isAuthenticated ? 'Open dashboard' : 'Team sign in'} <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </Link>
            <a href="#process">
              How it works <ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" />
            </a>
          </div>
        </div>
        <form className="tracker" onSubmit={track}>
          <div className="journey" role="img" aria-label="Packing, transit and handover">
            {[
              ['packing', Package],
              ['transit', Truck],
              ['handover', HandHeart]
            ].map(([step, Icon]) => (
              <span key={step}>{createElement(Icon, { size: 20, strokeWidth: 1.5, 'aria-hidden': true })}</span>
            ))}
          </div>
          <h2>Track a delivery</h2>
          <label htmlFor="tracking-code">Enter the tracking ID from your relief team</label>
          <div className="lookup">
            <input
              required
              pattern=".*\S.*"
              name="code"
              id="tracking-code"
              placeholder="Tracking ID"
              autoCapitalize="none"
              spellCheck={false}
            />
            <button>
              Track <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
      <section id="impact" aria-label="Our reach" className="impact">
        <div className="wrap">
          {metrics.map(([Icon, key, label]) => (
            <div key={key}>
              {createElement(Icon, { size: 18, strokeWidth: 1.5, 'aria-hidden': true })}
              <strong>{stats?.[key]?.toLocaleString() ?? '—'}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        {stats === null && <p role="status">Statistics are currently unavailable</p>}
      </section>
      <section className="wrap process" id="process">
        <h2>How it works</h2>
        <div>
          {stages.map(([Icon, title, copy]) => (
            <article key={title}>
              {createElement(Icon, { size: 18, strokeWidth: 1.5, 'aria-hidden': true })}
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <footer className="wrap">
        For emergency warnings and evacuation orders, follow your local authorities.
      </footer>
    </div>
  );
}
