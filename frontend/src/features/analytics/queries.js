import { useQuery } from '@tanstack/react-query';
import { analyticsAPI } from '@/services/api';

export function usePublicStats() {
  return useQuery({ queryKey: ['public-stats'], queryFn: ({ signal }) => analyticsAPI.publicStats(signal) });
}

export function useDashboard(user) {
  return useQuery({
    queryKey: ['dashboard', user._id || user.id, user.role],
    queryFn: analyticsAPI.dashboard
  });
}
