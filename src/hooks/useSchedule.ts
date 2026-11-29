import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelExpertInvitation,
  createSchedule,
  deleteSchedule,
  getSchedule,
  getSchedules,
  inviteExpertToSchedule,
  reinviteExpert,
  removeExpertFromSchedule,
  respondToScheduleInvitation,
  updateSchedule,
} from '../services/schedule.service';
import type { CreateScheduleDTO, ScheduleItem, UpdateScheduleDTO } from '../types/schedule';

export const SCHEDULES_QUERY_KEY = ['schedules'] as const;
export const SCHEDULE_DETAIL_QUERY_KEY = ['schedule-detail'] as const;

export function useSchedules(params?: {
  status?: string;
  keyword?: string;
  expertId?: string;
  isOpenOnly?: boolean;
  invitationsOnly?: boolean;
}) {
  return useQuery<ScheduleItem[]>({
    queryKey: [...SCHEDULES_QUERY_KEY, params],
    queryFn: () => getSchedules(params),
  });
}

export function useSchedule(id?: string) {
  return useQuery<ScheduleItem>({
    queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, id],
    queryFn: () => getSchedule(id!),
    enabled: Boolean(id),
  });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateScheduleDTO) => createSchedule(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateScheduleDTO }) =>
      updateSchedule(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
    },
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSchedule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
    },
  });
}

export function useRemoveExpertFromSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, expertId }: { scheduleId: string; expertId: string }) =>
      removeExpertFromSchedule(scheduleId, expertId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
    },
  });
}

export function useInviteExpert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      scheduleId,
      expertId,
      roleOrCode,
    }: {
      scheduleId: string;
      expertId: string;
      roleOrCode?: string;
    }) => inviteExpertToSchedule(scheduleId, expertId, roleOrCode),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useCancelInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, expertId }: { scheduleId: string; expertId: string }) =>
      cancelExpertInvitation(scheduleId, expertId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
    },
  });
}

export function useReinviteExpert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, expertId }: { scheduleId: string; expertId: string }) =>
      reinviteExpert(scheduleId, expertId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useRespondToInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      scheduleId,
      expertId,
      accept,
      declineReason,
    }: {
      scheduleId: string;
      expertId: string;
      accept: boolean;
      declineReason?: string;
    }) => respondToScheduleInvitation(scheduleId, expertId, accept, declineReason),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...SCHEDULE_DETAIL_QUERY_KEY, data.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useOpenSchedules() {
  return useQuery<ScheduleItem[]>({
    queryKey: [...SCHEDULES_QUERY_KEY, { isOpenOnly: true }],
    queryFn: () => getSchedules({ isOpenOnly: true }),
  });
}

export function useMyAssignedSchedules() {
  const allSchedulesQuery = useSchedules();
  const rawUser = localStorage.getItem('__mock_current_user__');
  let expertId: string | undefined;
  if (rawUser) {
    try {
      expertId = JSON.parse(rawUser)?.expertId;
    } catch {
      // ignore
    }
  }

  const filteredData = (allSchedulesQuery.data || []).filter(
    (s) =>
      expertId &&
      s.assignedExperts.some((e) => e.expertId === expertId && e.status === 'accepted'),
  );

  return {
    ...allSchedulesQuery,
    data: filteredData,
  };
}

export function useMyInvitations() {
  const allSchedulesQuery = useSchedules();
  const rawUser = localStorage.getItem('__mock_current_user__');
  let expertId: string | undefined;
  if (rawUser) {
    try {
      expertId = JSON.parse(rawUser)?.expertId;
    } catch {
      // ignore
    }
  }

  const invitations = (allSchedulesQuery.data || []).filter(
    (s) =>
      expertId &&
      s.assignedExperts.some((e) => e.expertId === expertId && e.status === 'pending'),
  );

  return {
    ...allSchedulesQuery,
    data: invitations,
  };
}

export function useScheduleMutations() {
  const createMutation = useCreateSchedule();
  const updateMutation = useUpdateSchedule();
  const deleteMutation = useDeleteSchedule();
  const inviteMutation = useInviteExpert();
  const cancelInviteMutation = useCancelInvitation();
  const reinviteMutation = useReinviteExpert();
  const respondMutation = useRespondToInvitation();

  return {
    createSchedule: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateSchedule: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteSchedule: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    inviteExpert: inviteMutation.mutateAsync,
    isInviting: inviteMutation.isPending,
    cancelInvitation: cancelInviteMutation.mutateAsync,
    isCancellingInvitation: cancelInviteMutation.isPending,
    reinviteExpert: reinviteMutation.mutateAsync,
    isReinviting: reinviteMutation.isPending,
    respondToInvitation: respondMutation.mutateAsync,
    isResponding: respondMutation.isPending,
  };
}
