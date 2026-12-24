import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut } from 'lucide-react';
import { useAuth } from '../utils/authContext';
import Brand from './Brand';

export default function Navbar() {
  const { user, logout, isOnline } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const staff = user.role !== 'donor';
  const supervisor = ['admin', 'ngo'].includes(user.role);
  const links = [
    ...(staff
      ? [
          ['dashboard', 'Dashboard'],
          ['register', 'Register'],
          ['aid-distribution', 'Distribution'],
          ['priority-dashboard', 'Priority'],
          ['recovery', 'Recovery'],
          ['field-worker', 'Field assessment']
        ]
      : []),
    ...(supervisor
      ? [
          ['logistics', 'Logistics'],
          ['duplicate-reviews', 'Duplicate reviews']
        ]
      : []),
    ...(staff ? [['ledger', 'Audit ledger']] : []),
    ...(['admin', 'donor'].includes(user.role) ? [['donor-portal', 'Donor portal']] : []),
    ['track', 'Track delivery']
  ];
  function link([path, label]) {
    return (
      <NavLink key={path} onClick={() => setOpen(false)} to={'/' + path}>
        {label}
      </NavLink>
    );
  }
  return (
    <header
      className="workspace-nav"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Brand />
      <nav className="wide-links">{links.slice(0, 5).map(link)}</nav>
      <span className="connection">{isOnline ? 'Online' : 'Offline'}</span>
      <button aria-expanded={open} aria-controls="account-menu" onClick={() => setOpen(!open)}>
        {open ? <X size={20} /> : <Menu size={20} />} Menu
      </button>
      {open && (
        <>
          <button aria-label="Close menu" className="dismiss-menu" onClick={() => setOpen(false)} />
          <nav id="account-menu" aria-label="All destinations">
            <strong>
              {user.name} · {user.role.replace('_', ' ')}
            </strong>
            {links.map(link)}
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </nav>
        </>
      )}
    </header>
  );
}
