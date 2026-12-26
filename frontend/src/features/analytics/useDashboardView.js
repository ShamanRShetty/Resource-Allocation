import { useState, useEffect } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { useDashboard } from './queries';

import { getSyncQueueStatus } from '@/offline/indexedDB';

export function useDashboardView() {
  const { user, isOnline } = useAuth();

  // Data state
  const [syncStatus, setSyncStatus] = useState(null);
  const { data, isError, isFetching: loading, refetch: loadDashboardData } = useDashboard(user);
  const { stats, aidStats, inventory } = isError ? {} : data || {};
  const error = isError ? 'Failed to load dashboard data' : null;

  useEffect(() => {
    loadSyncStatus();
  }, []);
  const loadSyncStatus = async () => {
    try {
      const status = await getSyncQueueStatus();
      setSyncStatus(status);
    } catch (err) {
      console.error('Error loading sync status:', err);
    }
  };

  return {
    user,
    isOnline,
    syncStatus,
    loading,
    loadDashboardData,
    stats,
    aidStats,
    inventory,
    error,
    loadSyncStatus
  };
}
