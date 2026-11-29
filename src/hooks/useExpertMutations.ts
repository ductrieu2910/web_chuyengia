import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  approveExpert,
  bulkApprove,
  bulkDelete,
  bulkSuspend,
  createExpert,
  deleteExpert,
  rejectExpert,
  suspendExpert,
  updateExpert,
} from '../services/expert.service';
import type { CreateExpertDTO, UpdateExpertDTO } from '../types/expert';
import { DASHBOARD_QUERY_KEY } from './useDashboard';
import { EXPERT_QUERY_KEY } from './useExpert';
import { EXPERTS_QUERY_KEY } from './useExperts';

/**
 * Hook tập hợp tất cả các mutations liên quan đến Chuyên gia.
 * Tự động vô hiệu hóa (invalidate) các query liên quan: danh sách chuyên gia, chi tiết và dashboard stats.
 */
export function useExpertMutations() {
  const queryClient = useQueryClient();

  // Helper invalidate danh sách và dashboard
  const invalidateListsAndStats = () => {
    queryClient.invalidateQueries({ queryKey: EXPERTS_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
  };

  // Helper invalidate 1 chuyên gia cụ thể
  const invalidateExpertDetail = (id: string) => {
    queryClient.invalidateQueries({ queryKey: [...EXPERT_QUERY_KEY, id] });
  };

  // 1. Tạo mới chuyên gia
  const createMutation = useMutation({
    mutationFn: (payload: CreateExpertDTO) => createExpert(payload),
    onSuccess: (newExpert) => {
      invalidateListsAndStats();
      invalidateExpertDetail(newExpert.id);
    },
  });

  // 2. Cập nhật thông tin chuyên gia
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateExpertDTO }) => updateExpert(id, data),
    onSuccess: (updatedExpert) => {
      invalidateListsAndStats();
      invalidateExpertDetail(updatedExpert.id);
    },
  });

  // 3. Xóa một chuyên gia
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteExpert(id),
    onSuccess: (_, id) => {
      invalidateListsAndStats();
      queryClient.removeQueries({ queryKey: [...EXPERT_QUERY_KEY, id] });
    },
  });

  // 4. Phê duyệt chuyên gia
  const approveMutation = useMutation({
    mutationFn: (id: string) => approveExpert(id),
    onSuccess: (updatedExpert) => {
      invalidateListsAndStats();
      invalidateExpertDetail(updatedExpert.id);
    },
  });

  // 5. Từ chối chuyên gia với lý do
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectExpert(id, reason),
    onSuccess: (updatedExpert) => {
      invalidateListsAndStats();
      invalidateExpertDetail(updatedExpert.id);
    },
  });

  // 6. Tạm đình chỉ chuyên gia với lý do
  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => suspendExpert(id, reason),
    onSuccess: (updatedExpert) => {
      invalidateListsAndStats();
      invalidateExpertDetail(updatedExpert.id);
    },
  });

  // 7. Phê duyệt hàng loạt
  const bulkApproveMutation = useMutation({
    mutationFn: (ids: string[]) => bulkApprove(ids),
    onSuccess: (updatedExperts) => {
      invalidateListsAndStats();
      updatedExperts.forEach((item) => invalidateExpertDetail(item.id));
    },
  });

  // 8. Tạm đình chỉ hàng loạt với lý do
  const bulkSuspendMutation = useMutation({
    mutationFn: ({ ids, reason }: { ids: string[]; reason: string }) => bulkSuspend(ids, reason),
    onSuccess: (updatedExperts) => {
      invalidateListsAndStats();
      updatedExperts.forEach((item) => invalidateExpertDetail(item.id));
    },
  });

  // 9. Xóa hàng loạt
  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => bulkDelete(ids),
    onSuccess: (_, ids) => {
      invalidateListsAndStats();
      ids.forEach((id) => {
        queryClient.removeQueries({ queryKey: [...EXPERT_QUERY_KEY, id] });
      });
    },
  });

  return {
    createExpert: createMutation,
    updateExpert: updateMutation,
    deleteExpert: deleteMutation,
    approveExpert: approveMutation,
    rejectExpert: rejectMutation,
    suspendExpert: suspendMutation,
    bulkApprove: bulkApproveMutation,
    bulkSuspend: bulkSuspendMutation,
    bulkDelete: bulkDeleteMutation,
  };
}
