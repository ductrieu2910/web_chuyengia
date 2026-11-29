import { initialMockProfileRequests } from '../mock/profileRequests';
import type { AuthUser } from '../types/auth';
import type { Expert, ExpertCodeItem } from '../types/expert';
import {
  EDITABLE_FIELDS_BY_USER,
  type GetChangeRequestsParams,
  type GetChangeRequestsResponse,
  PROFILE_FIELD_LABELS,
  type ProfileChangeRequest,
  type ProfileChangeRequestDetail,
  type ProfileFieldChange,
  READONLY_FIELDS_FOR_USER,
} from '../types/profileRequest';
import { delay } from '../utils/delay';
import { detectConflicts, isDeepEqual } from '../utils/profileRequest';
import { ForbiddenError, getStoredCurrentUser } from '../utils/rbac';
import { getLocalUsersStore, setLocalUsersStore } from './auth.service';
import { recordAuditLog } from './auditLog.service';
import {
  addExpertActivityDirectly,
  getExpertDirectly,
  getExpertsSnapshot,
  normalizeCodeValue,
  saveExpertDirectly,
} from './expert.service';

export { detectConflicts, isDeepEqual };

export const PROFILE_REQUESTS_STORAGE_KEY = '__mock_profile_requests_store__';

/**
 * Đọc toàn bộ danh sách yêu cầu thay đổi hồ sơ từ localStorage hoặc khởi tạo từ mock data
 */
export function getLocalProfileRequestsStore(): ProfileChangeRequest[] {
  try {
    const raw = localStorage.getItem(PROFILE_REQUESTS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(
        PROFILE_REQUESTS_STORAGE_KEY,
        JSON.stringify(initialMockProfileRequests),
      );
      return initialMockProfileRequests;
    }
    return JSON.parse(raw) as ProfileChangeRequest[];
  } catch {
    return initialMockProfileRequests;
  }
}

/**
 * Lưu danh sách yêu cầu thay đổi hồ sơ vào localStorage
 */
export function setLocalProfileRequestsStore(requests: ProfileChangeRequest[]): void {
  try {
    localStorage.setItem(PROFILE_REQUESTS_STORAGE_KEY, JSON.stringify(requests));
  } catch (error) {
    console.error('Không thể lưu kho yêu cầu thay đổi hồ sơ:', error);
  }
}

/**
 * Helper kiểm tra quyền Admin / Superadmin:
 * Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403 Forbidden).
 */
function assertAdminOrSuperadmin(): AuthUser {
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('403 Forbidden: Yêu cầu đăng nhập để thực hiện thao tác này.');
  }

  if (currentUser.status === 'locked') {
    throw new ForbiddenError('403 Forbidden: Tài khoản của bạn đã bị khóa.');
  }

  if (currentUser.role !== 'superadmin' && currentUser.role !== 'admin') {
    throw new ForbiddenError(
      `403 Forbidden: Chỉ tài khoản có vai trò Quản trị viên ('superadmin' hoặc 'admin') mới có quyền thực hiện thao tác này. Vai trò hiện tại của bạn là '${currentUser.role}'.`,
    );
  }

  return currentUser;
}

/**
 * Bổ sung thêm thông tin expertName và requestedByUsername cho ProfileChangeRequest
 */
function enrichRequest(req: ProfileChangeRequest): ProfileChangeRequest {
  const experts = getExpertsSnapshot();
  const users = getLocalUsersStore();
  const exp = experts.find((e) => e.id === req.expertId);
  const user = users.find((u) => u.id === req.requestedBy);

  return {
    ...req,
    expertName: exp?.expertName || req.expertName,
    requestedByUsername: user?.username || req.requestedByUsername,
  };
}

/**
 * Tính toán danh sách thay đổi giữa dữ liệu cũ và dữ liệu mới theo EDITABLE_FIELDS_BY_USER
 */
export function calculateProfileChanges(
  currentExpert: Expert,
  newData: Partial<Expert>,
): ProfileFieldChange[] {
  const changes: ProfileFieldChange[] = [];

  for (const field of EDITABLE_FIELDS_BY_USER) {
    if (field in newData) {
      const oldVal = (currentExpert as unknown as Record<string, unknown>)[field];
      const newVal = (newData as unknown as Record<string, unknown>)[field];

      if (!isDeepEqual(oldVal, newVal)) {
        changes.push({
          field,
          label: PROFILE_FIELD_LABELS[field] || field,
          oldValue: oldVal,
          newValue: newVal,
        });
      }
    }
  }

  return changes;
}

