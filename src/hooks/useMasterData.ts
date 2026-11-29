import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMasterDataItem,
  deleteMasterDataItem,
  exportMasterDataToExcel,
  getActiveMasterDataOptions,
  getLocalMasterDataStore,
  getMasterDataList,
  importMasterDataFromExcel,
  mergeMasterData,
  toggleMasterDataStatus,
  updateMasterDataItem,
} from '../services/masterData.service';
import type {
  CreateMasterDataItemDTO,
  GetMasterDataParams,
  MasterDataType,
  MergeMasterDataDTO,
  UpdateMasterDataItemDTO,
} from '../types/masterData';
import { MASTER_DATA_MODULES } from '../types/masterData';

export const MASTER_DATA_QUERY_KEY = 'master-data';

export function useMasterDataList(type: MasterDataType, params: GetMasterDataParams = {}) {
  return useQuery({
    queryKey: [MASTER_DATA_QUERY_KEY, type, params],
    queryFn: () => getMasterDataList(type, params),
  });
}

export function useActiveMasterDataOptions(type: MasterDataType, currentSelectedIds?: string[]) {
  return useQuery({
    queryKey: [MASTER_DATA_QUERY_KEY, 'options', type, currentSelectedIds],
    queryFn: () => getActiveMasterDataOptions(type, currentSelectedIds),
  });
}

export function useMasterDataCounts() {
  return useQuery({
    queryKey: [MASTER_DATA_QUERY_KEY, 'summary-counts'],
    queryFn: () => {
      const items = getLocalMasterDataStore();
      const counts = {} as Record<MasterDataType, { total: number; active: number; inactive: number }>;

      for (const mod of MASTER_DATA_MODULES) {
        const modItems = items.filter((i) => i.type === mod.type);
        counts[mod.type] = {
          total: modItems.length,
          active: modItems.length,
          inactive: 0,
        };
      }

      const totalItems = items.length;
      return { counts, totalItems };
    },
  });
}

export function useMasterDataMutations(type: MasterDataType) {
  const queryClient = useQueryClient();

  const invalidateQueries = () => {
    queryClient.invalidateQueries({ queryKey: [MASTER_DATA_QUERY_KEY] });
  };

  const createMutation = useMutation({
    mutationFn: (dto: CreateMasterDataItemDTO) => createMasterDataItem(dto),
    onSuccess: invalidateQueries,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateMasterDataItemDTO }) =>
      updateMasterDataItem(type, id, dto),
    onSuccess: invalidateQueries,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (id: string) => toggleMasterDataStatus(type, id),
    onSuccess: invalidateQueries,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteMasterDataItem(type, id),
    onSuccess: invalidateQueries,
  });

  const mergeMutation = useMutation({
    mutationFn: (dto: MergeMasterDataDTO) => mergeMasterData(dto),
    onSuccess: invalidateQueries,
  });

  const exportExcel = async () => {
    return exportMasterDataToExcel(type);
  };

  const importExcelMutation = useMutation({
    mutationFn: (file: File) => importMasterDataFromExcel(type, file),
    onSuccess: invalidateQueries,
  });

  return {
    createMutation,
    updateMutation,
    toggleStatusMutation,
    deleteMutation,
    mergeMutation,
    exportExcel,
    importExcelMutation,
  };
}
