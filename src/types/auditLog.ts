import type { MasterDataType } from './masterData';

export type AuditAction = 'create' | 'update' | 'toggle_status' | 'delete' | 'merge' | 'import_export';

export interface AuditLog {
  id: string;
  entityType: MasterDataType | 'user' | 'expert' | 'system';
  entityId: string;
  entityName: string;
  action: AuditAction;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  details: {
    description: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    metadata?: Record<string, unknown>;
  };
}

export interface GetAuditLogsParams {
  entityType?: MasterDataType | 'user' | 'expert' | 'system' | 'all';
  entityId?: string;
  action?: AuditAction | 'all';
  actorId?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
  limit?: number;
}

export interface GetAuditLogsResponse {
  data: AuditLog[];
  logs: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