/**
 * 1. Gửi yêu cầu cập nhật hồ sơ chuyên gia:
 * - Chỉ role 'user' và chỉ expertId của chính họ.
 * - Tự tính changes bằng cách so sánh dữ liệu cũ và mới.
 * - Lỗi 400 nếu đã có request pending hoặc không có gì thay đổi.
 * - Lỗi 403 nếu có field ngoài EDITABLE_FIELDS_BY_USER hoặc thuộc READONLY_FIELDS_FOR_USER.
 */
export async function submitChangeRequest(
  expertId: string,
  newData: Partial<Expert>,
  note?: string,
): Promise<ProfileChangeRequest> {
  await delay(250);
  const currentUser = getStoredCurrentUser();

  // Kiểm tra xác thực
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để gửi yêu cầu cập nhật hồ sơ.');
  }

  // Ràng buộc 1: Chỉ role 'user' mới được gửi
  if (currentUser.role !== 'user') {
    throw new ForbiddenError(
      'Chỉ tài khoản chuyên gia (vai trò "user") mới có quyền gửi yêu cầu cập nhật hồ sơ cá nhân.',
    );
  }

  // Ràng buộc 2: Chỉ gửi cho đúng expertId của chính mình
  if (!currentUser.expertId || currentUser.expertId !== expertId) {
    throw new ForbiddenError(
      `Từ chối (403): Bạn chỉ có quyền gửi yêu cầu cập nhật hồ sơ của chính mình (${currentUser.expertId || 'chưa liên kết'}).`,
    );
  }

  const allRequests = getLocalProfileRequestsStore();
  const existingPendingIndex = allRequests.findIndex(
    (req) => req.expertId === expertId && req.status === 'pending',
  );

  // Lấy dữ liệu hồ sơ chuyên gia hiện tại
  const experts = getExpertsSnapshot();
  const currentExpert = experts.find((e) => e.id === expertId);
  if (!currentExpert) {
    throw new Error(`Không tìm thấy hồ sơ chuyên gia với mã ID "${expertId}".`);
  }

  // Ràng buộc 3.5: Lỗi 403 nếu chuyên gia đang ở trạng thái Tạm dừng (Suspended)
  // Lưu ý: Nếu trạng thái là 'rejected', chuyên gia vẫn ĐƯỢC PHÉP gửi yêu cầu để chỉnh sửa bổ sung
  if (currentExpert.status === 'suspended') {
    throw new ForbiddenError(
      '403 Forbidden: Hồ sơ của bạn đang ở trạng thái Tạm dừng (Suspended), không thể gửi yêu cầu cập nhật.',
    );
  }

  // Ràng buộc 4: Lỗi 403 nếu có field nằm ngoài EDITABLE_FIELDS_BY_USER hoặc thuộc READONLY_FIELDS_FOR_USER
  const newFields = Object.keys(newData) as Array<keyof Expert>;
  for (const field of newFields) {
    const isForbiddenField = (READONLY_FIELDS_FOR_USER as readonly string[]).includes(field);
    const isAllowedField = (EDITABLE_FIELDS_BY_USER as readonly string[]).includes(field);

    if (isForbiddenField || !isAllowedField) {
      const oldVal = currentExpert[field];
      const newVal = newData[field];
      if (!isDeepEqual(oldVal, newVal)) {
        throw new ForbiddenError(
          `403 Forbidden: Trường "${field}" (${PROFILE_FIELD_LABELS[field] || field}) là thông tin bảo mật, chuyên gia không được phép tự ý chỉnh sửa.`,
        );
      }
    }
  }

  // Ràng buộc 5: Tự tính changes bằng cách so sánh dữ liệu cũ và mới
  const changes: ProfileFieldChange[] = [];

  for (const field of EDITABLE_FIELDS_BY_USER) {
    if (field in newData) {
      const oldVal = (currentExpert as unknown as Record<string, unknown>)[field];
      const newVal = (newData as unknown as Record<string, unknown>)[field];

      if (!isDeepEqual(oldVal, newVal)) {
        // Đối với documents: Chỉ cho phép thêm mới
        if (field === 'documents' && Array.isArray(newVal) && Array.isArray(oldVal)) {
          const oldDocs = oldVal as Array<{ id?: string }>;
          const newDocs = newVal as Array<{ id?: string }>;
          const hasRemoved = oldDocs.some((d) => Boolean(d.id) && !newDocs.some((nd) => nd.id === d.id));
          if (hasRemoved) {
            throw new ForbiddenError(
              '403 Forbidden: Bạn chỉ được phép tải lên thêm tài liệu mới, không được phép xóa tài liệu đã lưu.',
            );
          }
        }

        changes.push({
          field,
          label: PROFILE_FIELD_LABELS[field] || field,
          oldValue: oldVal,
          newValue: newVal,
        });
      }
    }
  }

  // Ràng buộc 6: Lỗi 400 nếu không có gì thay đổi
  if (changes.length === 0) {
    throw new Error('400: Không phát hiện thay đổi nào so với dữ liệu hồ sơ hiện tại.');
  }

  const now = new Date().toISOString();

  // Nếu đã có yêu cầu pending: Cho phép cập nhật/thay thế yêu cầu đang chờ
  if (existingPendingIndex !== -1) {
    const existingReq = allRequests[existingPendingIndex]!;
    const updatedRequest: ProfileChangeRequest = {
      ...existingReq,
      changes,
      note: note?.trim() || existingReq.note,
      updatedAt: now,
    };
    allRequests[existingPendingIndex] = updatedRequest;
    setLocalProfileRequestsStore(allRequests);

    recordAuditLog({
      entityType: 'expert',
      entityId: expertId,
      entityName: currentExpert.expertName,
      action: 'update',
      details: {
        description: `Chuyên gia đã cập nhật lại yêu cầu thay đổi hồ sơ đang chờ duyệt (${existingReq.id})`,
        metadata: { requestId: existingReq.id, changesCount: changes.length },
      },
    });

    return updatedRequest;
  }

  // Tạo yêu cầu thay đổi mới
  const nextNum = allRequests.length + 1;
  const newId = `REQ-${String(nextNum).padStart(3, '0')}`;

  const newRequest: ProfileChangeRequest = {
    id: newId,
    expertId,
    requestType: 'profile_update',
    requestedBy: currentUser.id,
    status: 'pending',
    changes,
    note: note?.trim() || undefined,
    createdAt: now,
  };

  const updatedStore = [newRequest, ...allRequests];
  setLocalProfileRequestsStore(updatedStore);

  recordAuditLog({
    entityType: 'expert',
    entityId: expertId,
    entityName: currentExpert.expertName,
    action: 'create',
    details: {
      description: `Chuyên gia đã gửi yêu cầu thay đổi hồ sơ mới (${newId})`,
      metadata: { requestId: newId, changesCount: changes.length },
    },
  });

  return newRequest;
}

