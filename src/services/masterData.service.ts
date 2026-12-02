import * as XLSX from 'xlsx';
import type { AuthUser, MasterDataAction } from '../types/auth';
import type {
  CreateMasterDataItemDTO,
  GetMasterDataParams,
  GetMasterDataResponse,
  MasterDataItem,
  MasterDataType,
  MergeMasterDataDTO,
  MergeResult,
  UpdateMasterDataItemDTO,
} from '../types/masterData';
import { delay } from '../utils/delay';
import { ForbiddenError, getStoredCurrentUser, hasUserPermission } from '../utils/rbac';
import { isDuplicateName, normalizeVietnameseText } from '../utils/textNormalize';
import { recordAuditLog } from './auditLog.service';
import { getExpertsSnapshot, saveExpertDirectly } from './expert.service';
import seededCertificationStandards from '../mock/certificationStandards.json';

export const MASTER_DATA_STORAGE_KEY = '__master_data_store__';

export const INITIAL_CERTIFICATION_STANDARDS = seededCertificationStandards as Array<
  Omit<MasterDataItem, 'createdAt' | 'updatedAt'>
>;

/**
 * Danh sách đầy đủ các Loại hợp đồng chuẩn hóa trong hệ thống kèm thời hạn mặc định
 */
export const INITIAL_CONTRACT_TYPES: Array<{
  id: string;
  type: MasterDataType;
  code: string;
  name: string;
  normalizedName: string;
  description: string;
  durationValue?: number;
  durationUnit?: 'day' | 'month' | 'year';
}> = [
  {
    id: 'md-con-001',
    type: 'contract_type',
    code: 'HD-001',
    name: 'Full time',
    normalizedName: 'full time',
    description: 'Chuyên gia làm việc toàn thời gian theo hợp đồng',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-002',
    type: 'contract_type',
    code: 'HD-002',
    name: 'Part time',
    normalizedName: 'part time',
    description: 'Chuyên gia làm việc bán thời gian theo hợp đồng',
    durationValue: 6,
    durationUnit: 'month',
  },
  {
    id: 'md-con-003',
    type: 'contract_type',
    code: 'HD-003',
    name: 'Hợp đồng lao động',
    normalizedName: 'hop dong lao dong',
    description: 'Hợp đồng lao động chính thức xác định thời hạn 1 năm',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-004',
    type: 'contract_type',
    code: 'HD-004',
    name: 'Hợp đồng chuyên gia tư vấn',
    normalizedName: 'hop dong chuyen gia tu van',
    description: 'Hợp đồng thuê khoán chuyên gia theo đợt đánh giá',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-005',
    type: 'contract_type',
    code: 'HD-005',
    name: 'Hợp đồng tư vấn',
    normalizedName: 'hop dong tu van',
    description: 'Hợp đồng tư vấn chuyên môn kỹ thuật theo năm',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-006',
    type: 'contract_type',
    code: 'HD-006',
    name: 'Hợp đồng dịch vụ',
    normalizedName: 'hop dong dich vu',
    description: 'Hợp đồng cung cấp dịch vụ chuyên môn theo vụ việc',
    durationValue: 6,
    durationUnit: 'month',
  },
  {
    id: 'md-con-007',
    type: 'contract_type',
    code: 'HD-007',
    name: 'Hợp đồng dự án',
    normalizedName: 'hop dong du an',
    description: 'Hợp đồng chuyên gia cộng tác theo từng dự án cụ thể',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-008',
    type: 'contract_type',
    code: 'HD-008',
    name: 'Hợp đồng thời vụ',
    normalizedName: 'hop dong thoi vu',
    description: 'Hợp đồng ngắn hạn hỗ trợ mùa vụ hoặc cao điểm',
    durationValue: 3,
    durationUnit: 'month',
  },
  {
    id: 'md-con-009',
    type: 'contract_type',
    code: 'HD-009',
    name: 'Cộng tác viên (Contractor)',
    normalizedName: 'cong tac vien contractor',
    description: 'Chuyên gia cộng tác theo dự án đánh giá/đào tạo',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-010',
    type: 'contract_type',
    code: 'HD-010',
    name: 'Tư vấn độc lập (Independent Consultant)',
    normalizedName: 'tu van doc lap independent consultant',
    description: 'Chuyên gia tự do ký hợp đồng dịch vụ tư vấn',
    durationValue: 1,
    durationUnit: 'year',
  },
  {
    id: 'md-con-011',
    type: 'contract_type',
    code: 'HD-011',
    name: 'Partner',
    normalizedName: 'partner',
    description: 'Đối tác chuyên gia cộng tác theo thỏa thuận',
    durationValue: 3,
    durationUnit: 'month',
  },
  {
    id: 'md-con-012',
    type: 'contract_type',
    code: 'HD-012',
    name: 'Cố vấn',
    normalizedName: 'co van',
    description: 'Chuyên gia cố vấn chuyên môn cấp cao',
    durationValue: 1,
    durationUnit: 'year',
  },
];

