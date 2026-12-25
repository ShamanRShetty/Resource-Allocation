import { useState, useEffect } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { useDashboard } from './queries';
import { authAPI } from '@/services/api';
import { getSyncQueueStatus } from '@/offline/indexedDB';

export function useDashboardView() {
  const { user, isOnline } = useAuth();

  // Data state
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [staffMessage, setStaffMessage] = useState('');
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

  const createStaff = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setCreatingAccount(true);
    setStaffMessage('');
    try {
      await authAPI.createStaff(Object.fromEntries(new FormData(form)));
      form.reset();
      setStaffMessage('Account created');
    } catch (error) {
      setStaffMessage(error.response?.data.message || 'Account creation failed');
    } finally {
      setCreatingAccount(false);
    }
  };

  return {
    user,
    isOnline,
    creatingAccount,
    staffMessage,
    syncStatus,
    loading,
    loadDashboardData,
    stats,
    aidStats,
    inventory,
    error,
    loadSyncStatus,
    createStaff
  };
}