/**
 * 2. Hủy yêu cầu thay đổi hồ sơ:
 * - Chỉ người tạo mới được hủy.
 * - Chỉ hủy được khi yêu cầu còn ở trạng thái 'pending'.
 */
export async function cancelChangeRequest(requestId: string): Promise<ProfileChangeRequest> {
  await delay(150);
  const currentUser = getStoredCurrentUser();

  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để hủy yêu cầu thay đổi hồ sơ.');
  }

  const allRequests = getLocalProfileRequestsStore();
  const targetIndex = allRequests.findIndex((r) => r.id === requestId);

  if (targetIndex === -1) {
    throw new Error(`Không tìm thấy yêu cầu thay đổi với mã ID "${requestId}".`);
  }

  const targetRequest = allRequests[targetIndex]!;

  // Chỉ người tạo mới được hủy
  if (targetRequest.requestedBy !== currentUser.id) {
    throw new ForbiddenError('403 Forbidden: Bạn chỉ có thể hủy yêu cầu do chính mình tạo ra.');
  }

  // Chỉ hủy khi còn 'pending'
  if (targetRequest.status !== 'pending') {
    throw new Error(
      `400: Chỉ có thể hủy yêu cầu khi đang ở trạng thái chờ duyệt (pending). Trạng thái hiện tại: "${targetRequest.status}".`,
    );
  }

  targetRequest.status = 'cancelled';
  targetRequest.updatedAt = new Date().toISOString();

  allRequests[targetIndex] = targetRequest;
  setLocalProfileRequestsStore(allRequests);

  const currentExp = getExpertDirectly(targetRequest.expertId);
  recordAuditLog({
    entityType: 'expert',
    entityId: targetRequest.expertId,
    entityName: currentExp?.expertName || targetRequest.expertId,
    action: 'update',
    details: {
      description: `Chuyên gia đã rút lại yêu cầu thay đổi hồ sơ (${targetRequest.id})`,
      metadata: { requestId: targetRequest.id },
    },
  });

  return targetRequest;
}

