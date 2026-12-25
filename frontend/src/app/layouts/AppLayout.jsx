import { useAuth } from '@/app/providers/authContext';
import Navbar from '@/components/layouts/Navbar';
import OfflineBanner from '@/components/layouts/OfflineBanner';

export default function AppLayout({ children }) {
  const { isAuthenticated, isOnline } = useAuth();
  return (
    <div className="min-h-screen">
      {!isOnline && <OfflineBanner />}
      {isAuthenticated && <Navbar />}
      <main className={`${isAuthenticated ? 'pt-16' : ''} ${!isOnline ? 'pb-24' : ''}`}>{children}</main>
    </div>
  );
}
