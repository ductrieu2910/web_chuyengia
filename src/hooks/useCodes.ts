import { useQuery } from '@tanstack/react-query';
import { getActiveCodes, getCode, getCodes, getCodeTree, searchCodes } from '../services/code.service';
import type { CodeSearchParams, CodeTreeNode, ExpertCode } from '../types/code';

export const CODES_QUERY_KEY = ['codes'] as const;

/**
 * Hook truy vấn danh sách mã phân ngành nghề ExpertCode (hỗ trợ tìm kiếm theo params).
 */
export function useCodes(params?: CodeSearchParams) {
  return useQuery<ExpertCode[]>({
    queryKey: [...CODES_QUERY_KEY, params],
    queryFn: () => (params ? searchCodes(params) : getCodes()),
  });
}

/**
 * Hook truy vấn danh sách mã ngành nghề ĐANG HOẠT ĐỘNG (Active) phục vụ chọn mới.
 * Giữ lại các mã trong currentSelectedCodes nếu bản ghi cũ đã chọn.
 */
export function useActiveCodes(params?: CodeSearchParams, currentSelectedCodes?: string[]) {
  return useQuery<ExpertCode[]>({
    queryKey: [...CODES_QUERY_KEY, 'active', params, currentSelectedCodes],
    queryFn: () => getActiveCodes(params, currentSelectedCodes),
  });
}

/**
 * Hook truy vấn cây phân cấp danh mục mã chuẩn ngành nghề.
 */
export function useCodeTree(activeOnly = true) {
  return useQuery<CodeTreeNode[]>({
    queryKey: [...CODES_QUERY_KEY, 'tree', activeOnly],
    queryFn: () => getCodeTree(activeOnly),
  });
}

/**
 * Hook truy vấn chi tiết một mã ngành theo classCode.
 */
export function useCode(classCode?: string) {
  return useQuery<ExpertCode | undefined>({
    queryKey: [...CODES_QUERY_KEY, 'detail', classCode],
    queryFn: () => getCode(classCode!),
    enabled: Boolean(classCode),
  });
}
