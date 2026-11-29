import { useQuery } from '@tanstack/react-query';
import { getExperts, getExpertsByCode } from '../services/expert.service';
import type { Expert, GetExpertsParams, GetExpertsResponse } from '../types/expert';

export const EXPERTS_QUERY_KEY = ['experts'] as const;

/**
 * Hook truy vấn danh sách chuyên gia có lọc, tìm kiếm, sắp xếp và phân trang.
 */
export function useExperts(params?: GetExpertsParams) {
  return useQuery<GetExpertsResponse>({
    queryKey: [...EXPERTS_QUERY_KEY, params],
    queryFn: () => getExperts(params ?? {}),
  });
}

/**
 * Hook truy vấn danh sách chuyên gia theo mã ngành nghề (classCode).
 */
export function useExpertsByCode(classCode?: string) {
  return useQuery<Expert[]>({
    queryKey: [...EXPERTS_QUERY_KEY, 'by-code', classCode],
    queryFn: () => getExpertsByCode(classCode!),
    enabled: Boolean(classCode),
  });
}
