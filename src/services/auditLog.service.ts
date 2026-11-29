import type { AuditAction, AuditLog, GetAuditLogsParams, GetAuditLogsResponse } from '../types/auditLog';
import type { MasterDataType } from '../types/masterData';
import { delay } from '../utils/delay';
import { getStoredCurrentUser } from '../utils/rbac';

export const AUDIT_LOGS_STORAGE_KEY = '__audit_logs_store__';

function getStoredLogs(): AuditLog[] {
  try {
    const raw = localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as AuditLog[];
  } catch {
    return [];
  }
}

function setStoredLogs(logs: AuditLog[]): void {
  try {
    localStorage.setItem(AUDIT_LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch (error) {
    console.error('Không thể lưu nhật ký hoạt động:', error);
  }
}

/**
 * Ghi 1 bản ghi nhật ký hoạt động (Audit Log)
 */
export function recordAuditLog(payload: {
  entityType: MasterDataType | 'user' | 'expert' | 'system';
  entityId: string;
  entityName: string;
  action: AuditAction;
  details: {
    description: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    metadata?: Record<string, unknown>;
  };
}): AuditLog {
  const currentUser = getStoredCurrentUser();
  const logs = getStoredLogs();

  const newLog: AuditLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    entityType: payload.entityType,
    entityId: payload.entityId,
    entityName: payload.entityName,
    action: payload.action,
    actorId: currentUser?.id || 'system',
    actorName: currentUser?.fullName || 'Hệ thống',
    actorRole: currentUser?.role || 'system',
    timestamp: new Date().toISOString(),
    details: payload.details,
  };

  logs.unshift(newLog);
  // Giữ tối đa 1000 logs gần nhất trong localStorage
  if (logs.length > 1000) {
    logs.length = 1000;
  }
  setStoredLogs(logs);

  return newLog;
}

/**
 * Lấy danh sách nhật ký hoạt động kèm phân trang, lọc và tìm kiếm
 */
export async function getAuditLogs(params: GetAuditLogsParams = {}): Promise<GetAuditLogsResponse> {
  await delay(100);
  const logs = getStoredLogs();

  let filtered = [...logs];

  if (params.entityType && params.entityType !== 'all') {
    filtered = filtered.filter((l) => l.entityType === params.entityType);
  }

  if (params.entityId) {
    filtered = filtered.filter((l) => l.entityId === params.entityId);
  }

  if (params.action && params.action !== 'all') {
    filtered = filtered.filter((l) => l.action === params.action);
  }

  if (params.actorId) {
    filtered = filtered.filter((l) => l.actorId === params.actorId);
  }

  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    filtered = filtered.filter(
      (l) =>
        l.entityName.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.details.description.toLowerCase().includes(q),
    );
  }

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.limit ?? params.pageSize ?? 10);
  const total = filtered.length;
  const totalPages = Math.ceil(total / pageSize);
  const startIndex = (page - 1) * pageSize;
  const data = filtered.slice(startIndex, startIndex + pageSize);

  return {
    data,
    logs: data,
    total,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Lấy lịch sử thay đổi của 1 đối tượng cụ thể
 */
export function getEntityAuditLogs(entityType: MasterDataType, entityId: string): AuditLog[] {
  const logs = getStoredLogs();
  return logs.filter((l) => l.entityType === entityType && l.entityId === entityId);
}
