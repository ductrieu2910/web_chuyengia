import { codes } from '../mock/codes';
import type { CodeSearchParams, CodeStatus, CodeTreeNode, ExpertCode } from '../types/code';
import { delay } from '../utils/delay';
import { ForbiddenError, getStoredCurrentUser } from '../utils/rbac';
import type { AuthUser } from '../types/auth';

export const CODE_STATUS_STORAGE_KEY = '__codes_status_override__';

/**
 * Lấy danh sách trạng thái ghi đè của các mã ngành từ localStorage
 */
export function getCodeStatusOverrides(): Record<string, CodeStatus> {
  try {
    const raw = localStorage.getItem(CODE_STATUS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CodeStatus>;
  } catch {
    return {};
  }
}

/**
 * Lưu trạng thái ghi đè của các mã ngành vào localStorage
 */
export function setCodeStatusOverrides(overrides: Record<string, CodeStatus>): void {
  try {
    localStorage.setItem(CODE_STATUS_STORAGE_KEY, JSON.stringify(overrides));
  } catch (e) {
    console.error('Không thể lưu trạng thái mã ngành vào storage:', e);
  }
}

/**
 * Lấy toàn bộ danh mục mã ngành kèm theo trạng thái hoạt động (active / inactive).
 * Mặc định tất cả các mã là 'active' trừ khi bị ghi đè.
 */
export function getCodesWithStatus(): ExpertCode[] {
  const overrides = getCodeStatusOverrides();
  return codes.map((item) => ({
    ...item,
    status: overrides[item.classCode] ?? 'active',
  }));
}

/**
 * Kiểm tra quyền đọc dữ liệu danh mục mã ngành:
 * Mọi tài khoản đang hoạt động (kể cả role 'user', 'admin', 'superadmin') đều có quyền xem/tham chiếu.
 */
function assertReadPermission(): AuthUser | null {
  const currentUser = getStoredCurrentUser();
  if (currentUser && currentUser.status === 'locked') {
    throw new ForbiddenError('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
  }
  return currentUser;
}

function matchesKeyword(item: ExpertCode, keyword: string): boolean {
  const q = keyword.trim().toLowerCase();
  if (!q) {
    return true;
  }

  const fields = [
    item.classCode,
    item.className,
    item.vietnameseName,
    item.groupCode,
    item.groupName,
    item.subdivisionCode,
    item.subdivisionName,
    item.divisionCode,
    item.divisionName,
  ];

  return fields.some((field) => field?.toLowerCase().includes(q));
}

function nodeLabel(code: string, name: string): string {
  return name ? `${code} - ${name}` : code;
}

/**
 * Lấy danh sách mã ngành (hỗ trợ lọc theo trạng thái hoạt động và từ khóa).
 */
export async function getCodes(params?: CodeSearchParams): Promise<ExpertCode[]> {
  await delay(100);
  assertReadPermission();
  let list = getCodesWithStatus();

  if (params?.activeOnly || params?.status === 'active') {
    list = list.filter((item) => item.status !== 'inactive');
  } else if (params?.status === 'inactive') {
    list = list.filter((item) => item.status === 'inactive');
  }

  if (params?.keyword) {
    list = list.filter((item) => matchesKeyword(item, params.keyword || ''));
  }

  return list;
}

/**
 * Lấy danh sách các mã ngành đang hoạt động (active) để người dùng chọn mới.
 * Nếu có truyền currentSelectedCodes, những mã đó vẫn được giữ lại kể cả khi đã inactive để không bị mất dữ liệu.
 */
export async function getActiveCodes(
  params?: CodeSearchParams,
  currentSelectedCodes: string[] = [],
): Promise<ExpertCode[]> {
  await delay(100);
  assertReadPermission();
  const all = getCodesWithStatus();
  const selectedSet = new Set(currentSelectedCodes.filter(Boolean));

  let list = all.filter((item) => item.status === 'active' || selectedSet.has(item.classCode));

  if (params?.division) {
    list = list.filter((item) => item.divisionCode === params.division);
  }
  if (params?.subdivision) {
    list = list.filter((item) => item.subdivisionCode === params.subdivision);
  }
  if (params?.group) {
    list = list.filter((item) => item.groupCode === params.group);
  }
  if (params?.keyword) {
    list = list.filter((item) => matchesKeyword(item, params.keyword || ''));
  }

  return list;
}

/**
 * Lấy thông tin một mã ngành theo classCode.
 * Tra cứu trên toàn bộ danh mục để bản ghi cũ dùng mã bị tắt vẫn hiển thị đầy đủ tên/mã.
 */
export async function getCode(classCode: string): Promise<ExpertCode | undefined> {
  await delay(50);
  assertReadPermission();
  const all = getCodesWithStatus();
  return all.find((item) => item.classCode === classCode);
}

/**
 * Tìm kiếm danh sách mã ngành theo tiêu chí chi tiết.
 */
export async function searchCodes(params: CodeSearchParams): Promise<ExpertCode[]> {
  await delay(100);
  assertReadPermission();
  const keyword = params.keyword ?? '';
  let list = getCodesWithStatus();

  if (params.activeOnly || params.status === 'active') {
    list = list.filter((item) => item.status !== 'inactive');
  } else if (params.status === 'inactive') {
    list = list.filter((item) => item.status === 'inactive');
  }

  return list.filter((item) => {
    if (params.division && item.divisionCode !== params.division) {
      return false;
    }
    if (params.subdivision && item.subdivisionCode !== params.subdivision) {
      return false;
    }
    if (params.group && item.groupCode !== params.group) {
      return false;
    }
    return matchesKeyword(item, keyword);
  });
}

/**
 * Lấy cây phân cấp danh mục mã ngành (hỗ trợ lọc chỉ lấy mã đang active).
 */
export async function getCodeTree(activeOnly = true): Promise<CodeTreeNode[]> {
  await delay(100);
  assertReadPermission();

  let list = getCodesWithStatus();
  if (activeOnly) {
    list = list.filter((item) => item.status !== 'inactive');
  }

  const divisions = new Map<string, CodeTreeNode>();
  const subdivisions = new Map<string, CodeTreeNode>();
  const groups = new Map<string, CodeTreeNode>();

  for (const item of list) {
    let division = divisions.get(item.divisionCode);
    if (!division) {
      division = {
        value: item.divisionCode,
        label: nodeLabel(item.divisionCode, item.divisionName),
        children: [],
      };
      divisions.set(item.divisionCode, division);
    }

    const subdivisionKey = `${item.divisionCode}|${item.subdivisionCode}`;
    let subdivision = subdivisions.get(subdivisionKey);
    if (!subdivision) {
      subdivision = {
        value: item.subdivisionCode,
        label: nodeLabel(item.subdivisionCode, item.subdivisionName),
        children: [],
      };
      subdivisions.set(subdivisionKey, subdivision);
      division.children?.push(subdivision);
    }

    const groupKey = `${subdivisionKey}|${item.groupCode}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        value: item.groupCode,
        label: nodeLabel(item.groupCode, item.groupName),
        children: [],
      };
      groups.set(groupKey, group);
      subdivision.children?.push(group);
    }

    group.children?.push({
      value: item.classCode,
      label: nodeLabel(item.classCode, item.vietnameseName ?? item.className),
    });
  }

  return [...divisions.values()];
}

/**
 * Kiểm tra quyền quản trị mã ngành:
 * Chỉ duy nhất role SUPERADMIN mới được phép quản lý (thêm/sửa/xóa/bật tắt trạng thái/import/export).
 * Admin và User bị từ chối 403 Forbidden.
 */
export function assertSuperadminCodeAccess(): AuthUser {
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập: Bạn cần đăng nhập để thực hiện thao tác này.');
  }
  if (currentUser.status === 'locked') {
    throw new ForbiddenError('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
  }
  if (currentUser.role !== 'superadmin') {
    throw new ForbiddenError(
      '403 Forbidden: Module Quản lý code chỉ dành riêng cho SUPERADMIN. Admin và các vai trò khác không có quyền quản lý module này.',
    );
  }
  return currentUser;
}

/**
 * Bật / tắt trạng thái hoạt động của một mã ngành (Chỉ SUPERADMIN được phép thực hiện).
 */
export async function toggleCodeStatus(classCode: string): Promise<ExpertCode> {
  await delay(150);
  assertSuperadminCodeAccess();

  const overrides = getCodeStatusOverrides();
  const currentStatus = overrides[classCode] ?? 'active';
  const newStatus: CodeStatus = currentStatus === 'active' ? 'inactive' : 'active';
  overrides[classCode] = newStatus;
  setCodeStatusOverrides(overrides);

  const matched = codes.find((c) => c.classCode === classCode);
  if (!matched) {
    throw new Error(`Không tìm thấy mã ngành với classCode "${classCode}".`);
  }

  return {
    ...matched,
    status: newStatus,
  };
}

/**
 * Thao tác thêm/sửa/xóa mã code (Dành riêng cho SUPERADMIN).
 */
export async function manageCodeAction(action: 'create' | 'update' | 'delete' | 'import' | 'export', payload?: unknown): Promise<unknown> {
  await delay(100);
  assertSuperadminCodeAccess();
  return { success: true, action, payload };
}