/**
 * 3. Lấy danh sách tất cả yêu cầu thay đổi của chuyên gia đang đăng nhập
 */
export async function getMyChangeRequests(): Promise<ProfileChangeRequest[]> {
  await delay(150);
  const currentUser = getStoredCurrentUser();

  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để xem lịch sử yêu cầu.');
  }

  const allRequests = getLocalProfileRequestsStore();

  // Lọc theo requestedBy của user hoặc expertId
  const myRequests = allRequests.filter(
    (r) =>
      r.requestedBy === currentUser.id ||
      (currentUser.expertId && r.expertId === currentUser.expertId),
  );

  // Sắp xếp mới nhất lên đầu
  return myRequests.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * 4. Lấy yêu cầu đang chờ duyệt (pending) của một chuyên gia (nếu có)
 */
export async function getPendingRequestByExpert(
  expertId: string,
): Promise<ProfileChangeRequest | null> {
  await delay(100);
  const allRequests = getLocalProfileRequestsStore();
  const pending = allRequests.find((r) => r.expertId === expertId && r.status === 'pending');
  return pending ? enrichRequest(pending) : null;
}

/**
 * 4b. Lấy danh sách tất cả yêu cầu thay đổi của một chuyên gia cụ thể (Dành cho Admin/Superadmin)
 */
export async function getChangeRequestsByExpert(
  expertId: string,
): Promise<ProfileChangeRequest[]> {
  await delay(150);
  assertAdminOrSuperadmin();

  const allRequests = getLocalProfileRequestsStore().map(enrichRequest);
  return allRequests
    .filter((r) => r.expertId === expertId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * 5. Lấy danh sách yêu cầu thay đổi hồ sơ có lọc, tìm kiếm và phân trang:
 * - Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403).
 * - keyword tìm theo tên chuyên gia và username người gửi.
 * - Sắp xếp mới nhất trước.
 */
export async function getChangeRequests(
  params: GetChangeRequestsParams = {},
): Promise<GetChangeRequestsResponse> {
  await delay(150);
  assertAdminOrSuperadmin();

  const allRequests = getLocalProfileRequestsStore().map(enrichRequest);
  let filtered = [...allRequests];

  // 1. Lọc theo trạng thái (status)
  if (params.status && params.status !== 'all') {
    filtered = filtered.filter((r) => r.status === params.status);
  }

  // 1b. Lọc theo loại yêu cầu (type: 'profile_update' | 'code_approval')
  if (params.type && params.type !== 'all') {
    filtered = filtered.filter((r) => (r.requestType || 'profile_update') === params.type);
  }

  // 2. Tìm kiếm theo keyword (tên chuyên gia hoặc username người gửi)
  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    filtered = filtered.filter((r) => {
      const matchExpert = r.expertName?.toLowerCase().includes(q) ?? false;
      const matchUsername = r.requestedByUsername?.toLowerCase().includes(q) ?? false;
      const matchId = r.id.toLowerCase().includes(q);
      const matchExpertId = r.expertId.toLowerCase().includes(q);
      return matchExpert || matchUsername || matchId || matchExpertId;
    });
  }

  // 3. Sắp xếp mới nhất trước
  filtered.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const total = filtered.length;
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 10;
  const start = (page - 1) * pageSize;
  const data = filtered.slice(start, start + pageSize);

  return {
    data,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize) || 1,
  };
}

/**
 * 6. Lấy chi tiết một yêu cầu thay đổi hồ sơ kèm thông tin chuyên gia hiện tại và danh sách xung đột (conflicts).
 * Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403).
 */
export async function getChangeRequest(id: string): Promise<ProfileChangeRequestDetail> {
  await delay(150);
  assertAdminOrSuperadmin();

  const allRequests = getLocalProfileRequestsStore();
  const rawRequest = allRequests.find((r) => r.id === id);

  if (!rawRequest) {
    throw new Error(`404: Không tìm thấy yêu cầu thay đổi với mã ID "${id}".`);
  }

  const request = enrichRequest(rawRequest);
  const currentExpert = getExpertDirectly(request.expertId) || null;
  const conflicts = currentExpert ? detectConflicts(request, currentExpert) : [];

  return {
    ...request,
    expert: currentExpert,
    conflicts,
  };
}

