import { lazy, type ComponentType } from 'react';
import type { Role } from '@/types/session';

type Destination = {
  path: string;
  label?: string;
  roles?: Role[];
  page: ComponentType;
};
const staff: Role[] = ['field_worker', 'ngo', 'admin'];
const managers: Role[] = ['ngo', 'admin'];
const tracking = lazy(() => import('@/features/logistics/LiveTracking'));

export const routes: Destination[] = [
  { path: '/operations', label: 'Operations', roles: staff, page: lazy(() => import('@/features/operations/Operations')) },
  { path: '/', page: lazy(() => import('@/features/analytics/Home')) },
  { path: '/login', page: lazy(() => import('@/features/authentication/Login')) },
  {
    path: '/dashboard',
    label: 'Dashboard',
    roles: staff,
    page: lazy(() => import('@/features/analytics/Dashboard'))
  },
  {
    path: '/register',
    label: 'Register',
    roles: staff,
    page: lazy(() => import('@/features/households/Register'))
  },
  {
    path: '/aid-distribution',
    label: 'Distribution',
    roles: staff,
    page: lazy(() => import('@/features/distribution/AidDistribution'))
  },
  {
    path: '/priority-dashboard',
    label: 'Priority',
    roles: staff,
    page: lazy(() => import('@/features/allocation/PriorityDashboard'))
  },
  {
    path: '/recovery',
    label: 'Recovery',
    roles: staff,
    page: lazy(() => import('@/features/recovery/Recovery'))
  },
  {
    path: '/field-worker',
    label: 'Field assessment',
    roles: staff,
    page: lazy(() => import('@/features/households/FieldWorker'))
  },
  {
    path: '/logistics',
    label: 'Logistics',
    roles: managers,
    page: lazy(() => import('@/features/logistics/Logistics'))
  },
  {
    path: '/duplicate-reviews',
    label: 'Duplicate reviews',
    roles: managers,
    page: lazy(() => import('@/features/households/DuplicateReviews'))
  },
  {
    path: '/ledger',
    label: 'Audit ledger',
    roles: staff,
    page: lazy(() => import('@/features/audit/LedgerExplorer'))
  },
  {
    path: '/donor-portal',
    label: 'Donor portal',
    roles: ['donor', 'admin'],
    page: lazy(() => import('@/features/donations/DonorPortal'))
  },
  { path: '/track', label: 'Track delivery', page: tracking },
  { path: '/track/:trackingId', page: tracking }
];

export function canAccess(route: Destination, role: Role) {
  return !route.roles || route.roles.includes(role);
}
