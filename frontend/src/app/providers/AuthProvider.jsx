import { toast } from '@/components/ui/feed_back';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getStoredAuth, storeAuth, clearAuth, expiresAt } from '@/lib/auth';
import { useConnectivity } from '@/hooks/useConnectivity';
import { authAPI } from '@/services/api';
import { syncOfflineData } from '@/offline/indexedDB';
import { AuthContext } from './authContext';

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(getStoredAuth);
  const client = useQueryClient();
  const isOnline = useConnectivity();
  const { user, token } = session || {};
  const isAuthenticated = Boolean(user && token);

  useEffect(() => {
    if (!isOnline || !isAuthenticated || user.role === 'donor' || user.scopedOnly) return;
    const sync = () => syncOfflineData().catch(() => {}); // Transport failures keep the device queue.
    sync();
    const timer = setInterval(sync, 60000);
    return () => clearInterval(timer);
  }, [isOnline, isAuthenticated, user]);

  useEffect(() => {
    const refresh = (event) => {
      if (event.key !== 'signed-out' || event.newValue !== String(user?.id)) return;
      clearAuth();
      client.clear();
      setSession(getStoredAuth());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [client, user]);
  useEffect(() => {
    if (!token) return;
    const expire = () => {
      if (getStoredAuth()?.token !== token || expiresAt(token) > Date.now()) return;
      clearAuth();
      client.clear();
      setSession(null);
      window.location.replace('/login?expired=1');
    };
    const timer = setTimeout(expire, Math.max(0, expiresAt(token) - Date.now() + 50));
    window.addEventListener('pageshow', expire);
    document.addEventListener('visibilitychange', expire);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pageshow', expire);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [token, client]);

  function login(user, token) {
    client.clear();
    storeAuth(user, token);
    setSession({ user, token });
  }
  function logout(alreadyRevoked = false) {
    localStorage.setItem('signed-out', String(user.id));
    localStorage.removeItem('signed-out');
    if (isOnline && !alreadyRevoked)
      authAPI
        .logout(token)
        .catch(() => toast('Local sign-out complete. Server revocation could not be confirmed.'));
    client.clear();
    clearAuth();
    setSession(null);
  }
  return (
    <AuthContext.Provider
      key={user?.id || 'guest'}
      value={{ user, token, isAuthenticated, isOnline, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
