import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/providers/authContext';
import Navbar from '@/components/layouts/Navbar';
import Brand from '@/components/layouts/Brand';
import { Theme } from '@/components/ui/Kit';
import { ArrowRight, Truck } from 'lucide-react';
function PublicHeader() {
  const { pathname } = useLocation();
  return (
    <header className="public-head">
      <div className="wrap">
        <Brand />
        <nav aria-label="Main">
          <Link className={pathname === '/' ? 'current' : ''} to="/">
            Overview
          </Link>
          <a href="/#process">How it works</a>
          <Link className={pathname.startsWith('/track') ? 'current' : ''} to="/track">
            <Truck size={17} />
            Track delivery
          </Link>
        </nav>
        <div className="tools">
          <Theme />
          {pathname !== '/login' && (
            <Link className="action primary" to="/login">
              Sign in <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
export default function AppLayout({ children }) {
  const { isAuthenticated, isOnline } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, toggle] = useState(localStorage.getItem('rail') === 'compact');
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className={isAuthenticated ? 'workspace' + (collapsed ? ' compact' : '') : 'guest'}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      {isAuthenticated ? (
        <Navbar
          collapsed={collapsed}
          collapse={() => {
            localStorage.setItem('rail', collapsed ? 'full' : 'compact');
            toggle(!collapsed);
          }}
        />
      ) : (
        <PublicHeader />
      )}
      <main id="main" tabIndex={-1} className={'page-' + (pathname.split('/')[1] || 'home')}>
        {!isOnline && (
          <p role="status" className="disconnected">
            You’re offline. Unsent records stay on this device.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
