import { createElement } from 'react';
import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { routes, canAccess } from '@/app/router/routes';
import { useAuth } from '@/app/providers/authContext';
import { getPendingCount } from '@/offline/indexedDB';
import { pending } from '@/offline/scopedQueue';
import { useRecords } from '@/features/operations/useOperations';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Theme, Modal, Select } from '@/components/ui/Kit';
import { confirmAction } from '@/components/ui/feed_back';
import {
  LayoutDashboard,
  Boxes,
  ClipboardList,
  HandHeart,
  HousePlus,
  Truck,
  MapPinned,
  UserPlus,
  Users,
  BookOpen,
  Settings,
  UserRound,
  LogOut,
  Bell,
  PanelLeft,
  Building2,
  MapPin,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronRight,
  Menu,
  ShieldCheck,
  HeartHandshake,
  ChartNoAxesColumn
} from 'lucide-react';
import Brand from './Brand';
const groups = [
  [
    'Workspace',
    { '/dashboard': LayoutDashboard, '/operations': Boxes, '/priority-dashboard': ChartNoAxesColumn }
  ],
  [
    'Field work',
    {
      '/register': UserPlus,
      '/field-worker': ClipboardList,
      '/aid-distribution': HandHeart,
      '/recovery': HousePlus,
      '/duplicate-reviews': Users
    }
  ],
  [
    'Coordination',
    { '/logistics': Truck, '/track': MapPinned, '/donor-portal': HeartHandshake, '/ledger': BookOpen }
  ],
  ['Administration', { '/access': ShieldCheck, '/account': Settings }]
];
function Navigation({ close }) {
  const { user } = useAuth();
  return (
    <nav aria-label="Workspace">
      {groups.map(([title, map]) => {
        const links = Object.entries(map)
          .map(([path, Icon]) => {
            const route = routes.find((r) => r.path === path);
            return (
              canAccess(route, user.role, user.scopedOnly) && (
                <NavLink title={route.label} aria-label={route.label} key={path} to={path} onClick={close}>
                  {createElement(Icon, { size: 18, 'aria-hidden': true })}
                  <span>{route.label}</span>
                </NavLink>
              )
            );
          })
          .filter(Boolean);
        return links.length ? (
          <section key={title}>
            <h2>{title}</h2>
            {links}
          </section>
        ) : null;
      })}
    </nav>
  );
}
export default function Navbar({ collapse, collapsed }) {
  const { user, isOnline, logout } = useAuth();
  const [panel, setPanel] = useState('');
  const navigate = useNavigate(),
    { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const authorized = user.role !== 'donor';
  const contexts = useRecords('contexts', {}, authorized && isOnline);
  const rows = contexts.data || [];
  const selected = rows.find((r) => r._id === params.get('response'));
  const disasters = [...new Map(rows.map((r) => [r.disaster._id, r.disaster])).values()];
  const label =
    routes.find((r) => r.path === pathname)?.label ||
    (pathname.startsWith('/track') ? 'Track delivery' : 'Overview');
  const notices = useQuery({
    queryKey: ['notifications', user.id, selected?._id],
    gcTime: 0,
    enabled: panel === 'notifications',
    queryFn: async () => ({
      legacy: authorized && !user.scopedOnly ? await getPendingCount() : 0,
      scoped: selected ? (await pending(selected)).length : 0
    })
  });
  const close = () => setPanel('');
  function choose(value) {
    if (['/dashboard', '/operations'].includes(pathname)) setParams(value ? { response: value } : {});
    else navigate('/operations?response=' + value);
  }
  useEffect(() => {
    setPanel('');
  }, [pathname]);
  async function signOut() {
    close();
    if (
      await confirmAction(
        'Unsent records stay on this device for your account. Sync before sharing the device. Offline sign-out cannot revoke other sessions.',
        'Sign out'
      )
    ) {
      logout();
      navigate('/login', { replace: true });
    }
  }
  return (
    <>
      <aside className="rail">
        <Brand />
        <Navigation />
      </aside>
      <header className="toolbar">
        <Button
          variant="icon"
          className="fold"
          aria-expanded={!collapsed}
          aria-label="Toggle sidebar"
          onClick={collapse}
        >
          <PanelLeft size={20} />
        </Button>
        <Button
          variant="icon"
          className="mobile-nav"
          aria-label="Navigation"
          onClick={() => setPanel('navigation')}
        >
          <Menu size={21} />
        </Button>
        {authorized && (
          <div className="switches">
            {rows.length ? (
              <>
                <label>
                  <MapPin size={17} />
                  <Select
                    label="Active disaster"
                    value={selected?.disaster._id || ''}
                    onChange={(e) => choose(rows.find((r) => r.disaster._id === e.target.value)?._id || '')}
                  >
                    <option value="">Select disaster</option>
                    {disasters.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name} · {d.phase}
                      </option>
                    ))}
                  </Select>
                </label>
                {selected && (
                  <label>
                    <Building2 size={17} />
                    <Select
                      label="Organization"
                      value={selected._id}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {rows
                        .filter((r) => r.disaster._id === selected.disaster._id)
                        .map((r) => (
                          <option value={r._id} key={r._id}>
                            {r.organization.name}
                          </option>
                        ))}
                    </Select>
                  </label>
                )}
              </>
            ) : (
              <Link to="/operations">
                <MapPin size={17} />
                Operations <ChevronRight size={14} />
              </Link>
            )}
          </div>
        )}
        <div className="tools">
          <Badge tone={isOnline ? 'teal' : 'amber'}>
            {isOnline ? <Wifi size={16} /> : <WifiOff size={16} />} {isOnline ? 'Online' : 'Offline'}
          </Badge>
          <Theme />
          <Button variant="icon" aria-label="Notifications" onClick={() => setPanel('notifications')}>
            <Bell size={20} />
          </Button>
          <Button variant="profile" aria-label="Menu" onClick={() => setPanel('profile')}>
            <span className="avatar">{user.name?.slice(0, 1)}</span>
            <span>{user.name}</span>
            <ChevronDown size={15} />
          </Button>
        </div>
      </header>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <ChevronRight size={14} />
        <span aria-current="page">{label}</span>
      </nav>
      {panel === 'navigation' && (
        <Modal drawer title="Navigation" close={close}>
          <Navigation close={close} />
        </Modal>
      )}
      {panel === 'profile' && (
        <Modal title="Your profile" close={close}>
          <div className="profile-links">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
            <Link to="/account" onClick={close}>
              <UserRound size={18} />
              My account
            </Link>
            <Button variant="secondary" onClick={signOut}>
              <LogOut size={17} />
              Sign out
            </Button>
          </div>
        </Modal>
      )}
      {panel === 'notifications' && (
        <Modal title="Notifications" drawer close={close}>
          {!isOnline && <p>You're offline. Reconnect to check server records.</p>}
          {notices.isLoading ? (
            <p>Checking this device…</p>
          ) : notices.isError ? (
            <p>Device queue unavailable.</p>
          ) : (
            <>
              {notices.data.legacy > 0 && <p>{notices.data.legacy} field records awaiting sync.</p>}
              {notices.data.scoped > 0 && (
                <p>
                  {notices.data.scoped} unsent records for {selected?.organization.name}.
                </p>
              )}
              {!notices.data.legacy && !notices.data.scoped && (
                <p>No pending sync notifications for this view.</p>
              )}
            </>
          )}
          {contexts.isError && <p>Response memberships could not be loaded.</p>}
        </Modal>
      )}
    </>
  );
}