/**
 * 7. Phê duyệt yêu cầu thay đổi hồ sơ chuyên gia:
 * - Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403).
 * - Chỉ duyệt được request đang 'pending', ngược lại throw lỗi 400.
 * - Áp toàn bộ changes (field -> newValue) vào expert tương ứng, cập nhật updatedAt.
 * - Đổi request thành 'approved', ghi reviewedBy, reviewedAt, reviewNote.
 * - Thêm Activity "Profile update approved" vào expert (ghi rõ người duyệt và các field đã đổi).
 * - Với field documents: chỉ thêm file mới. Với experiences: áp dụng thêm/sửa/xóa theo changes.
 * - Thao tác phải atomic: nếu có lỗi giữa chừng thì không được áp một nửa.
 */
export async function approveChangeRequest(
  requestId: string,
  reviewNote?: string,
): Promise<ProfileChangeRequest> {
  await delay(200);
  const reviewer = assertAdminOrSuperadmin();

  const allRequests = getLocalProfileRequestsStore();
  const requestIndex = allRequests.findIndex((r) => r.id === requestId);

  if (requestIndex === -1) {
    throw new Error(`404: Không tìm thấy yêu cầu thay đổi với mã ID "${requestId}".`);
  }

  const targetRequest = allRequests[requestIndex]!;

  if (targetRequest.status !== 'pending') {
    throw new Error(
      `400: Chỉ có thể phê duyệt yêu cầu đang ở trạng thái chờ duyệt (pending). Trạng thái hiện tại: "${targetRequest.status}".`,
    );
  }

  const currentExpert = getExpertDirectly(targetRequest.expertId);
  if (!currentExpert) {
    throw new Error(
      `404: Không tìm thấy hồ sơ chuyên gia với mã ID "${targetRequest.expertId}" để cập nhật dữ liệu.`,
    );
  }

  // Thực hiện atomic trên bản clone, chỉ commit khi toàn bộ thay đổi thành công
  const clonedExpert: Expert = JSON.parse(JSON.stringify(currentExpert));
  const now = new Date().toISOString();
  const reviewerName = reviewer.fullName || reviewer.username;

  if (targetRequest.requestType === 'code_approval') {
    // Phê duyệt bảng code: Chuẩn hóa mã code và cập nhật status sang approved
    const approvedCodeRows = (targetRequest.codeRows || []).map((row) => ({
      ...row,
      code: normalizeCodeValue(row.code),
      status: 'approved' as const,
    }));

    const existingCodeRows = clonedExpert.codeRows || [];
    const updatedCodeRows = [...existingCodeRows];

    for (const appRow of approvedCodeRows) {
      const idx = updatedCodeRows.findIndex((r) => r.id === appRow.id);
      if (idx !== -1) {
        updatedCodeRows[idx] = appRow;
      } else {
        updatedCodeRows.push(appRow);
      }
    }

    clonedExpert.codeRows = updatedCodeRows;

    // Tự động cộng dồn mã mới duyệt vào danh sách approvedCodes của hồ sơ chuyên gia
    const newlyApprovedCodes = approvedCodeRows.map((r) => r.code).filter(Boolean);
    const mergedApprovedCodes = new Set([
      ...(clonedExpert.approvedCodes || []),
      ...newlyApprovedCodes,
    ]);
    clonedExpert.approvedCodes = Array.from(mergedApprovedCodes);
    clonedExpert.updatedAt = now;

    // Ghi Audit Log lưu vết thao tác duyệt code và cộng mã vào hồ sơ chuyên gia
    recordAuditLog({
      action: 'update',
      entityType: 'expert',
      entityId: clonedExpert.id,
      entityName: clonedExpert.expertName,
      details: {
        description: `Phê duyệt bảng code (${targetRequest.id}) cho chuyên gia "${clonedExpert.expertName}" (${clonedExpert.id}). Đã cộng dồn ${newlyApprovedCodes.length} mã ngành nghề vào danh sách đã duyệt: ${newlyApprovedCodes.join(', ')}.`,
        metadata: {
          requestId: targetRequest.id,
          expertId: clonedExpert.id,
          expertName: clonedExpert.expertName,
          newlyApprovedCodes,
          totalApprovedCodes: clonedExpert.approvedCodes,
          reviewNote: reviewNote?.trim() || undefined,
        },
      },
    });

    const activityDescription = `Bảng Vai trò & Code (${targetRequest.id}) gồm ${approvedCodeRows.length} dòng đã được phê duyệt bởi ${reviewerName} (${reviewer.role}).${
      reviewNote?.trim() ? ` Ghi chú: "${reviewNote.trim()}".` : ''
    }`;

    if (!clonedExpert.activities) {
      clonedExpert.activities = [];
    }
    clonedExpert.activities.unshift({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: 'Code approval approved',
      date: now,
      description: activityDescription,
    });
  } else {
    // Áp dụng từng thay đổi vào clonedExpert cho profile_update
    for (const change of (targetRequest.changes || [])) {
      const field = change.field as keyof Expert;

      if (field === 'documents') {
        // Với field documents: chỉ thêm file mới (không xóa các tài liệu hiện có)
        const existingDocs = clonedExpert.documents || [];
        const existingIds = new Set(existingDocs.map((d) => d.id).filter(Boolean));
        const existingNames = new Set(existingDocs.map((d) => d.name));
        const newDocsPayload = (change.newValue as Expert['documents']) || [];

        const docsToAdd = newDocsPayload.filter(
          (doc) => (doc.id && !existingIds.has(doc.id)) || (!doc.id && !existingNames.has(doc.name)),
        );
        clonedExpert.documents = [...existingDocs, ...docsToAdd];
      } else if (field === 'experiences') {
        // Với field experiences: áp dụng thêm/sửa/xóa theo changes
        clonedExpert.experiences = JSON.parse(JSON.stringify(change.newValue || []));
      } else if (field === 'roles' && Array.isArray(change.newValue)) {
        const newRoles = JSON.parse(JSON.stringify(change.newValue)) as string[];
        clonedExpert.roles = newRoles;
        if (newRoles.length > 0 && newRoles[0]) {
          clonedExpert.role = newRoles[0];
        }
      } else {
        // Các trường thông tin khác
        (clonedExpert as unknown as Record<string, unknown>)[field] = JSON.parse(
          JSON.stringify(change.newValue),
        );
      }
    }

    clonedExpert.status = 'active'; // Chuyên gia chính thức là "Đã phê duyệt"
    clonedExpert.updatedAt = now;

    // Thêm Activity "Profile update approved" vào expert
    const changedLabels = (targetRequest.changes || [])
      .map((c) => c.label || PROFILE_FIELD_LABELS[c.field] || c.field)
      .join(', ');
    const activityDescription = `Yêu cầu cập nhật hồ sơ (${targetRequest.id}) đã được phê duyệt bởi ${reviewerName} (${reviewer.role}). Các trường đã cập nhật: ${changedLabels}.${
      reviewNote?.trim() ? ` Ghi chú: "${reviewNote.trim()}".` : ''
    }`;

    if (!clonedExpert.activities) {
      clonedExpert.activities = [];
    }
    clonedExpert.activities.unshift({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: 'Profile update approved',
      date: now,
      description: activityDescription,
    });
  }

  // Cập nhật targetRequest
  const updatedRequest: ProfileChangeRequest = {
    ...targetRequest,
    status: 'approved',
    reviewedBy: reviewer.id,
    reviewedAt: now,
    reviewNote: reviewNote?.trim() || undefined,
    updatedAt: now,
  };

  // Commit cả hai (atomic)
  saveExpertDirectly(clonedExpert);

  // Đồng bộ thông tin đăng nhập sang tài khoản UserAccount tương ứng (1-1)
  const users = getLocalUsersStore();
  const userIndex = users.findIndex(
    (u) => u.expertId === clonedExpert.id || u.id === clonedExpert.userId,
  );
  if (userIndex !== -1) {
    const u = users[userIndex]!;
    if (clonedExpert.expertName) u.fullName = clonedExpert.expertName;
    if (clonedExpert.personalEmail) {
      u.personalEmail = clonedExpert.personalEmail;
      u.email = clonedExpert.personalEmail;
    } else if (clonedExpert.email) {
      u.personalEmail = clonedExpert.email;
      u.email = clonedExpert.email;
    }
    u.companyEmail = clonedExpert.companyEmail || undefined;
    if (clonedExpert.phone) u.phone = clonedExpert.phone;
    u.updatedAt = now;
    users[userIndex] = u;
    setLocalUsersStore(users);
  }

  allRequests[requestIndex] = updatedRequest;
  setLocalProfileRequestsStore(allRequests);

  recordAuditLog({
    entityType: 'expert',
    entityId: targetRequest.expertId,
    entityName: clonedExpert.expertName,
    action: 'update',
    details: {
      description: `Quản trị viên đã phê duyệt yêu cầu thay đổi hồ sơ (${targetRequest.id})`,
      metadata: { requestId: targetRequest.id, reviewNote },
    },
  });

  return updatedRequest;
}

