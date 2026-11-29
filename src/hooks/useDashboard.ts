import { useQuery } from '@tanstack/react-query';
import { getDashboardStats } from '../services/dashboard.service';
import type { DashboardStats } from '../types/dashboard';

export const DASHBOARD_QUERY_KEY = ['dashboard-stats'] as const;

/**
 * Hook truy vấn dữ liệu thống kê tổng quan Dashboard.
 */
export function useDashboard() {
  return useQuery<DashboardStats>({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: () => getDashboardStats(),
  });
}
