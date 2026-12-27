import { createElement, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Users,
  PackageCheck,
  MapPin,
  Contact,
  ClipboardList,
  Route,
  House,
  Truck,
  Activity,
  ChevronRight,
  PackageSearch
} from 'lucide-react';
import { useAuth } from '@/app/providers/authContext';
import { usePublicStats } from './queries';
import { Metric, Button, Input } from '@/components/ui/Kit';
import response from '@/assets/response.webp';

const metrics = [
  [Users, 'beneficiaries', 'Registered beneficiaries', 'blue'],
  [PackageCheck, 'aidDistributed', 'Completed distributions', 'teal'],
  [Contact, 'activeWorkers', 'Active field workers', 'violet'],
  [MapPin, 'regionsServed', 'Districts served', 'amber']
];
const stages = [
  [
    ClipboardList,
    'Assess needs',
    'Field workers register households and record urgent needs, even without a connection.'
  ],
  [
    Route,
    'Coordinate aid',
    'Teams match requests to supplies and plan deliveries. Families can track each shipment.'
  ],
  [House, 'Support recovery', 'Local partners connect families with housing, work and counselling programs.']
];
export default function Home() {
  useEffect(() => {
    if (window.location.hash === '#process') document.getElementById('process')?.scrollIntoView();
  }, []);
  const { user, isAuthenticated } = useAuth(),
    navigate = useNavigate();
  const { data, isError, isLoading } = usePublicStats();
  function track(e) {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get('code').trim();
    if (code) navigate('/track/' + encodeURIComponent(code));
  }
  return (
    <div className="landing">
      <section className="hero">
        <img
          fetchPriority="high"
          src={response}
          alt="Relief workers handing over supplies at a mountain camp"
        />
        <div className="wrap">
          <div className="eyebrow">
            <Activity size={18} />
            Humanitarian operations
          </div>
          <h1>
            Disaster relief,
            <br />
            <span>coordinated.</span>
          </h1>
          <p>
            Connect field teams, relief organizations and donors to get essential supplies to families in
            need.
          </p>
          <div className="actions">
            <Link
              className="action primary"
              to={
                isAuthenticated
                  ? user.scopedOnly
                    ? '/operations'
                    : user.role === 'donor'
                      ? '/donor-portal'
                      : '/dashboard'
                  : '/login'
              }
            >
              {isAuthenticated ? 'Open workspace' : 'Team sign in'}
              <ArrowRight size={18} />
            </Link>
            <a
              className="action secondary"
              href="#tracker"
              onClick={() => document.getElementById('tracking-code').focus()}
            >
              <Truck size={18} />
              Track delivery
            </a>
          </div>
        </div>
      </section>
      <div className="wrap">
        <form onSubmit={track} className="tracker" id="tracker">
          <span className="symbol blue">
            <PackageSearch size={26} />
          </span>
          <div>
            <h2>Track a delivery</h2>
            <label htmlFor="tracking-code">Use the tracking ID from your relief team.</label>
          </div>
          <div className="lookup">
            <Input
              required
              pattern=".*\S.*"
              name="code"
              id="tracking-code"
              placeholder="Enter tracking ID"
              autoCapitalize="none"
              spellCheck={false}
            />
            <Button type="submit">
              Track <ArrowRight size={17} />
            </Button>
          </div>
        </form>
        <section className="impact" id="impact">
          <div className="section-title">
            <h2>Response overview</h2>
            {data && !isError && (
              <span>
                <i />
                Latest figures
              </span>
            )}
          </div>
          <div className="metrics">
            {metrics.map(([icon, key, title, tone]) => (
              <Metric
                key={key}
                icon={icon}
                title={title}
                tone={tone}
                value={isError ? '—' : (data?.[key]?.toLocaleString() ?? '—')}
                loading={isLoading}
              />
            ))}
          </div>
          {isError && <p role="status">Statistics are currently unavailable</p>}
        </section>
        <section className="process" id="process">
          <h2>How it works</h2>
          <div>
            {stages.map(([Icon, title, description], i) => (
              <article key={title}>
                {createElement(Icon, { size: 23, 'aria-hidden': true })}
                <h3>{title}</h3>
                <p>{description}</p>
                {i < 2 && <ChevronRight className="next" size={19} />}
              </article>
            ))}
          </div>
        </section>
        <footer>For emergency warnings and evacuation orders, follow your local authorities.</footer>
      </div>
    </div>
  );
}