/**
 * 8. Từ chối yêu cầu thay đổi hồ sơ / bảng code chuyên gia:
 * - Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403).
 * - reason bắt buộc (trim, không rỗng), thiếu thì throw lỗi 400.
 * - Đổi request thành 'rejected', ghi reviewedBy, reviewedAt, reviewNote = reason.
 */
export async function rejectChangeRequest(
  requestId: string,
  reason: string,
): Promise<ProfileChangeRequest> {
  await delay(200);
  const reviewer = assertAdminOrSuperadmin();

  const trimmedReason = (reason || '').trim();
  if (!trimmedReason) {
    throw new Error('400: Lý do từ chối yêu cầu là bắt buộc và không được để trống.');
  }

  const allRequests = getLocalProfileRequestsStore();
  const requestIndex = allRequests.findIndex((r) => r.id === requestId);

  if (requestIndex === -1) {
    throw new Error(`404: Không tìm thấy yêu cầu thay đổi với mã ID "${requestId}".`);
  }

  const targetRequest = allRequests[requestIndex]!;

  if (targetRequest.status !== 'pending') {
    throw new Error(
      `400: Chỉ có thể từ chối yêu cầu đang ở trạng thái chờ duyệt (pending). Trạng thái hiện tại: "${targetRequest.status}".`,
    );
  }

  const now = new Date().toISOString();
  const reviewerName = reviewer.fullName || reviewer.username;

  // Thêm Activity "Profile update rejected" vào expert
  const typeLabel = targetRequest.requestType === 'code_approval' ? 'phê duyệt bảng code' : 'cập nhật hồ sơ';
  addExpertActivityDirectly(
    targetRequest.expertId,
    targetRequest.requestType === 'code_approval' ? 'Code approval rejected' : 'Profile update rejected',
    `Yêu cầu ${typeLabel} (${targetRequest.id}) đã bị từ chối bởi ${reviewerName} (${reviewer.role}). Lý do: "${trimmedReason}".`,
    now,
  );

  // Nếu là bảng code, cập nhật trạng thái các dòng thành rejected
  if (targetRequest.requestType === 'code_approval' && targetRequest.codeRows) {
    const currentExp = getExpertDirectly(targetRequest.expertId);
    if (currentExp && currentExp.codeRows) {
      for (const row of targetRequest.codeRows) {
        const item = currentExp.codeRows.find((r) => r.id === row.id);
        if (item) {
          item.status = 'rejected';
          item.note = trimmedReason;
        }
      }
      saveExpertDirectly(currentExp);
    }
  }

  // Cập nhật targetRequest
  const updatedRequest: ProfileChangeRequest = {
    ...targetRequest,
    status: 'rejected',
    reviewedBy: reviewer.id,
    reviewedAt: now,
    reviewNote: trimmedReason,
    updatedAt: now,
  };

  allRequests[requestIndex] = updatedRequest;
  setLocalProfileRequestsStore(allRequests);

  const currentExp = getExpertDirectly(targetRequest.expertId);
  recordAuditLog({
    entityType: 'expert',
    entityId: targetRequest.expertId,
    entityName: currentExp?.expertName || targetRequest.expertId,
    action: 'update',
    details: {
      description: `Quản trị viên đã từ chối yêu cầu thay đổi hồ sơ (${targetRequest.id}): "${trimmedReason}"`,
      metadata: { requestId: targetRequest.id, reason: trimmedReason },
    },
  });

  return updatedRequest;
}

