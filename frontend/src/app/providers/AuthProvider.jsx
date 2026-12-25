import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getStoredAuth, storeAuth, clearAuth } from '@/lib/auth';
import { useConnectivity } from '@/hooks/useConnectivity';
import { syncOfflineData } from '@/offline/indexedDB';
import { AuthContext } from './authContext';

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(getStoredAuth);
  const client = useQueryClient();
  const isOnline = useConnectivity();
  const { user, token } = session || {};
  const isAuthenticated = Boolean(user && token);

  useEffect(() => {
    if (!isOnline || !isAuthenticated || user.role === 'donor') return;
    const sync = () => syncOfflineData().catch(() => {}); // Transport failures keep the device queue.
    sync();
    const timer = setInterval(sync, 60000);
    return () => clearInterval(timer);
  }, [isOnline, isAuthenticated, user]);

  useEffect(() => {
    const refresh = (event) => {
      if (event.key !== 'auth' && event.key !== null) return;
      client.clear();
      setSession(getStoredAuth());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [client]);

  function login(user, token) {
    client.clear();
    storeAuth(user, token);
    setSession({ user, token });
  }
  function logout() {
    client.clear();
    clearAuth();
    setSession(null);
  }
  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, isOnline, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