/**
 * Kiểm tra quyền của người dùng hiện tại đối với module Master Data
 */
export function assertMasterDataPermission(type: MasterDataType, _action?: MasterDataAction): AuthUser {
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập: Bạn cần đăng nhập để thực hiện thao tác này.');
  }

  // Superadmin có toàn quyền trên tất cả Master Data
  if (currentUser.role === 'superadmin') {
    return currentUser;
  }

  // Admin có toàn bộ chức năng của module nếu được cấp module đó
  if (currentUser.role === 'admin') {
    const hasModulePerm =
      (currentUser.adminModules as string[])?.includes(type) ||
      (currentUser.adminModules as string[])?.includes(`md_${type}`) ||
      Boolean(currentUser.masterDataPermissions?.[type]?.length) ||
      hasUserPermission(currentUser, `md:${type}:view` as any);

    if (hasModulePerm) {
      return currentUser;
    }
    throw new ForbiddenError(
      `403 Forbidden: Bạn không có quyền quản lý module danh mục "${type}". Vui lòng liên hệ Superadmin để được cấp quyền.`,
    );
  }

  // User thường không có bất kỳ quyền quản trị Master Data nào
  throw new ForbiddenError('403 Forbidden: Tài khoản chuyên gia không có quyền quản lý Master Data.');
}

/**
 * Đọc toàn bộ danh sách MasterDataItem từ localStorage
 * Tự động đảm bảo các Loại hợp đồng chuẩn có đầy đủ thời hạn
 */
export function getLocalMasterDataStore(): MasterDataItem[] {
  try {
    const raw = localStorage.getItem(MASTER_DATA_STORAGE_KEY);
    const now = new Date().toISOString();
    let items: MasterDataItem[] = [];

    if (raw) {
      items = JSON.parse(raw) as MasterDataItem[];
    }

    // Đảm bảo module Loại hợp đồng luôn đầy đủ 12 loại hợp đồng và có thời hạn chuẩn
    let modified = false;
    for (const def of INITIAL_CONTRACT_TYPES) {
      const existing = items.find(
        (i) => i.type === 'contract_type' && isDuplicateName(i.name, def.name),
      );
      if (!existing) {
        items.push({
          ...def,
          createdAt: now,
          updatedAt: now,
        });
        modified = true;
      } else if (!existing.durationValue && def.durationValue) {
        existing.durationValue = def.durationValue;
        existing.durationUnit = def.durationUnit;
        existing.updatedAt = now;
        modified = true;
      }
    }

    // Đảm bảo module Chuẩn mực chứng nhận luôn được nạp đầy đủ từ dữ liệu LIMS (chống trùng theo limsId / tên)
    const hasSeededCertStd = items.some((i) => i.type === 'certification_standard');
    if (!hasSeededCertStd) {
      for (const def of INITIAL_CERTIFICATION_STANDARDS) {
        const existing = items.find(
          (i) =>
            i.type === 'certification_standard' &&
            ((def.limsId && i.limsId === def.limsId) || isDuplicateName(i.name, def.name)),
        );
        if (!existing) {
          items.push({
            ...def,
            type: 'certification_standard',
            createdAt: now,
            updatedAt: now,
          });
          modified = true;
        }
      }
    }

    if (modified || !raw) {
      localStorage.setItem(MASTER_DATA_STORAGE_KEY, JSON.stringify(items));
    }

    return items;
  } catch {
    const now = new Date().toISOString();
    return [
      ...INITIAL_CONTRACT_TYPES.map((c) => ({
        ...c,
        createdAt: now,
        updatedAt: now,
      })),
      ...INITIAL_CERTIFICATION_STANDARDS.map((c) => ({
        ...c,
        type: 'certification_standard' as const,
        createdAt: now,
        updatedAt: now,
      })),
    ];
  }
}

/**
 * Lưu danh sách MasterDataItem vào localStorage
 */