/**
 * 8b. Yêu cầu bổ sung thông tin hồ sơ / bảng code chuyên gia:
 * - Chỉ cho role 'superadmin' và 'admin'.
 * - Ghi chú bổ sung bắt buộc.
 * - Đổi request thành 'supplement_required'.
 */
export async function requestSupplement(
  requestId: string,
  supplementNote: string,
): Promise<ProfileChangeRequest> {
  await delay(200);
  const reviewer = assertAdminOrSuperadmin();

  const trimmedNote = (supplementNote || '').trim();
  if (!trimmedNote) {
    throw new Error('400: Ghi chú yêu cầu bổ sung là bắt buộc và không được để trống.');
  }

  const allRequests = getLocalProfileRequestsStore();
  const requestIndex = allRequests.findIndex((r) => r.id === requestId);

  if (requestIndex === -1) {
    throw new Error(`404: Không tìm thấy yêu cầu với mã ID "${requestId}".`);
  }

  const targetRequest = allRequests[requestIndex]!;
  if (targetRequest.status !== 'pending') {
    throw new Error(
      `400: Chỉ có thể yêu cầu bổ sung cho yêu cầu đang ở trạng thái chờ duyệt (pending). Trạng thái hiện tại: "${targetRequest.status}".`,
    );
  }

  const now = new Date().toISOString();
  const reviewerName = reviewer.fullName || reviewer.username;
  const typeLabel = targetRequest.requestType === 'code_approval' ? 'bảng code' : 'hồ sơ';

  addExpertActivityDirectly(
    targetRequest.expertId,
    'Supplement requested',
    `Yêu cầu ${typeLabel} (${targetRequest.id}) cần bổ sung thông tin bởi ${reviewerName} (${reviewer.role}). Ghi chú: "${trimmedNote}".`,
    now,
  );

  // Nếu là bảng code, cập nhật trạng thái các dòng thành supplement_required
  if (targetRequest.requestType === 'code_approval' && targetRequest.codeRows) {
    const currentExp = getExpertDirectly(targetRequest.expertId);
    if (currentExp && currentExp.codeRows) {
      for (const row of targetRequest.codeRows) {
        const item = currentExp.codeRows.find((r) => r.id === row.id);
        if (item) {
          item.status = 'supplement_required';
          item.note = trimmedNote;
        }
      }
      saveExpertDirectly(currentExp);
    }
  }

  const updatedRequest: ProfileChangeRequest = {
    ...targetRequest,
    status: 'supplement_required',
    reviewedBy: reviewer.id,
    reviewedAt: now,
    supplementNote: trimmedNote,
    updatedAt: now,
  };

  allRequests[requestIndex] = updatedRequest;
  setLocalProfileRequestsStore(allRequests);

  return updatedRequest;
}

