import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUser,
  deleteUser,
  getUser,
  getUserByExpert,
  getUsers,
  lockUser,
  resetPassword,
  resetUsers,
  unlockUser,
  updateUser,
} from '../services/user.service';
import type {
  AuthUser,
  CreateUserDTO,
  GetUsersParams,
  GetUsersResponse,
  UpdateUserDTO,
} from '../types/auth';

export const USERS_QUERY_KEY = ['users'] as const;

export function useUsers(params?: GetUsersParams) {
  return useQuery<GetUsersResponse>({
    queryKey: [...USERS_QUERY_KEY, params],
    queryFn: () => getUsers(params ?? {}),
  });
}

export function useUser(id?: string) {
  return useQuery<AuthUser>({
    queryKey: [...USERS_QUERY_KEY, id],
    queryFn: () => getUser(id!),
    enabled: Boolean(id),
  });
}

export function useUserByExpert(expertId?: string) {
  return useQuery<AuthUser | null>({
    queryKey: [...USERS_QUERY_KEY, 'by-expert', expertId],
    queryFn: () => getUserByExpert(expertId!),
    enabled: Boolean(expertId),
  });
}

export function useUserMutations() {
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (dto: CreateUserDTO) => createUser(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateUserDTO }) => updateUser(id, dto),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...USERS_QUERY_KEY, variables.id] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    },
  });

  const lockMutation = useMutation({
    mutationFn: (id: string) => lockUser(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...USERS_QUERY_KEY, id] });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (id: string) => unlockUser(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...USERS_QUERY_KEY, id] });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword?: string }) =>
      resetPassword(id, newPassword),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [...USERS_QUERY_KEY, variables.id] });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => resetUsers(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    },
  });

  return {
    createUser: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    createError: createMutation.error,

    updateUser: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error,

    deleteUser: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    deleteError: deleteMutation.error,

    lockUser: lockMutation.mutateAsync,
    isLocking: lockMutation.isPending,

    unlockUser: unlockMutation.mutateAsync,
    isUnlocking: unlockMutation.isPending,

    resetPassword: resetPasswordMutation.mutateAsync,
    isResettingPassword: resetPasswordMutation.isPending,

    resetUsers: resetMutation.mutateAsync,
    isResetting: resetMutation.isPending,
  };
}
