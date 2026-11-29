import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyForSchedule,
  approveApplication,
  batchApproveApplications,
  cancelApplication,
  getTeachingApplication,
  getTeachingApplications,
  rejectApplication,
} from '../services/teachingApplication.service';
import type {
  CreateTeachingApplicationDTO,
  TeachingApplication,
} from '../types/teachingApplication';
import { SCHEDULES_QUERY_KEY } from './useSchedule';

export const TEACHING_APPLICATIONS_QUERY_KEY = ['teaching-applications'] as const;
export const TEACHING_APPLICATION_DETAIL_KEY = ['teaching-application-detail'] as const;

export function useTeachingApplications(params?: {
  scheduleId?: string;
  status?: string;
  expertId?: string;
  keyword?: string;
}) {
  return useQuery<TeachingApplication[]>({
    queryKey: [...TEACHING_APPLICATIONS_QUERY_KEY, params],
    queryFn: () => getTeachingApplications(params),
  });
}

export function useTeachingApplication(id?: string) {
  return useQuery<TeachingApplication>({
    queryKey: [...TEACHING_APPLICATION_DETAIL_KEY, id],
    queryFn: () => getTeachingApplication(id!),
    enabled: Boolean(id),
  });
}

export function useApplySchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateTeachingApplicationDTO) => applyForSchedule(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEACHING_APPLICATIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useApproveApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveApplication(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: TEACHING_APPLICATIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...TEACHING_APPLICATION_DETAIL_KEY, data.id] });
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useRejectApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectApplication(id, reason),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: TEACHING_APPLICATIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...TEACHING_APPLICATION_DETAIL_KEY, data.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useBatchApproveApplications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => batchApproveApplications(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEACHING_APPLICATIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useCancelApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelApplication(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEACHING_APPLICATIONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULES_QUERY_KEY });
    },
  });
}

export const useSubmitTeachingApplication = useApplySchedule;
export const useCancelTeachingApplication = useCancelApplication;

export function useMyTeachingApplications() {
  const allAppsQuery = useTeachingApplications();
  const rawUser = localStorage.getItem('__mock_current_user__');
  let expertId: string | undefined;
  if (rawUser) {
    try {
      expertId = JSON.parse(rawUser)?.expertId;
    } catch {
      // ignore
    }
  }

  const filteredData = (allAppsQuery.data || []).filter((a) => expertId && a.expertId === expertId);

  return {
    ...allAppsQuery,
    data: filteredData,
  };
}
