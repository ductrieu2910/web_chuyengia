import { useQuery } from '@tanstack/react-query';
import { getExpert } from '../services/expert.service';
import type { Expert } from '../types/expert';

export const EXPERT_QUERY_KEY = ['expert'] as const;

/**
 * Hook truy vấn thông tin chi tiết một chuyên gia theo ID.
 */
export function useExpert(id?: string) {
  return useQuery<Expert>({
    queryKey: [...EXPERT_QUERY_KEY, id],
    queryFn: () => getExpert(id!),
    enabled: Boolean(id),
  });
}
