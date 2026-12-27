import Feedback from '@/components/ui/Feedback';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from '@/app/providers/AuthProvider';
import AppLayout from '@/app/layouts/AppLayout';
import AppRoutes from '@/app/router/AppRoutes';
import ErrorBoundary from '@/components/ui/ErrorBoundary';

// Only read-only server state belongs here. Durable field operations stay in IndexedDB.
const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      gcTime: 0,
      networkMode: 'always'
    }
  }
});

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={client}>
        <Feedback />
        <AuthProvider>
          <AppLayout>
            <AppRoutes />
          </AppLayout>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
