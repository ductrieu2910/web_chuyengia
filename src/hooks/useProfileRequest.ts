import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { getExpertById } from '../services/expert.service';
import {
  approveChangeRequest,
  cancelChangeRequest,
  getChangeRequest,
  getChangeRequests,
  getChangeRequestsByExpert,
  getMyChangeRequests,
  getPendingRequestByExpert,
  getPendingRequestCount,
  rejectChangeRequest,
  requestSupplement,
  submitChangeRequest,
  submitCodeApprovalRequest,
} from '../services/profileRequest.service';
import type { Expert, ExpertCodeItem } from '../types/expert';
import type {
  GetChangeRequestsParams,
  GetChangeRequestsResponse,
  ProfileChangeRequest,
  ProfileChangeRequestDetail,
} from '../types/profileRequest';

export const PROFILE_REQUESTS_QUERY_KEY = ['my-change-requests'] as const;
export const PENDING_REQUEST_QUERY_KEY = ['pending-profile-request'] as const;
export const MY_PROFILE_QUERY_KEY = ['my-profile'] as const;

export const ADMIN_CHANGE_REQUESTS_KEY = ['admin-change-requests'] as const;
export const CHANGE_REQUEST_DETAIL_KEY = ['change-request-detail'] as const;
export const PENDING_REQUESTS_COUNT_KEY = ['pending-requests-count'] as const;
export const EXPERT_CHANGE_REQUESTS_KEY = ['expert-change-requests'] as const;

/**
 * Hook truy vấn hồ sơ của chuyên gia đang đăng nhập và yêu cầu cập nhật đang chờ duyệt (nếu có)
 */
export function useMyProfile() {
  const { user } = useAuth();
  const expertId = user?.expertId;

  // Truy vấn dữ liệu chuyên gia
  const profileQuery = useQuery<Expert>({
    queryKey: [...MY_PROFILE_QUERY_KEY, expertId],
    queryFn: () => getExpertById(expertId!),
    enabled: Boolean(expertId),
  });

  // Truy vấn yêu cầu pending hiện tại
  const pendingQuery = useQuery<ProfileChangeRequest | null>({
    queryKey: [...PENDING_REQUEST_QUERY_KEY, expertId],
    queryFn: () => getPendingRequestByExpert(expertId!),
    enabled: Boolean(expertId),
  });

  return {
    expert: profileQuery.data,
    profile: profileQuery.data,
    isLoading: profileQuery.isLoading,
    isError: profileQuery.isError,
    error: profileQuery.error,
    refetch: profileQuery.refetch,

    pendingRequest: pendingQuery.data,
    isLoadingPending: pendingQuery.isLoading,
    hasPendingRequest: Boolean(pendingQuery.data),
    refetchPending: pendingQuery.refetch,
  };
}

/**
 * Hook truy vấn lịch sử các yêu cầu thay đổi hồ sơ của chuyên gia
 */
export function useMyChangeRequests() {
  const { user } = useAuth();
  const isUser = Boolean(user && user.role === 'user');

  return useQuery<ProfileChangeRequest[]>({
    queryKey: PROFILE_REQUESTS_QUERY_KEY,
    queryFn: () => getMyChangeRequests(),
    enabled: isUser,
  });
}

/**
 * Hook mutation gửi yêu cầu thay đổi hồ sơ cá nhân (Dành cho User)
 */
export function useSubmitChangeRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      expertId,
      newData,
      note,
    }: {
      expertId: string;
      newData: Partial<Expert>;
      note?: string;
    }) => submitChangeRequest(expertId, newData, note),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, variables.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, variables.expertId],
      });
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
      queryClient.invalidateQueries({ queryKey: EXPERT_CHANGE_REQUESTS_KEY });
    },
  });
}

/**
 * Hook mutation hủy yêu cầu thay đổi hồ sơ đang ở trạng thái 'pending' (Dành cho User)
 */
export function useCancelChangeRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) => cancelChangeRequest(requestId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, data.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, data.expertId],
      });
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
      queryClient.invalidateQueries({ queryKey: EXPERT_CHANGE_REQUESTS_KEY });
    },
  });
}

/**
 * Hook truy vấn danh sách yêu cầu thay đổi hồ sơ (Dành cho Admin/Superadmin)
 */
export function useChangeRequests(params?: GetChangeRequestsParams) {
  return useQuery<GetChangeRequestsResponse>({
    queryKey: [...ADMIN_CHANGE_REQUESTS_KEY, params],
    queryFn: () => getChangeRequests(params),
  });
}

/**
 * Hook truy vấn chi tiết một yêu cầu thay đổi hồ sơ kèm expert và conflicts (Dành cho Admin/Superadmin)
 */
export function useChangeRequest(id?: string) {
  return useQuery<ProfileChangeRequestDetail>({
    queryKey: [...CHANGE_REQUEST_DETAIL_KEY, id],
    queryFn: () => getChangeRequest(id!),
    enabled: Boolean(id),
  });
}

/**
 * Hook lấy số lượng yêu cầu đang chờ duyệt ('pending') dùng cho Badge ở menu
 */