export function setLocalMasterDataStore(items: MasterDataItem[]): void {
  try {
    localStorage.setItem(MASTER_DATA_STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Không thể lưu Master Data:', error);
  }
}

/**
 * Đếm số lượng chuyên gia đang sử dụng một mục Master Data
 * (Kiểm tra cả qua ID khóa ngoại và qua Name chuỗi cũ nếu chưa migrate)
 */
export function countExpertsUsingItem(item: MasterDataItem): number {
  const experts = getExpertsSnapshot();
  let count = 0;

  for (const exp of experts) {
    let isUsed = false;
    switch (item.type) {
      case 'personnel_type':
        isUsed = (exp as unknown as Record<string, unknown>).personnelTypeId === item.id ||
          exp.type === item.name ||
          isDuplicateName(exp.type || '', item.name);
        break;

      case 'contract_type':
        isUsed = (exp as unknown as Record<string, unknown>).contractTypeId === item.id ||
          exp.contract === item.name ||
          isDuplicateName(exp.contract || '', item.name);
        break;

      case 'professional_role': {
        const roleIds = ((exp as unknown as Record<string, unknown>).roleIds as string[]) || [];
        const roles = ((exp as unknown as Record<string, unknown>).roles as string[]) || [];
        isUsed = roleIds.includes(item.id) ||
          roles.some((r) => isDuplicateName(r, item.name)) ||
          isDuplicateName(exp.role || '', item.name);
        break;
      }

      case 'specialization': {
        const specIds = ((exp as unknown as Record<string, unknown>).specializationIds as string[]) || [];
        isUsed = specIds.includes(item.id) ||
          (exp.specialization || []).some((s) => s === item.code || isDuplicateName(s, item.name));
        break;
      }

      case 'standard': {
        const stdIds = ((exp as unknown as Record<string, unknown>).standardIds as string[]) || [];
        isUsed = stdIds.includes(item.id) ||
          (exp.standards || []).some((s) => isDuplicateName(s, item.name));
        break;
      }

      case 'training_course': {
        const trnIds = ((exp as unknown as Record<string, unknown>).trainingIds as string[]) || [];
        isUsed = trnIds.includes(item.id) ||
          (exp.training || []).some((t) => isDuplicateName(t, item.name));
        break;
      }

      case 'certification': {
        const certIds = ((exp as unknown as Record<string, unknown>).certificationIds as string[]) || [];
        isUsed = certIds.includes(item.id) ||
          (exp.certifications || []).some((c) => isDuplicateName(c, item.name));
        break;
      }

      case 'skill': {
        const skIds = ((exp as unknown as Record<string, unknown>).skillIds as string[]) || [];
        isUsed = skIds.includes(item.id) ||
          (exp.skills || []).some((s) => isDuplicateName(s, item.name));
        break;
      }

      case 'certification_standard': {
        const csIds = ((exp as unknown as Record<string, unknown>).certificationStandardIds as string[]) || [];
        isUsed = csIds.includes(item.id) ||
          (exp.certificationStandards || []).some((s) => isDuplicateName(s, item.name));
        break;
      }
    }

    if (isUsed) {
      count++;
    }
  }

  return count;
}

/**
 * Lấy danh sách Master Data theo Module kèm phân trang, tìm kiếm và sắp xếp mặc định theo tên A-Z
 */
export async function getMasterDataList(
  type: MasterDataType,
  params: GetMasterDataParams = {},
): Promise<GetMasterDataResponse> {
  await delay(80);
  assertMasterDataPermission(type, 'view');

  const allItems = getLocalMasterDataStore();
  let list = allItems.filter((item) => item.type === type);

  // Tìm kiếm theo từ khóa (Mã, Tên, Mô tả, Tên sản phẩm, Yêu cầu, Phân loại)
  if (params.keyword?.trim()) {
    const q = normalizeVietnameseText(params.keyword);
    const qLower = params.keyword.trim().toLowerCase();
    list = list.filter((item) =>
      item.code.toLowerCase().includes(qLower) ||
      item.normalizedName.includes(q) ||
      (item.description && normalizeVietnameseText(item.description).includes(q)) ||
      (item.productName && normalizeVietnameseText(item.productName).includes(q)) ||
      (item.requirement && normalizeVietnameseText(item.requirement).includes(q)) ||
      (item.applicableTypes && item.applicableTypes.some((t) => t.toLowerCase().includes(qLower))),
    );
  }

  // Sắp xếp: Mặc định theo tên A-Z
  if (params.sortField) {
    const field = params.sortField as keyof MasterDataItem;
    const isDesc = params.sortOrder === 'descend';
    list.sort((a, b) => {
      const vA = a[field];
      const vB = b[field];
      if (vA === undefined || vA === null) return isDesc ? 1 : -1;
      if (vB === undefined || vB === null) return isDesc ? -1 : 1;
      if (typeof vA === 'string' && typeof vB === 'string') {
        const cmp = vA.localeCompare(vB, 'vi');
        return isDesc ? -cmp : cmp;
      }
      return 0;
    });
  } else {
    // Sắp xếp mặc định: theo tên A-Z
    list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const total = list.length;
  const totalPages = Math.ceil(total / pageSize);
  const startIndex = (page - 1) * pageSize;
  const data = list.slice(startIndex, startIndex + pageSize);

  return {
    data,
    total,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Lấy chi tiết 1 bản ghi Master Data theo ID
 */
export async function getMasterDataItemById(type: MasterDataType, id: string): Promise<MasterDataItem> {
  await delay(50);
  assertMasterDataPermission(type, 'view');

  const allItems = getLocalMasterDataStore();
  const item = allItems.find((i) => i.id === id && i.type === type);
  if (!item) {
    throw new Error(`Không tìm thấy bản ghi Master Data với mã ID "${id}".`);
  }

  return item;
}

/**
 * Thêm mới 1 bản ghi Master Data
 * Validate: Mã tự sinh ngẫu nhiên nếu không truyền, Tên duy nhất (không phân biệt hoa/thường, dấu tiếng Việt, khoảng trắng thừa)
 */
export async function createMasterDataItem(dto: CreateMasterDataItemDTO): Promise<MasterDataItem> {
  await delay(100);
  const caller = assertMasterDataPermission(dto.type, 'create');

  const allItems = getLocalMasterDataStore();
  const nameTrimmed = dto.name.trim();

  if (!nameTrimmed) {
    throw new Error('Tên danh mục không được để trống.');
  }

  // Tự sinh mã code nếu không nhập tay
  const prefixMap: Record<string, string> = {
    contract_type: 'HD',
    professional_role: 'VT',
    specialization: 'LV',
    standard: 'TC',
    training_course: 'DT',
    certification: 'CC',
    skill: 'KN',
    certification_standard: 'CM',
    personnel_type: 'HD',
  };
  const prefix = prefixMap[dto.type] || 'MD';
  let generatedCode = dto.code?.trim().toUpperCase();
  if (!generatedCode) {
    let attempts = 0;
    do {
      attempts++;
      const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
      generatedCode = `${prefix}-${randomPart}`;
    } while (allItems.some((item) => item.type === dto.type && item.code === generatedCode) && attempts < 10);
  }

  // 1. Kiểm tra trùng Mã trong cùng Module
  const isCodeTaken = allItems.some(
    (item) => item.type === dto.type && item.code.toUpperCase() === generatedCode,
  );
  if (isCodeTaken) {
    throw new Error(`Mã "${generatedCode}" đã tồn tại trong module này. Vui lòng chọn mã khác.`);
  }

  // 2. Kiểm tra trùng Tên trong cùng Module (chặn trùng hoa thường, dấu tiếng Việt, khoảng trắng)
  const isNameDuplicate = allItems.some(
    (item) => item.type === dto.type && isDuplicateName(item.name, nameTrimmed),
  );
  if (isNameDuplicate) {
    throw new Error(
      `Tên danh mục "${nameTrimmed}" đã tồn tại trong module này (trùng lặp khi so khớp không phân biệt dấu và chữ hoa/thường).`,
    );
  }

  const now = new Date().toISOString();
  const newItem: MasterDataItem = {
    id: `md-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: dto.type,
    code: generatedCode,
    name: nameTrimmed,
    normalizedName: normalizeVietnameseText(nameTrimmed),
    description: dto.description?.trim() || '',
    durationValue: dto.durationValue,
    durationUnit: dto.durationUnit,
    ...(dto.type === 'certification_standard'
      ? {
          productName: dto.productName?.trim() || '',
          requirement: dto.requirement?.trim() || '',
          cycle:
            dto.cycle !== undefined && dto.cycle !== null && !isNaN(Number(dto.cycle))
              ? Math.max(0, Math.floor(Number(dto.cycle)))
              : 0,
          cycleUnit: dto.cycleUnit || 'DAY',
          warningDays:
            dto.warningDays !== undefined && dto.warningDays !== null && !isNaN(Number(dto.warningDays))
              ? Math.max(0, Math.floor(Number(dto.warningDays)))
              : 0,
          applicableTypes: Array.isArray(dto.applicableTypes) ? dto.applicableTypes : [],
          subGroups: Array.isArray(dto.subGroups) ? dto.subGroups : [],
          limsId: dto.limsId,
        }
      : {}),
    createdBy: caller.fullName || caller.username,
    updatedBy: caller.fullName || caller.username,
    createdAt: now,
    updatedAt: now,
  };

  allItems.push(newItem);
  setLocalMasterDataStore(allItems);

  // Ghi nhật ký Audit Log
  recordAuditLog({
    entityType: dto.type,
    entityId: newItem.id,
    entityName: `[${newItem.code}] ${newItem.name}`,
    action: 'create',
    details: {
      description: `Thêm mới bản ghi Master Data "${newItem.name}" (${newItem.code})`,
      after: newItem as unknown as Record<string, unknown>,
    },
  });

  return newItem;
}

/**
 * Cập nhật bản ghi Master Data
 */
export async function updateMasterDataItem(
  type: MasterDataType,
  id: string,
  dto: UpdateMasterDataItemDTO,
): Promise<MasterDataItem> {
  await delay(100);
  const caller = assertMasterDataPermission(type, 'edit');

  const allItems = getLocalMasterDataStore();
  const index = allItems.findIndex((item) => item.id === id && item.type === type);
  if (index === -1) {
    throw new Error(`Không tìm thấy bản ghi Master Data với mã ID "${id}".`);
  }

  const existing = allItems[index]!;
  const beforeState = { ...existing };

  // Validate Tên nếu có sửa
  if (dto.name) {
    const nameTrimmed = dto.name.trim();
    const isNameDuplicate = allItems.some(
      (item) => item.id !== id && item.type === type && isDuplicateName(item.name, nameTrimmed),
    );
    if (isNameDuplicate) {
      throw new Error(
        `Tên danh mục "${nameTrimmed}" đã tồn tại trong module này (trùng lặp khi so khớp không phân biệt dấu và chữ hoa/thường).`,
      );
    }
    existing.name = nameTrimmed;
    existing.normalizedName = normalizeVietnameseText(nameTrimmed);
  }

  if (dto.description !== undefined) {
    existing.description = dto.description.trim();
  }

  existing.durationValue = dto.durationValue !== undefined && dto.durationValue !== null && !isNaN(Number(dto.durationValue)) && Number(dto.durationValue) > 0 ? Number(dto.durationValue) : undefined;
  existing.durationUnit = existing.durationValue ? dto.durationUnit : undefined;

  if (type === 'certification_standard') {
    if (dto.productName !== undefined) existing.productName = dto.productName.trim();
    if (dto.requirement !== undefined) existing.requirement = dto.requirement.trim();
    if (dto.cycle !== undefined && dto.cycle !== null && !isNaN(Number(dto.cycle))) {
      existing.cycle = Math.max(0, Math.floor(Number(dto.cycle)));
    }
    if (dto.cycleUnit !== undefined) existing.cycleUnit = dto.cycleUnit;
    if (dto.warningDays !== undefined && dto.warningDays !== null && !isNaN(Number(dto.warningDays))) {
      existing.warningDays = Math.max(0, Math.floor(Number(dto.warningDays)));
    }
    if (dto.applicableTypes !== undefined) existing.applicableTypes = dto.applicableTypes;
    if (dto.subGroups !== undefined) existing.subGroups = dto.subGroups;
  }

  existing.updatedBy = caller.fullName || caller.username;
  existing.updatedAt = new Date().toISOString();

  allItems[index] = existing;
  setLocalMasterDataStore(allItems);

  // Ghi nhật ký Audit Log
  recordAuditLog({
    entityType: type,
    entityId: existing.id,
    entityName: `[${existing.code}] ${existing.name}`,
    action: 'update',
    details: {
      description: `Cập nhật thông tin bản ghi Master Data "${existing.name}" (${existing.code})`,
      before: beforeState as unknown as Record<string, unknown>,
      after: existing as unknown as Record<string, unknown>,
    },
  });

  return existing;
}

/**
 * Bật/tắt trạng thái Ẩn/Hiện của bản ghi Master Data (Deprecated stub để tương thích)
 */
export async function toggleMasterDataStatus(type: MasterDataType, id: string): Promise<MasterDataItem> {
  await delay(80);
  const allItems = getLocalMasterDataStore();
  const existing = allItems.find((item) => item.id === id && item.type === type);
  if (!existing) {
    throw new Error(`Không tìm thấy bản ghi Master Data với mã ID "${id}".`);
  }
  return existing;
}

/**
 * Xóa bản ghi Master Data.
 * RÀNG BUỘC NGHIÊM NGẶT: Không xóa bản ghi đang được sử dụng; bản ghi chưa dùng thì được xóa.
 */
export async function deleteMasterDataItem(type: MasterDataType, id: string): Promise<{ success: boolean; id: string }> {
  await delay(100);
  assertMasterDataPermission(type, 'delete_merge');

  const allItems = getLocalMasterDataStore();
  const index = allItems.findIndex((item) => item.id === id && item.type === type);
  if (index === -1) {
    throw new Error(`Không tìm thấy bản ghi Master Data với mã ID "${id}" để xóa.`);
  }

  const item = allItems[index]!;
  const usageCount = countExpertsUsingItem(item);

  if (usageCount > 0) {
    throw new Error(
      `Không thể xóa bản ghi "[${item.code}] ${item.name}" vì đang có ${usageCount} chuyên gia sử dụng. Vui lòng sử dụng chức năng "Gộp trùng".`,
    );
  }

  allItems.splice(index, 1);
  setLocalMasterDataStore(allItems);

  recordAuditLog({
    entityType: type,
    entityId: id,
    entityName: `[${item.code}] ${item.name}`,
    action: 'delete',
    details: {
      description: `Xóa bản ghi Master Data "${item.name}" (${item.code}) do chưa có chuyên gia nào sử dụng`,
      before: item as unknown as Record<string, unknown>,
    },
  });

  return { success: true, id };
}

/**
 * Gộp trùng Master Data:
 * - Chọn nhiều bản ghi trùng (sourceIds) gộp vào một bản ghi chuẩn (targetId).
 * - Tự động cập nhật mọi chuyên gia đang dùng giá trị cũ sang giá trị chuẩn.
 * - Xóa các bản ghi nguồn cũ sau khi gộp.
 * - Ghi Audit Log chi tiết.
 */
export async function mergeMasterData(dto: MergeMasterDataDTO): Promise<MergeResult> {
  await delay(150);
  assertMasterDataPermission(dto.type, 'delete_merge');

  const allItems = getLocalMasterDataStore();
  const targetItem = allItems.find((i) => i.id === dto.targetId && i.type === dto.type);
  if (!targetItem) {
    throw new Error(`Bản ghi đích với mã ID "${dto.targetId}" không tồn tại.`);
  }

  const sourceItems = allItems.filter(
    (i) => dto.sourceIds.includes(i.id) && i.id !== dto.targetId && i.type === dto.type,
  );
  if (sourceItems.length === 0) {
    throw new Error('Vui lòng chọn ít nhất một bản ghi nguồn cần gộp.');
  }

  const sourceNames = sourceItems.map((i) => i.name);
  const sourceIds = sourceItems.map((i) => i.id);

  // Quét và cập nhật toàn bộ chuyên gia đang sử dụng các bản ghi nguồn
  const experts = getExpertsSnapshot();
  let affectedExpertsCount = 0;

  for (const exp of experts) {
    let changed = false;
    const expRecord = exp as unknown as Record<string, unknown>;

    switch (dto.type) {
      case 'personnel_type': {
        const isMatch = sourceIds.includes(expRecord.personnelTypeId as string) ||
          sourceNames.some((n) => isDuplicateName(exp.type || '', n));
        if (isMatch) {
          expRecord.personnelTypeId = targetItem.id;
          exp.type = targetItem.name;
          changed = true;
        }
        break;
      }

      case 'contract_type': {
        const isMatch = sourceIds.includes(expRecord.contractTypeId as string) ||
          sourceNames.some((n) => isDuplicateName(exp.contract || '', n));
        if (isMatch) {
          expRecord.contractTypeId = targetItem.id;
          exp.contract = targetItem.name;
          changed = true;
        }
        break;
      }

      case 'professional_role': {
        const roleIds = (expRecord.roleIds as string[]) || [];
        const roles = (expRecord.roles as string[]) || (exp.role ? [exp.role] : []);
        const hasSourceId = roleIds.some((id) => sourceIds.includes(id));
        const hasSourceName = roles.some((r) => sourceNames.some((sn) => isDuplicateName(r, sn)));

        if (hasSourceId || hasSourceName) {
          const updatedRoleIds = Array.from(new Set(roleIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedRoles = Array.from(new Set(roles.filter((r) => !sourceNames.some((sn) => isDuplicateName(r, sn))).concat(targetItem.name)));
          expRecord.roleIds = updatedRoleIds;
          expRecord.roles = updatedRoles;
          exp.role = updatedRoles[0] || targetItem.name;
          changed = true;
        }
        break;
      }

      case 'specialization': {
        const specIds = (expRecord.specializationIds as string[]) || [];
        const specs = exp.specialization || [];
        const hasSource = specIds.some((id) => sourceIds.includes(id)) ||
          specs.some((s) => sourceNames.some((sn) => isDuplicateName(s, sn)));

        if (hasSource) {
          const updatedSpecIds = Array.from(new Set(specIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedSpecs = Array.from(new Set(specs.filter((s) => !sourceNames.some((sn) => isDuplicateName(s, sn))).concat(targetItem.name)));
          expRecord.specializationIds = updatedSpecIds;
          exp.specialization = updatedSpecs;
          changed = true;
        }
        break;
      }

      case 'standard': {
        const stdIds = (expRecord.standardIds as string[]) || [];
        const stds = exp.standards || [];
        const hasSource = stdIds.some((id) => sourceIds.includes(id)) ||
          stds.some((s) => sourceNames.some((sn) => isDuplicateName(s, sn)));

        if (hasSource) {
          const updatedStdIds = Array.from(new Set(stdIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedStds = Array.from(new Set(stds.filter((s) => !sourceNames.some((sn) => isDuplicateName(s, sn))).concat(targetItem.name)));
          expRecord.standardIds = updatedStdIds;
          exp.standards = updatedStds;
          changed = true;
        }
        break;
      }

      case 'training_course': {
        const trnIds = (expRecord.trainingIds as string[]) || [];
        const trns = exp.training || [];
        const hasSource = trnIds.some((id) => sourceIds.includes(id)) ||
          trns.some((t) => sourceNames.some((sn) => isDuplicateName(t, sn)));

        if (hasSource) {
          const updatedTrnIds = Array.from(new Set(trnIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedTrns = Array.from(new Set(trns.filter((t) => !sourceNames.some((sn) => isDuplicateName(t, sn))).concat(targetItem.name)));
          expRecord.trainingIds = updatedTrnIds;
          exp.training = updatedTrns;
          changed = true;
        }
        break;
      }

      case 'certification': {
        const certIds = (expRecord.certificationIds as string[]) || [];
        const certs = exp.certifications || [];
        const hasSource = certIds.some((id) => sourceIds.includes(id)) ||
          certs.some((c) => sourceNames.some((sn) => isDuplicateName(c, sn)));

        if (hasSource) {
          const updatedCertIds = Array.from(new Set(certIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedCerts = Array.from(new Set(certs.filter((c) => !sourceNames.some((sn) => isDuplicateName(c, sn))).concat(targetItem.name)));
          expRecord.certificationIds = updatedCertIds;
          exp.certifications = updatedCerts;
          changed = true;
        }
        break;
      }

      case 'skill': {
        const skIds = (expRecord.skillIds as string[]) || [];
        const sks = exp.skills || [];
        const hasSource = skIds.some((id) => sourceIds.includes(id)) ||
          sks.some((s) => sourceNames.some((sn) => isDuplicateName(s, sn)));

        if (hasSource) {
          const updatedSkIds = Array.from(new Set(skIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedSks = Array.from(new Set(sks.filter((s) => !sourceNames.some((sn) => isDuplicateName(s, sn))).concat(targetItem.name)));
          expRecord.skillIds = updatedSkIds;
          exp.skills = updatedSks;
          changed = true;
        }
        break;
      }

      case 'certification_standard': {
        const csIds = (expRecord.certificationStandardIds as string[]) || [];
        const css = exp.certificationStandards || [];
        const hasSource = csIds.some((id) => sourceIds.includes(id)) ||
          css.some((s) => sourceNames.some((sn) => isDuplicateName(s, sn)));

        if (hasSource) {
          const updatedCsIds = Array.from(new Set(csIds.filter((id) => !sourceIds.includes(id)).concat(targetItem.id)));
          const updatedCss = Array.from(new Set(css.filter((s) => !sourceNames.some((sn) => isDuplicateName(s, sn))).concat(targetItem.name)));
          expRecord.certificationStandardIds = updatedCsIds;
          exp.certificationStandards = updatedCss;
          changed = true;
        }
        break;
      }
    }

    if (changed) {
      exp.updatedAt = new Date().toISOString();
      saveExpertDirectly(exp);
      affectedExpertsCount++;
    }
  }

  // Xóa các bản ghi nguồn khỏi kho Master Data
  const remainingItems = allItems.filter((i) => !sourceIds.includes(i.id));
  setLocalMasterDataStore(remainingItems);

  // Ghi nhật ký Audit Log
  recordAuditLog({
    entityType: dto.type,
    entityId: targetItem.id,
    entityName: `[${targetItem.code}] ${targetItem.name}`,
    action: 'merge',
    details: {
      description: `Gộp ${sourceItems.length} bản ghi trùng [${sourceItems.map((s) => `"${s.name}"`).join(', ')}] vào bản ghi chuẩn "${targetItem.name}". Đã tự động cập nhật ${affectedExpertsCount} chuyên gia liên quan.`,
      metadata: {
        mergedSourceIds: sourceIds,
        mergedSourceNames: sourceNames,
        affectedExpertsCount,
      },
    },
  });

  return {
    success: true,
    targetItem,
    mergedCount: sourceItems.length,
    affectedExpertsCount,
  };
}

/**
 * Lấy danh sách options cho các form chọn (dropdown / multi-select)
 * - Chỉ trả về các bản ghi đang ở trạng thái 'active'
 * - Nếu có truyền currentSelectedIds (các giá trị cũ mà hồ sơ chuyên gia đang dùng),
 *   các bản ghi đó vẫn được đưa vào kết quả dù đang ở trạng thái 'inactive' để không bị mất hiển thị!
 */
/**
 * Lấy danh sách options cho các form chọn (dropdown / multi-select)
 * - Trả về danh sách bản ghi sắp xếp theo tên A-Z
 */
export function getActiveMasterDataOptions(
  type: MasterDataType,
  _currentSelectedIds: string[] = [],
): {
  label: string;
  value: string;
  name: string;
  code: string;
  durationValue?: number;
  durationUnit?: 'day' | 'month' | 'year';
}[] {
  const allItems = getLocalMasterDataStore();
  const list = allItems.filter((i) => i.type === type);

  // Sắp xếp A-Z theo tên
  list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  return list.map((i) => {
    let label = `${i.name} (${i.code})`;
    if (type === 'contract_type') {
      if (i.durationValue && i.durationUnit) {
        const unit = i.durationUnit === 'day' ? 'Ngày' : i.durationUnit === 'month' ? 'Tháng' : 'Năm';
        label = `${i.name} (${i.code}) - Thời hạn: ${i.durationValue} ${unit}`;
      } else {
        label = `${i.name} (${i.code}) - Không thời hạn`;
      }
    }
    return {
      label,
      value: i.id,
      name: i.name,
      code: i.code,
      durationValue: i.durationValue,
      durationUnit: i.durationUnit,
    };
  });
}

/**
 * Xuất danh sách Master Data ra file Excel (.xlsx)
 * Bảng chỉ gồm các cột cần thiết (bỏ Thứ tự, Trạng thái, Số chuyên gia đang dùng)
 */
export async function exportMasterDataToExcel(type: MasterDataType): Promise<Blob> {
  await delay(80);
  assertMasterDataPermission(type, 'import_export');

  const allItems = getLocalMasterDataStore();
  const list = allItems.filter((i) => i.type === type);
  list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  const rows =
    type === 'certification_standard'
      ? list.map((item, idx) => ({
          STT: idx + 1,
          'Mã': item.code,
          'Tên chuẩn mực': item.name,
          'Tên sản phẩm': item.productName || '',
          'Yêu cầu': item.requirement || '',
          'Chu kỳ': item.cycle ?? 0,
          'Loại': item.cycleUnit || 'DAY',
          'Ngày cảnh báo': item.warningDays ?? 0,
          'Phân loại (Type)': (item.applicableTypes || []).join(', '),
          'Mô tả': item.description || '',
          'Ngày tạo': item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : '',
          'Ngày cập nhật': item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('vi-VN') : '',
        }))
      : list.map((item, idx) => ({
          STT: idx + 1,
          'Mã danh mục': item.code,
          'Tên danh mục': item.name,
          'Mô tả': item.description || '',
          'Ngày tạo': item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : '',
          'Ngày cập nhật': item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('vi-VN') : '',
        }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'MasterData');

  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/**
 * Import danh sách Master Data từ file Excel
 */
export async function importMasterDataFromExcel(
  type: MasterDataType,
  file: File,
): Promise<{ successCount: number; errorCount: number; errors: string[] }> {
  await delay(150);
  const caller = assertMasterDataPermission(type, 'import_export');

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel không có sheet dữ liệu nào.');
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    throw new Error('Không thể đọc dữ liệu sheet Excel.');
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);
  if (!rows || rows.length === 0) {
    throw new Error('File Excel không chứa dòng dữ liệu nào.');
  }

  const allItems = getLocalMasterDataStore();
  let successCount = 0;
  const errors: string[] = [];

  const prefixMap: Record<string, string> = {
    contract_type: 'HD',
    professional_role: 'VT',
    specialization: 'LV',
    standard: 'TC',
    training_course: 'DT',
    certification: 'CC',
    skill: 'KN',
    certification_standard: 'CM',
    personnel_type: 'HD',
  };
  const prefix = prefixMap[type] || 'MD';

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const rowNum = i + 2;

    const rawCode = (row['Mã danh mục'] || row['Mã'] || row['Code'] || '') as string;
    const rawName = (row['Tên danh mục'] || row['Tên chuẩn mực'] || row['Tên'] || row['Name'] || '') as string;
    const rawDesc = (row['Mô tả'] || row['Description'] || '') as string;

    const name = String(rawName).trim();
    if (!name) {
      errors.push(`Dòng ${rowNum}: Bỏ qua vì thiếu Tên danh mục.`);
      continue;
    }

    let code = String(rawCode).trim().toUpperCase();
    if (!code) {
      code = `${prefix}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    }

    // Kiểm tra trùng Mã trong module
    const isCodeTaken = allItems.some((item) => item.type === type && item.code === code);
    if (isCodeTaken) {
      errors.push(`Dòng ${rowNum}: Bỏ qua vì Mã "${code}" đã tồn tại.`);
      continue;
    }

    // Kiểm tra trùng Tên trong module
    const isNameDuplicate = allItems.some((item) => item.type === type && isDuplicateName(item.name, name));
    if (isNameDuplicate) {
      errors.push(`Dòng ${rowNum}: Bỏ qua vì Tên "${name}" đã tồn tại hoặc trùng lặp không dấu.`);
      continue;
    }

    const now = new Date().toISOString();
    const rawCycleUnit = String(row['Loại'] || 'DAY').trim().toUpperCase();
    const rawTypes = String(row['Phân loại (Type)'] || row['Type'] || '').trim();
    const newItem: MasterDataItem = {
      id: `md-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      code,
      name,
      normalizedName: normalizeVietnameseText(name),
      description: String(rawDesc).trim(),
      ...(type === 'certification_standard'
        ? {
            productName: String(row['Tên sản phẩm'] || '').trim(),
            requirement: String(row['Yêu cầu'] || '').trim(),
            cycle: Math.max(0, Number.parseInt(String(row['Chu kỳ'] ?? '0'), 10) || 0),
            cycleUnit:
              rawCycleUnit === 'MONTH' || rawCycleUnit === 'YEAR' ? rawCycleUnit : 'DAY',
            warningDays: Math.max(0, Number.parseInt(String(row['Ngày cảnh báo'] ?? '0'), 10) || 0),
            applicableTypes: rawTypes
              ? rawTypes
                  .split(/[,|]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
            subGroups: [],
          }
        : {}),
      createdBy: caller.fullName || caller.username,
      updatedBy: caller.fullName || caller.username,
      createdAt: now,
      updatedAt: now,
    };

    allItems.push(newItem);
    successCount++;
  }

  if (successCount > 0) {
    setLocalMasterDataStore(allItems);
    recordAuditLog({
      entityType: type,
      entityId: `import-${Date.now()}`,
      entityName: `Import Excel (${type})`,
      action: 'create',
      details: {
        description: `Import thành công ${successCount} bản ghi từ file Excel "${file.name}". Bỏ qua ${errors.length} dòng lỗi.`,
        metadata: { successCount, errorCount: errors.length },
      },
    });
  }

  return {
    successCount,
    errorCount: errors.length,
    errors,
  };
}