/**
 * 8c. Gửi yêu cầu phê duyệt Bảng duyệt code của chuyên gia:
 * - Chuyên gia gửi các dòng mã code cần phê duyệt lên Admin.
 */
export async function submitCodeApprovalRequest(
  expertId: string,
  codeRows: ExpertCodeItem[],
  note?: string,
): Promise<ProfileChangeRequest> {
  await delay(200);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để gửi yêu cầu phê duyệt mã code.');
  }

  if (currentUser.role === 'user' && currentUser.expertId !== expertId) {
    throw new ForbiddenError('Bạn chỉ có quyền gửi yêu cầu cho chính hồ sơ của mình.');
  }

  const allRequests = getLocalProfileRequestsStore();
  const nextNum = allRequests.length + 1;
  const newId = `REQ-${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  // Đổi trạng thái các dòng gửi duyệt thành pending
  const pendingRows: ExpertCodeItem[] = codeRows.map((row) => ({
    ...row,
    status: 'pending' as const,
  }));

  const newRequest: ProfileChangeRequest = {
    id: newId,
    requestType: 'code_approval',
    expertId,
    requestedBy: currentUser.id,
    status: 'pending',
    changes: [],
    codeRows: pendingRows,
    note: note?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  // Cập nhật các dòng code trong expert lưu trữ thành pending
  const currentExp = getExpertDirectly(expertId);
  if (currentExp) {
    currentExp.codeRows = pendingRows;
    currentExp.updatedAt = now;
    saveExpertDirectly(currentExp);
  }

  allRequests.unshift(newRequest);
  setLocalProfileRequestsStore(allRequests);

  return enrichRequest(newRequest);
}

/**
 * 9. Lấy số lượng yêu cầu đang chờ duyệt ('pending') dùng cho Badge ở menu
 * Chỉ cho role 'superadmin' và 'admin' (role 'user' ném lỗi 403).
 */
export async function getPendingRequestCount(): Promise<number> {
  await delay(100);
  assertAdminOrSuperadmin();

  const allRequests = getLocalProfileRequestsStore();
  return allRequests.filter((r) => r.status === 'pending').length;
}

/**
 * 10. Tự động hủy các yêu cầu đang 'pending' khi một chuyên gia bị xóa khỏi hệ thống
 */
export function cancelPendingRequestsByExpertId(expertId: string): void {
  const allRequests = getLocalProfileRequestsStore();
  let changed = false;
  const now = new Date().toISOString();

  const updated = allRequests.map((r) => {
    if (r.expertId === expertId && r.status === 'pending') {
      changed = true;
      return {
        ...r,
        status: 'cancelled' as const,
        updatedAt: now,
      };
    }
    return r;
  });

  if (changed) {
    setLocalProfileRequestsStore(updated);
  }
}