export function usePendingRequestCount() {
  const { user } = useAuth();
  const isAdminOrSuper = Boolean(user && (user.role === 'admin' || user.role === 'superadmin'));

  return useQuery<number>({
    queryKey: PENDING_REQUESTS_COUNT_KEY,
    queryFn: () => getPendingRequestCount(),
    enabled: isAdminOrSuper,
  });
}

/**
 * Hook truy vấn yêu cầu đang chờ duyệt của một chuyên gia cụ thể
 */
export function usePendingRequestByExpert(expertId?: string) {
  return useQuery<ProfileChangeRequest | null>({
    queryKey: [...PENDING_REQUEST_QUERY_KEY, expertId],
    queryFn: () => getPendingRequestByExpert(expertId!),
    enabled: Boolean(expertId),
  });
}

/**
 * Hook truy vấn toàn bộ lịch sử yêu cầu của một chuyên gia (Dành cho Admin/Superadmin)
 */
export function useExpertChangeRequests(expertId?: string) {
  const { user } = useAuth();
  const isAdminOrSuper = Boolean(user && (user.role === 'admin' || user.role === 'superadmin'));

  return useQuery<ProfileChangeRequest[]>({
    queryKey: [...EXPERT_CHANGE_REQUESTS_KEY, expertId],
    queryFn: () => getChangeRequestsByExpert(expertId!),
    enabled: Boolean(expertId && isAdminOrSuper),
  });
}

/**
 * Hook mutation phê duyệt yêu cầu thay đổi hồ sơ (Dành cho Admin/Superadmin)
 * Invalidate: danh sách request, request chi tiết, expert, pending count.
 */
export function useApproveChangeRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      reviewNote,
    }: {
      requestId: string;
      reviewNote?: string;
    }) => approveChangeRequest(requestId, reviewNote),
    onSuccess: (updatedRequest) => {
      // 1. Invalidate danh sách request (admin & user)
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });

      // 2. Invalidate chi tiết request
      queryClient.invalidateQueries({
        queryKey: [...CHANGE_REQUEST_DETAIL_KEY, updatedRequest.id],
      });

      // 3. Invalidate số lượng pending
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });

      // 4. Invalidate thông tin chuyên gia
      queryClient.invalidateQueries({ queryKey: ['experts'] });
      queryClient.invalidateQueries({ queryKey: ['expert', updatedRequest.expertId] });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({ queryKey: EXPERT_CHANGE_REQUESTS_KEY });
    },
  });
}

/**
 * Hook mutation từ chối yêu cầu thay đổi hồ sơ (Dành cho Admin/Superadmin)
 * Invalidate: danh sách request, request chi tiết, expert, pending count.
 */
export function useRejectChangeRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      reason,
    }: {
      requestId: string;
      reason: string;
    }) => rejectChangeRequest(requestId, reason),
    onSuccess: (updatedRequest) => {
      // 1. Invalidate danh sách request (admin & user)
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });

      // 2. Invalidate chi tiết request
      queryClient.invalidateQueries({
        queryKey: [...CHANGE_REQUEST_DETAIL_KEY, updatedRequest.id],
      });

      // 3. Invalidate số lượng pending
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });

      // 4. Invalidate thông tin chuyên gia
      queryClient.invalidateQueries({ queryKey: ['experts'] });
      queryClient.invalidateQueries({ queryKey: ['expert', updatedRequest.expertId] });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({ queryKey: EXPERT_CHANGE_REQUESTS_KEY });
    },
  });
}

/**
 * Hook mutation yêu cầu bổ sung thông tin (Dành cho Admin/Superadmin)
 */
export function useRequestSupplement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      supplementNote,
    }: {
      requestId: string;
      supplementNote: string;
    }) => requestSupplement(requestId, supplementNote),
    onSuccess: (updatedRequest) => {
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: [...CHANGE_REQUEST_DETAIL_KEY, updatedRequest.id],
      });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
      queryClient.invalidateQueries({ queryKey: ['experts'] });
      queryClient.invalidateQueries({ queryKey: ['expert', updatedRequest.expertId] });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, updatedRequest.expertId],
      });
      queryClient.invalidateQueries({ queryKey: EXPERT_CHANGE_REQUESTS_KEY });
    },
  });
}

/**
 * Hook mutation gửi yêu cầu phê duyệt Bảng code (Dành cho User)
 */
export function useSubmitCodeApprovalRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      expertId,
      codeRows,
      note,
    }: {
      expertId: string;
      codeRows: ExpertCodeItem[];
      note?: string;
    }) => submitCodeApprovalRequest(expertId, codeRows, note),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: PROFILE_REQUESTS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: [...PENDING_REQUEST_QUERY_KEY, variables.expertId],
      });
      queryClient.invalidateQueries({
        queryKey: [...MY_PROFILE_QUERY_KEY, variables.expertId],
      });
      queryClient.invalidateQueries({ queryKey: ['expert', variables.expertId] });
      queryClient.invalidateQueries({ queryKey: ADMIN_CHANGE_REQUESTS_KEY });
      queryClient.invalidateQueries({ queryKey: PENDING_REQUESTS_COUNT_KEY });
    },
  });
}

