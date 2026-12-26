import { Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/providers/authContext';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { LoadingState } from '@/components/ui/States';
import { routes, canAccess } from './routes';

function Destination({ route }) {
  const { user, isAuthenticated } = useAuth();
  const Page = route.page;
  if (route.roles && !isAuthenticated) return <Navigate to="/login" replace />;
  if ((route.path === '/login' && isAuthenticated) || !canAccess(route, user?.role, user?.scopedOnly)) {
    const home = user?.scopedOnly ? '/operations' : user?.role === 'donor' ? '/donor-portal' : '/dashboard';
    return <Navigate to={home === route.path ? '/' : home} replace />;
  }
  return <Page />;
}

export default function AppRoutes() {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<LoadingState>Loading ResilienceHub...</LoadingState>}>
        <Routes>
          {routes.map((route) => (
            <Route key={route.path} path={route.path} element={<Destination route={route} />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
