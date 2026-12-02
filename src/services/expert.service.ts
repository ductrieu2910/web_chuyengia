import { codes } from '../mock/codes';
import { getRandomExpertCode, mockExperts } from '../mock/experts';
import type { ExpertCode } from '../types/code';
import type {
  CreateBasicExpertDTO,
  CreateExpertDTO,
  CreateExpertResult,
  CreateExpertWithAccountDTO,
  Expert,
  ExpertActivity,
  ExpertCodeItem,
  GetExpertsParams,
  GetExpertsResponse,
  UpdateExpertDTO,
} from '../types/expert';
import type { Permission, UserAccount } from '../types/auth';
import { delay } from '../utils/delay';
import { assertPermission, ForbiddenError, getStoredCurrentUser } from '../utils/rbac';
import { isDuplicateName } from '../utils/textNormalize';
import { cancelPendingRequestsByExpertId } from './profileRequest.service';
import { lockUserByExpertId } from './user.service';
import dayjs from 'dayjs';
import { getLocalMasterDataStore } from './masterData.service';
import { getLocalUsersStore, normalizePhoneNumber, setLocalUsersStore } from './auth.service';

/**
 * Kiểm tra quyền truy cập module Chuyên gia:
 * - Superadmin TUYỆT ĐỐI KHÔNG có quyền truy cập hoặc quản lý Danh sách chuyên gia (ném lỗi 403 Forbidden).
 * - Quyền quản lý chuyên gia thuộc về Admin (được cấp module experts).
 */
function assertAdminExpertAccess(permission: Permission | Permission[]): void {
  const currentUser = getStoredCurrentUser();
  if (currentUser?.role === 'superadmin') {
    throw new ForbiddenError(
      '403 Forbidden: Tài khoản Superadmin không có quyền truy cập hoặc quản lý module Danh sách chuyên gia. Việc quản lý danh sách chuyên gia thuộc về Admin.',
    );
  }
  assertPermission(permission);
}

/**
 * Bảng ánh xạ chuyển đổi các mã ngành định dạng cũ (VSIC hoặc text tự do)
 * sang mã classCode chuẩn của module Quản lý code (ANZSIC/ISIC 4 chữ số).
 */
export const LEGACY_CODE_MAPPING: Record<string, string> = {
  '6201': '7000', // Lập trình máy vi tính -> Dịch vụ thiết kế hệ thống máy tính
  '6202': '7000', // Tư vấn máy tính & quản trị hệ thống -> Dịch vụ thiết kế hệ thống máy tính
  '7020': '6962', // Hoạt động tư vấn quản lý -> Dịch vụ tư vấn quản lý
  '1051': '1133', // Chế biến sữa -> Sản xuất sản phẩm từ sữa
  '2100': '1841', // Sản xuất thuốc, hóa dược -> Sản xuất dược phẩm
  '4100': '3011', // Xây dựng nhà các loại -> Xây dựng căn hộ
};

export interface CodeRowMigrationReport {
  totalExperts: number;
  totalRows: number;
  migratedCount: number;
  alreadyStandardCount: number;
  unmatchedRows: Array<{
    expertId: string;
    expertName: string;
    rowId: string;
    originalCode: string;
  }>;
}

/**
 * Hàm chuẩn hóa một giá trị code cũ về mã classCode chuẩn của Quản lý code.
 */
export function normalizeCodeValue(rawCode: string): string {
  if (!rawCode) return rawCode;
  const trimmed = rawCode.trim();

  // 1. Nếu đã là classCode 4 chữ số hợp lệ trong danh mục
  const directMatch = codes.find((c) => c.classCode === trimmed);
  if (directMatch) return directMatch.classCode;

  // 2. Trích xuất dãy số từ chuỗi (ví dụ: 'J6201 - Lập trình' -> '6201', '70.20' -> '7020')
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits) {
    const digitMatch = codes.find((c) => c.classCode === digits);
    if (digitMatch) return digitMatch.classCode;

    if (LEGACY_CODE_MAPPING[digits]) {
      return LEGACY_CODE_MAPPING[digits];
    }
  }

  // 3. Tìm theo tên tiếng Việt hoặc tên tiếng Anh trong chuỗi
  const lower = trimmed.toLowerCase();
  const nameMatch = codes.find(
    (c) =>
      (c.vietnameseName && lower.includes(c.vietnameseName.toLowerCase())) ||
      (c.className && lower.includes(c.className.toLowerCase())),
  );
  if (nameMatch) return nameMatch.classCode;

  // Giữ nguyên chuỗi gốc nếu không thể khớp
  return trimmed;
}

export interface ApprovedCodeInfo {
  classCode: string;
  name: string;
  label: string;
}

/**
 * Lấy danh sách toàn bộ các mã ngành (Code) ĐÃ ĐƯỢC PHÊ DUYỆT của chuyên gia.
 * Nguồn dữ liệu duy nhất và đồng nhất cho cả phía User và phía Admin.
 * Không bao gồm các code đang ở trạng thái nháp (draft), chờ duyệt (pending) hoặc từ chối (rejected).
 */
export function getExpertApprovedCodes(
  expert?: Expert | null,
  allCodesList: ExpertCode[] = codes,
): ApprovedCodeInfo[] {
  if (!expert) return [];

  const approvedClassCodesSet = new Set<string>();

  // 1. Lấy từ approvedCodes (nếu có)
  if (expert.approvedCodes && Array.isArray(expert.approvedCodes)) {
    expert.approvedCodes.forEach((c) => {
      if (c) approvedClassCodesSet.add(normalizeCodeValue(c));
    });
  }

  // 2. Lấy từ các dòng codeRows đã được phê duyệt (status === 'approved')
  if (expert.codeRows && Array.isArray(expert.codeRows)) {
    expert.codeRows
      .filter((r) => r.status === 'approved')
      .forEach((r) => {
        if (r.code) approvedClassCodesSet.add(normalizeCodeValue(r.code));
      });
  }

  // 3. Dự phòng trường hợp mã cũ trong expert.code
  if (expert.code?.classCode) {
    approvedClassCodesSet.add(normalizeCodeValue(expert.code.classCode));
  }

  const result: ApprovedCodeInfo[] = [];
  for (const classCode of approvedClassCodesSet) {
    if (!classCode) continue;
    const matched = allCodesList.find((c) => c.classCode === classCode);
    const name = matched?.vietnameseName || matched?.className || classCode;
    result.push({
      classCode,
      name,
      label: `${classCode} - ${name}`,
    });
  }

  return result;
}

// In-memory expert storage, initialized as a clone of mockExperts
let expertsStore: Expert[] = JSON.parse(JSON.stringify(mockExperts));

/**
 * Thực hiện migration toàn bộ codeRows và trường code cũ trong expertsStore
 */
export function migrateAllExpertCodeRows(): CodeRowMigrationReport {
  let totalRows = 0;
  let migratedCount = 0;
  let alreadyStandardCount = 0;
  const unmatchedRows: CodeRowMigrationReport['unmatchedRows'] = [];

  for (const exp of expertsStore) {
    if (!exp.codeRows) {
      exp.codeRows = [];
    }

    // Nếu chuyên gia có trường code cũ mà trong codeRows chưa có, bổ sung một dòng approved để không mất dữ liệu
    if (exp.code?.classCode) {
      const legacyClassCode = normalizeCodeValue(exp.code.classCode);
      const existsInRows = exp.codeRows.some(
        (r) => normalizeCodeValue(r.code) === legacyClassCode,
      );
      if (!existsInRows) {
        exp.codeRows.push({
          id: `cr-migrated-${exp.id}`,
          standard: exp.standards?.[0] || 'ISO 9001',
          role: exp.role || 'Chuyên gia đánh giá',
          code: legacyClassCode,
          evaluationMethod: 'Hồ sơ năng lực chuyên gia đã xác thực',
          status: 'approved',
          createdAt: new Date().toISOString(),
        });
      }
    }

    for (const row of exp.codeRows) {
      totalRows++;
      const original = row.code;
      const normalized = normalizeCodeValue(original);

      const isValidClassCode = codes.some((c) => c.classCode === normalized);
      if (isValidClassCode) {
        if (original === normalized) {
          alreadyStandardCount++;
        } else {
          row.code = normalized;
          migratedCount++;
        }
      } else {
        unmatchedRows.push({
          expertId: exp.id,
          expertName: exp.expertName,
          rowId: row.id,
          originalCode: original,
        });
      }
    }

    // Đồng bộ danh sách approvedCodes cho chuyên gia
    const approvedCodesList = exp.codeRows
      .filter((r) => r.status === 'approved')
      .map((r) => normalizeCodeValue(r.code));
    exp.approvedCodes = Array.from(new Set(approvedCodesList));
  }

  return {
    totalExperts: expertsStore.length,
    totalRows,
    migratedCount,
    alreadyStandardCount,
    unmatchedRows,
  };
}

// Tự động chạy migration khi khởi tạo service
migrateAllExpertCodeRows();

// Flag to simulate network/server errors
let isSimulateError = false;

/**
 * Bật/tắt chế độ giả lập lỗi cho tất cả các service call.
 */
export function setSimulateError(enable: boolean): void {
  isSimulateError = enable;
}

/**
 * Lấy trạng thái hiện tại của cờ giả lập lỗi.
 */
export function getSimulateError(): boolean {
  return isSimulateError;
}

/**
 * Kiểm tra và ném lỗi nếu chế độ giả lập lỗi đang bật.
 */
function checkSimulatedError(): void {
  if (isSimulateError) {
    throw new Error('Lỗi giả lập từ hệ thống: Không thể hoàn tất thao tác vào lúc này.');
  }
}

/**
 * Khôi phục danh sách chuyên gia về lại 40 dữ liệu mock ban đầu.
 */
export function resetExperts(): void {
  expertsStore = JSON.parse(JSON.stringify(mockExperts));
}

/**
 * Cập nhật toàn bộ danh sách chuyên gia trong bộ nhớ (dùng cho migration / rollback)
 */
export function setExpertsStore(newStore: Expert[]): void {
  expertsStore = JSON.parse(JSON.stringify(newStore));
}

/**
 * Lấy bản sao danh sách chuyên gia hiện tại trong bộ nhớ (dành cho dashboard & kiểm tra).
 */
export function getExpertsSnapshot(): Expert[] {
  return JSON.parse(JSON.stringify(expertsStore));
}

/**
 * Lấy trực tiếp thông tin chuyên gia trong bộ nhớ (dành cho module duyệt yêu cầu)
 */
export function getExpertDirectly(id: string): Expert | undefined {
  const expert = expertsStore.find((item) => item.id === id);
  return expert ? JSON.parse(JSON.stringify(expert)) : undefined;
}

/**
 * Lưu trực tiếp thông tin chuyên gia vào bộ nhớ sau khi duyệt thay đổi
 */
export function saveExpertDirectly(updatedExpert: Expert): void {
  const index = expertsStore.findIndex((item) => item.id === updatedExpert.id);
  if (index !== -1) {
    expertsStore[index] = JSON.parse(JSON.stringify(updatedExpert));
  }
}

/**
 * Thêm hoạt động trực tiếp vào hồ sơ chuyên gia
 */
export function addExpertActivityDirectly(
  expertId: string,
  title: string,
  description: string,
  date?: string,
): ExpertActivity | null {
  const expert = expertsStore.find((item) => item.id === expertId);
  if (!expert) return null;
  return addStatusActivity(expert, title, description, date);
}

/**
 * Lấy danh sách chuyên gia đang gán mã ngành theo classCode.
 */
export async function getExpertsByCode(classCode: string): Promise<Expert[]> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();
  const list = expertsStore.filter((exp) => {
    if (exp.code?.classCode === classCode) return true;
    if (exp.approvedCodes?.includes(classCode)) return true;
    return (exp.codeRows || []).some(
      (r) => r.status === 'approved' && normalizeCodeValue(r.code) === classCode,
    );
  });
  return JSON.parse(JSON.stringify(list));
}

/**
 * Helper thêm một hoạt động (Activity) mới vào danh sách activities của chuyên gia.
 * Đảm bảo: "Mỗi thao tác đổi status phải thêm 1 activity mới".
 */
function addStatusActivity(
  expert: Expert,
  title: string,
  description: string,
  date?: string,
): ExpertActivity {
  const newActivity: ExpertActivity = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    date: date || new Date().toISOString(),
    description,
  };

  if (!expert.activities) {
    expert.activities = [];
  }
  expert.activities.unshift(newActivity);
  return newActivity;
}

/**
 * Tìm kiếm và phân trang danh sách chuyên gia theo nhiều tiêu chí.
 */
export async function getExperts(params: GetExpertsParams = {}): Promise<GetExpertsResponse> {
  await delay();
  assertAdminExpertAccess(['expert:manage', 'expert:view_all']);
  checkSimulatedError();

  let filtered = expertsStore.filter((item) => !item.isDeleted);

  // 1. Lọc theo từ khóa (keyword): tìm trong tên, email, phone, role, mã ngành nghề
  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    filtered = filtered.filter((item) => {
      const matchName = item.expertName.toLowerCase().includes(q);
      const matchEmail = item.email.toLowerCase().includes(q);
      const matchPhone = item.phone.toLowerCase().includes(q);
      const matchRole = item.role.toLowerCase().includes(q);
      const matchClassCode = item.code?.classCode?.toLowerCase().includes(q) ?? false;
      const matchClassName = item.code?.className?.toLowerCase().includes(q) ?? false;
      const matchVnName = item.code?.vietnameseName?.toLowerCase().includes(q) ?? false;

      return (
        matchName ||
        matchEmail ||
        matchPhone ||
        matchRole ||
        matchClassCode ||
        matchClassName ||
        matchVnName
      );
    });
  }

  // 2. Lọc theo hình thức làm việc (type)
  if (params.type && params.type !== 'all') {
    const types = Array.isArray(params.type) ? params.type : [params.type];
    if (types.length > 0 && !types.includes('all')) {
      filtered = filtered.filter((item) =>
        types.some(
          (t) =>
            item.personnelTypeId === t ||
            item.type === t ||
            (item.type ? isDuplicateName(item.type, t) : false),
        ),
      );
    }
  }

  // 3. Lọc theo loại hợp đồng (contract)
  if (params.contract && params.contract !== 'all') {
    const contracts = Array.isArray(params.contract) ? params.contract : [params.contract];
    if (contracts.length > 0 && !contracts.includes('all')) {
      filtered = filtered.filter((item) =>
        contracts.some(
          (c) =>
            item.contractTypeId === c ||
            item.contract === c ||
            (item.contract ? isDuplicateName(item.contract, c) : false) ||
            (item.type ? isDuplicateName(item.type, c) : false),
        ),
      );
    }
  }

  // 4. Lọc theo lĩnh vực chuyên môn (specialization)
  if (params.specialization && params.specialization !== 'all') {
    const specs = Array.isArray(params.specialization) ? params.specialization : [params.specialization];
    if (specs.length > 0 && !specs.includes('all')) {
      filtered = filtered.filter((item) =>
        specs.some(
          (spec) =>
            item.specializationIds?.includes(spec) ||
            item.specialization.some(
              (s) => s.toLowerCase() === spec.toLowerCase() || isDuplicateName(s, spec),
            ),
        ),
      );
    }
  }

  // 5. Lọc theo tiêu chuẩn (standards)
  if (params.standards && params.standards !== 'all') {
    const stdList = Array.isArray(params.standards) ? params.standards : [params.standards];
    if (stdList.length > 0 && !stdList.includes('all')) {
      filtered = filtered.filter((item) =>
        stdList.some(
          (std) =>
            item.standardIds?.includes(std) ||
            item.standards.some((s) => s.toLowerCase() === std.toLowerCase() || isDuplicateName(s, std)),
        ),
      );
    }
  }

  // 6. Lọc theo vai trò (role)
  if (params.role && params.role !== 'all') {
    const roleList = Array.isArray(params.role) ? params.role : [params.role];
    if (roleList.length > 0 && !roleList.includes('all')) {
      filtered = filtered.filter((item) =>
        roleList.some(
          (r) =>
            item.roleIds?.includes(r) ||
            item.roles?.some((roleItem) => isDuplicateName(roleItem, r)) ||
            item.role === r ||
            isDuplicateName(item.role, r),
        ),
      );
    }
  }

  // 7. Lọc theo khóa đào tạo/bồi dưỡng (trainingCourses)
  if (params.trainingCourses && params.trainingCourses !== 'all') {
    const courses = Array.isArray(params.trainingCourses) ? params.trainingCourses : [params.trainingCourses];
    if (courses.length > 0 && !courses.includes('all')) {
      filtered = filtered.filter((item) =>
        courses.some(
          (c) =>
            item.trainingCourseIds?.includes(c) ||
            item.trainingIds?.includes(c) ||
            item.training?.some((t) => isDuplicateName(t, c)),
        ),
      );
    }
  }

  // 8. Lọc theo chứng chỉ chuyên nghiệp (certifications)
  if (params.certifications && params.certifications !== 'all') {
    const certs = Array.isArray(params.certifications) ? params.certifications : [params.certifications];
    if (certs.length > 0 && !certs.includes('all')) {
      filtered = filtered.filter((item) =>
        certs.some(
          (c) =>
            item.certificationIds?.includes(c) ||
            item.certifications?.some((cert) => isDuplicateName(cert, c)),
        ),
      );
    }
  }

  // 9. Lọc theo kỹ năng chuyên môn (skills)
  if (params.skills && params.skills !== 'all') {
    const skillList = Array.isArray(params.skills) ? params.skills : [params.skills];
    if (skillList.length > 0 && !skillList.includes('all')) {
      filtered = filtered.filter((item) =>
        skillList.some(
          (s) =>
            item.skillIds?.includes(s) ||
            item.skills?.some((sk) => isDuplicateName(sk, s)),
        ),
      );
    }
  }

  // 10. Lọc theo mã code đã được duyệt (codes)
  if (params.codes && params.codes !== 'all') {
    const codeList = Array.isArray(params.codes) ? params.codes : [params.codes];
    if (codeList.length > 0 && !codeList.includes('all')) {
      filtered = filtered.filter((item) => {
        const approvedCodes = getExpertApprovedCodes(item);
        return codeList.some((cd) =>
          approvedCodes.some(
            (info) =>
              info.classCode.toLowerCase() === cd.toLowerCase() ||
              info.name.toLowerCase().includes(cd.toLowerCase()),
          ),
        );
      });
    }
  }

  // 11. Lọc theo trạng thái (status)
  if (params.status && params.status !== 'all') {
    filtered = filtered.filter((item) => item.status === params.status);
  }

  // 8. Sắp xếp (sorting)
  if (params.sortField) {
    const field = params.sortField;
    const isDesc = params.sortOrder === 'descend' || params.sortOrder === 'desc';

    filtered.sort((a, b) => {
      const valA = (a as unknown as Record<string, unknown>)[field];
      const valB = (b as unknown as Record<string, unknown>)[field];

      if (valA === undefined || valA === null) return isDesc ? 1 : -1;
      if (valB === undefined || valB === null) return isDesc ? -1 : 1;

      if (typeof valA === 'string' && typeof valB === 'string') {
        const cmp = valA.localeCompare(valB, 'vi');
        return isDesc ? -cmp : cmp;
      }
      if (typeof valA === 'number' && typeof valB === 'number') {
        return isDesc ? valB - valA : valA - valB;
      }
      if (valA < valB) return isDesc ? 1 : -1;
      if (valA > valB) return isDesc ? -1 : 1;
      return 0;
    });
  } else {
    // Mặc định sắp xếp ngày tạo mới nhất lên đầu
    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // 9. Phân trang (pagination)
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const total = filtered.length;
  const totalPages = Math.ceil(total / pageSize);
  const startIndex = (page - 1) * pageSize;
  const data = filtered.slice(startIndex, startIndex + pageSize);

  return {
    data,
    total,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Lấy chi tiết thông tin một chuyên gia theo ID.
 */
export async function getExpert(id: string): Promise<Expert> {
  await delay();
  checkSimulatedError();

  const currentUser = getStoredCurrentUser();
  if (currentUser?.role === 'user') {
    if (currentUser.expertId !== id) {
      throw new ForbiddenError(
        `Từ chối (403): Chuyên gia chỉ có quyền xem hồ sơ của chính mình (${currentUser.expertId}).`,
      );
    }
  } else {
    assertAdminExpertAccess(['expert:manage', 'expert:view_all']);
  }

  const expert = expertsStore.find((item) => item.id === id);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}".`);
  }

  return JSON.parse(JSON.stringify(expert));
}

export const getExpertById = getExpert;

/**
 * Kiểm tra định dạng số điện thoại Việt Nam (10 chữ số, đầu số hợp lệ)
 */
export function validateVietnamesePhone(phone: string): boolean {
  if (!phone) return false;
  const digits = phone.replace(/[^0-9]/g, '');
  if (/^0[35789][0-9]{8}$/.test(digits)) return true;
  if (/^84[35789][0-9]{8}$/.test(digits)) return true;
  return false;
}

/**
 * Mật khẩu ban đầu mặc định cho tài khoản chuyên gia mới tạo hoặc đặt lại mật khẩu
 */
export const DEFAULT_INITIAL_PASSWORD = 'password123';

/**
 * Lấy mật khẩu khởi tạo cho chuyên gia (mặc định cố định: password123)
 */
export function generateSecurePassword(): string {
  return DEFAULT_INITIAL_PASSWORD;
}

/**
 * Tạo mới Chuyên gia và Tài khoản User trong cùng MỘT TRANSACTION:
 * - Kiểm tra trùng lặp email và SĐT trên toàn hệ thống
 * - Tự sinh mật khẩu ban đầu
 * - Tạo cả 2 bản ghi hoặc hủy toàn bộ nếu lỗi
 */
export async function createExpertWithAccount(
  payload: CreateExpertWithAccountDTO,
): Promise<CreateExpertResult> {
  await delay(250);
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expertName = (payload.expertName || '').trim();
  const personalEmail = (payload.personalEmail || '').trim().toLowerCase();
  const companyEmail = (payload.companyEmail || '').trim().toLowerCase();
  const phone = (payload.phone || '').trim();

  if (!expertName || expertName.length < 3) {
    throw new Error('Họ tên chuyên gia tối thiểu 3 ký tự!');
  }

  // 1. Kiểm tra định dạng Email
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!personalEmail || !emailRegex.test(personalEmail)) {
    throw new Error('Email cá nhân không đúng định dạng!');
  }
  if (companyEmail && !emailRegex.test(companyEmail)) {
    throw new Error('Email công ty không đúng định dạng!');
  }
  if (companyEmail && personalEmail === companyEmail) {
    throw new Error('Email cá nhân và Email công ty không được giống nhau.');
  }

  // 2. Kiểm tra định dạng Số điện thoại Việt Nam
  if (!validateVietnamesePhone(phone)) {
    throw new Error(
      'Số điện thoại không đúng định dạng số điện thoại Việt Nam (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09 hoặc +84)!',
    );
  }

  const phoneNorm = normalizePhoneNumber(phone);
  const users = getLocalUsersStore();

  // 3. Kiểm tra trùng lặp Email và SĐT trên toàn bộ hệ thống (Users & Experts)
  const checkEmailExists = (eToCheck: string) => {
    const matchUser = users.some((u) => {
      const uPers = (u.personalEmail || u.email || '').toLowerCase();
      const uComp = (u.companyEmail || '').toLowerCase();
      return uPers === eToCheck || uComp === eToCheck;
    });
    if (matchUser) return true;

    const matchExp = expertsStore.some((exp) => {
      if (exp.isDeleted) return false;
      const expPers = (exp.personalEmail || exp.email || '').toLowerCase();
      const expComp = (exp.companyEmail || '').toLowerCase();
      return expPers === eToCheck || expComp === eToCheck;
    });
    return matchExp;
  };

  if (checkEmailExists(personalEmail)) {
    throw new Error(`Email cá nhân "${personalEmail}" đã tồn tại trong hệ thống. Vui lòng sử dụng email khác!`);
  }
  if (companyEmail && checkEmailExists(companyEmail)) {
    throw new Error(`Email công ty "${companyEmail}" đã tồn tại trong hệ thống. Vui lòng sử dụng email khác!`);
  }

  const checkPhoneExists = (pToCheckNorm: string) => {
    const matchUser = users.some((u) => u.phone && normalizePhoneNumber(u.phone) === pToCheckNorm);
    if (matchUser) return true;
    const matchExp = expertsStore.some(
      (exp) => !exp.isDeleted && exp.phone && normalizePhoneNumber(exp.phone) === pToCheckNorm,
    );
    return matchExp;
  };

  if (checkPhoneExists(phoneNorm)) {
    throw new Error(`Số điện thoại "${phone}" đã tồn tại trong hệ thống. Vui lòng sử dụng số điện thoại khác!`);
  }

  // 4. Sinh ID duy nhất cho Expert và User
  let maxExpNum = 0;
  for (const exp of expertsStore) {
    const match = exp.id.match(/^EXP-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (num > maxExpNum) maxExpNum = num;
    }
  }
  const nextExpId = `EXP-${String(maxExpNum + 1).padStart(3, '0')}`;

  let maxUserNum = 0;
  for (const u of users) {
    const match = u.id.match(/^USR-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (num > maxUserNum) maxUserNum = num;
    }
  }
  const nextUserId = `USR-${String(maxUserNum + 1).padStart(3, '0')}`;

  const now = new Date().toISOString();
  const initialPassword = generateSecurePassword();

  // Tự sinh username không trùng
  const baseUsername = 'user_' + personalEmail.split('@')[0]!.replace(/[^a-z0-9_]/g, '_');
  let finalUsername = baseUsername;
  let counter = 1;
  while (users.some((u) => u.username.toLowerCase() === finalUsername.toLowerCase())) {
    finalUsername = `${baseUsername}_${counter++}`;
  }

  // 5. Atomic Transaction: Tạo UserAccount & Expert
  const newAccount: UserAccount = {
    id: nextUserId,
    username: finalUsername,
    password: initialPassword,
    fullName: expertName,
    email: personalEmail,
    personalEmail,
    companyEmail: companyEmail || undefined,
    phone,
    role: 'user',
    status: 'active',
    expertId: nextExpId,
    mustChangePassword: true,
    createdBy: getStoredCurrentUser()?.id || 'SYSTEM',
    createdAt: now,
    updatedAt: now,
  };

  // 5. Tự động liên kết Loại hợp đồng với Master Data & tính thời hạn hợp đồng
  const allMasterData = getLocalMasterDataStore();
  const contractTypes = allMasterData.filter((i) => i.type === 'contract_type');
  const matchedContract = contractTypes.find(
    (c) =>
      c.id === payload.contractTypeId ||
      c.name === payload.contract ||
      isDuplicateName(c.name, payload.contract || ''),
  );

  const finalContractName = matchedContract?.name || payload.contract || 'Hợp đồng lao động';
  const finalContractTypeId = matchedContract?.id || payload.contractTypeId;
  const finalStartDate = payload.contractStartDate || now.split('T')[0]!;

  let finalEndDate = payload.contractEndDate;
  if (!finalEndDate && matchedContract?.durationValue && matchedContract?.durationUnit) {
    const startD = dayjs(finalStartDate);
    if (startD.isValid()) {
      finalEndDate = startD
        .add(matchedContract.durationValue, matchedContract.durationUnit)
        .format('YYYY-MM-DD');
    }
  }

  const newExpert: Expert = {
    id: nextExpId,
    userId: nextUserId,
    expertName,
    email: personalEmail,
    personalEmail,
    companyEmail: companyEmail || undefined,
    phone,
    workplace: payload.workplace?.trim() || '',
    contract: finalContractName,
    contractTypeId: finalContractTypeId,
    contractStartDate: finalStartDate,
    contractEndDate: finalEndDate,
    specialization: payload.specialization?.length ? payload.specialization : ['Chưa phân loại'],
    specializationIds: payload.specializationIds,
    standards: payload.standards || [],
    standardIds: payload.standardIds,
    role: payload.role || 'Chuyên gia',
    roleIds: payload.roleIds,
    roles: payload.roles,
    training: payload.training || [],
    trainingCourseIds: payload.trainingCourseIds,
    certifications: payload.certifications || [],
    certificationIds: payload.certificationIds,
    skills: payload.skills || [],
    skillIds: payload.skillIds,
    certificationStandards: payload.certificationStandards || [],
    certificationStandardIds: payload.certificationStandardIds,
    gender: payload.gender,
    dateOfBirth: payload.dateOfBirth,
    address: payload.address,
    city: payload.city,
    country: payload.country || 'Việt Nam',
    education: payload.education,
    accountStatus: 'has_account',
    status: 'active',
    manday: 0,
    codeRows: [],
    documents: [],
    experiences: [],
    activities: [],
    createdAt: now,
    updatedAt: now,
  };

  addStatusActivity(
    newExpert,
    'Khởi tạo chuyên gia & tài khoản',
    `Hồ sơ chuyên gia "${newExpert.expertName}" và tài khoản đăng nhập @${newAccount.username} được tạo đồng bộ trong cùng một transaction.`,
    now,
  );

  // Commit cả hai
  users.unshift(newAccount);
  setLocalUsersStore(users);

  expertsStore.unshift(newExpert);

  return {
    expert: JSON.parse(JSON.stringify(newExpert)),
    initialPassword,
  };
}

/**
 * Đặt lại mật khẩu ngẫu nhiên cho chuyên gia (dành cho Admin)
 */
export async function resetExpertPassword(
  expertId: string,
): Promise<{ success: boolean; newPassword: string; expertName: string; username: string }> {
  await delay(200);
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expert = expertsStore.find((e) => e.id === expertId);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${expertId}".`);
  }

  const users = getLocalUsersStore();
  const userIdx = users.findIndex((u) => u.expertId === expertId || u.id === expert.userId);
  if (userIdx === -1) {
    throw new Error(`Không tìm thấy tài khoản người dùng gắn với chuyên gia "${expert.expertName}".`);
  }

  const account = users[userIdx]!;
  const newPassword = generateSecurePassword();
  account.password = newPassword;
  account.mustChangePassword = true;
  account.updatedAt = new Date().toISOString();
  users[userIdx] = account;
  setLocalUsersStore(users);

  addStatusActivity(
    expert,
    'Đặt lại mật khẩu tài khoản',
    `Mật khẩu tài khoản @${account.username} đã được quản trị viên đặt lại ngẫu nhiên.`,
    account.updatedAt,
  );

  return {
    success: true,
    newPassword,
    expertName: expert.expertName,
    username: account.username,
  };
}

/**
 * Tạo hồ sơ chuyên gia cơ bản (dành cho Admin quản lý chuyên gia).
 * Chỉ nhập: họ tên, email, số điện thoại, đơn vị, chuyên môn chính.
 * Trạng thái khởi tạo: status='draft', accountStatus='no_account'.
 */
export async function createBasicExpert(payload: CreateBasicExpertDTO): Promise<Expert> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  let maxId = 0;
  for (const exp of expertsStore) {
    const match = exp.id.match(/^EXP-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (num > maxId) maxId = num;
    }
  }
  const nextId = `EXP-${String(maxId + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const specs = Array.isArray(payload.specialization)
    ? payload.specialization
    : [payload.specialization].filter(Boolean);

  const newExpert: Expert = {
    id: nextId,
    expertName: payload.expertName.trim(),
    email: payload.email.trim(),
    phone: payload.phone.trim(),
    workplace: payload.workplace?.trim() || '',
    specialization: specs.length > 0 ? specs : ['Chưa phân loại'],
    accountStatus: 'no_account',
    status: 'draft',
    codeRows: [],
    manday: 0,
    role: 'Chuyên gia',
    type: 'Bán thời gian',
    contract: 'Hợp đồng tư vấn',
    experience: 0,
    training: [],
    standards: [],
    documents: [],
    experiences: [],
    activities: [],
    createdAt: now,
    updatedAt: now,
  };

  addStatusActivity(
    newExpert,
    'Khởi tạo hồ sơ cơ bản',
    `Chuyên gia "${newExpert.expertName}" được thêm thông tin cơ bản để chờ cấp tài khoản.`,
    now,
  );

  expertsStore.unshift(newExpert);
  return JSON.parse(JSON.stringify(newExpert));
}

/**
 * Tự động tạo hồ sơ chuyên gia rỗng khi Admin tạo tài khoản User để user vào cập nhật
 */
export function createBlankExpertForUser(user: { id: string; fullName: string; email: string; phone?: string }): Expert {
  let maxId = 0;
  for (const exp of expertsStore) {
    const match = exp.id.match(/^EXP-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (num > maxId) maxId = num;
    }
  }
  const nextId = `EXP-${String(maxId + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const newExpert: Expert = {
    id: nextId,
    expertName: user.fullName || 'Chuyên gia mới',
    email: user.email || '',
    phone: user.phone || '',
    specialization: [],
    accountStatus: 'has_account',
    status: 'draft',
    codeRows: [],
    manday: 0,
    role: '',
    contract: '',
    experience: 0,
    training: [],
    standards: [],
    documents: [],
    experiences: [],
    activities: [],
    createdAt: now,
    updatedAt: now,
  };

  expertsStore.unshift(newExpert);
  setExpertsStore(expertsStore);
  return newExpert;
}

/**
 * Đánh dấu chuyên gia đã có tài khoản
 */
export function markExpertHasAccount(expertId: string): void {
  const expert = expertsStore.find((item) => item.id === expertId);
  if (expert) {
    expert.accountStatus = 'has_account';
  }
}

/**
 * Đồng bộ trạng thái chuyên gia khi tài khoản User liên kết bị khóa/mở khóa.
 * Khóa tài khoản -> chuyên gia chuyển sang 'suspended' (ngừng hoạt động).
 * Mở khóa tài khoản -> chuyên gia chuyển sang 'active' (hoạt động).
 */
export function syncExpertStatusFromUser(expertId: string, userStatus: 'active' | 'locked'): void {
  const expert = expertsStore.find((item) => item.id === expertId);
  if (!expert || expert.isDeleted) return;

  const oldStatus = expert.status;
  const now = new Date().toISOString();

  if (userStatus === 'locked') {
    expert.status = 'suspended';
    expert.updatedAt = now;
    addStatusActivity(
      expert,
      'Ngừng hoạt động',
      `Tài khoản đăng nhập bị khóa, trạng thái chuyên gia tự động chuyển từ "${oldStatus}" sang "suspended" (ngừng hoạt động).`,
      now,
    );
  } else if (userStatus === 'active') {
    expert.status = 'active';
    expert.updatedAt = now;
    addStatusActivity(
      expert,
      'Kích hoạt lại hoạt động',
      `Tài khoản đăng nhập được mở khóa, trạng thái chuyên gia tự động chuyển từ "${oldStatus}" sang "active" (hoạt động).`,
      now,
    );
  }
}

/**
 * Đồng bộ thông tin cá nhân/liên hệ của chuyên gia khi tài khoản User được cập nhật.
 */
export function syncExpertInfoFromUser(
  expertId: string,
  info: { fullName?: string; personalEmail?: string; companyEmail?: string; phone?: string },
): void {
  const expert = expertsStore.find((item) => item.id === expertId);
  if (!expert || expert.isDeleted) return;

  const now = new Date().toISOString();
  if (info.fullName !== undefined && info.fullName.trim()) {
    expert.expertName = info.fullName.trim();
  }
  if (info.personalEmail !== undefined && info.personalEmail.trim()) {
    expert.personalEmail = info.personalEmail.trim();
    expert.email = info.personalEmail.trim();
  }
  if (info.companyEmail !== undefined) {
    expert.companyEmail = info.companyEmail.trim() || undefined;
  }
  if (info.phone !== undefined) {
    expert.phone = info.phone.trim();
  }
  expert.updatedAt = now;
}

/**
 * Cập nhật bảng duyệt code của chuyên gia
 */
export async function updateExpertCodeRows(expertId: string, codeRows: ExpertCodeItem[]): Promise<Expert> {
  await delay();
  checkSimulatedError();
  const expert = expertsStore.find((item) => item.id === expertId);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${expertId}".`);
  }
  const normalizedRows = codeRows.map((row) => ({
    ...row,
    code: normalizeCodeValue(row.code),
  }));
  expert.codeRows = JSON.parse(JSON.stringify(normalizedRows));
  expert.updatedAt = new Date().toISOString();
  return JSON.parse(JSON.stringify(expert));
}

/**
 * Tạo mới một chuyên gia. Tự động sinh ID, gán mã code thực tế nếu chưa có, và thêm activity khởi tạo.
 */
export async function createExpert(payload: CreateExpertDTO): Promise<Expert> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  // Tìm ID lớn nhất có dạng EXP-xxx
  let maxId = 0;
  for (const exp of expertsStore) {
    const match = exp.id.match(/^EXP-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (num > maxId) maxId = num;
    }
  }
  const nextId = `EXP-${String(maxId + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  // Chọn ngẫu nhiên code thực tế nếu không truyền
  const code = payload.code ?? getRandomExpertCode(payload.specialization);
  const status = payload.status ?? 'pending';

  const newExpert: Expert = {
    ...payload,
    id: nextId,
    code,
    status,
    documents: payload.documents ?? [],
    experiences: payload.experiences ?? [],
    activities: [],
    createdAt: now,
    updatedAt: now,
  };

  // Thêm activity khởi tạo
  addStatusActivity(
    newExpert,
    'Khởi tạo hồ sơ chuyên gia',
    `Hồ sơ chuyên gia "${newExpert.expertName}" được tạo mới trên hệ thống với trạng thái "${newExpert.status}".`,
    now,
  );

  if (payload.activities && payload.activities.length > 0) {
    newExpert.activities.push(...payload.activities);
  }

  expertsStore.unshift(newExpert);
  return JSON.parse(JSON.stringify(newExpert));
}

/**
 * Cập nhật thông tin chuyên gia.
 * Đồng bộ ngay lập tức sang tài khoản UserAccount tương ứng (1-1).
 * Nếu thay đổi status, tự động ghi nhận 1 activity mới và đồng bộ khóa/mở tài khoản.
 */
export async function updateExpert(id: string, payload: UpdateExpertDTO): Promise<Expert> {
  await delay();

  // Quy tắc bảo mật: Role 'user' tuyệt đối không được gọi updateExpert
  const caller = getStoredCurrentUser();
  if (caller?.role === 'user') {
    throw new ForbiddenError(
      '403 Forbidden: Tài khoản chuyên gia (vai trò "user") tuyệt đối không được cập nhật trực tiếp hồ sơ. Vui lòng gửi yêu cầu thay đổi qua submitChangeRequest để chờ ban quản trị phê duyệt.',
    );
  }

  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expertIndex = expertsStore.findIndex((item) => item.id === id);
  if (expertIndex === -1) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}" để cập nhật.`);
  }

  const existing = expertsStore[expertIndex]!;
  const oldStatus = existing.status;
  const isStatusChanged = payload.status && payload.status !== oldStatus;
  const now = new Date().toISOString();

  const updated: Expert = {
    ...existing,
    ...payload,
    updatedAt: now,
  };

  // Đồng bộ sang UserAccount tương ứng
  const users = getLocalUsersStore();
  const userIndex = users.findIndex((u) => u.expertId === id || u.id === existing.userId);
  if (userIndex !== -1) {
    const userToSync = users[userIndex]!;
    if (payload.expertName) userToSync.fullName = payload.expertName.trim();
    if (payload.personalEmail !== undefined) {
      userToSync.personalEmail = payload.personalEmail.trim();
      userToSync.email = payload.personalEmail.trim();
    } else if (payload.email !== undefined) {
      userToSync.personalEmail = payload.email.trim();
      userToSync.email = payload.email.trim();
    }
    if (payload.companyEmail !== undefined) {
      userToSync.companyEmail = payload.companyEmail.trim() || undefined;
    }
    if (payload.phone !== undefined) {
      userToSync.phone = payload.phone.trim();
    }
    if (payload.status) {
      if (payload.status === 'suspended') {
        userToSync.status = 'locked';
      } else if (payload.status === 'active') {
        userToSync.status = 'active';
      }
    }
    userToSync.updatedAt = now;
    users[userIndex] = userToSync;
    setLocalUsersStore(users);
  }

  // Nếu trạng thái thay đổi, thêm activity mới
  if (isStatusChanged && payload.status) {
    addStatusActivity(
      updated,
      `Cập nhật trạng thái: ${payload.status}`,
      `Trạng thái chuyên gia được thay đổi từ "${oldStatus}" sang "${payload.status}".`,
      now,
    );
  }

  expertsStore[expertIndex] = updated;
  return JSON.parse(JSON.stringify(updated));
}

/**
 * Xóa một chuyên gia khỏi hệ thống (XÓA MỀM & VÔ HIỆU HÓA TÀI KHOẢN).
 */
export async function deleteExpert(
  id: string,
): Promise<{ success: boolean; id: string; lockedUser?: string }> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expertIndex = expertsStore.findIndex((item) => item.id === id);
  if (expertIndex === -1) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}" để xóa.`);
  }

  const existing = expertsStore[expertIndex]!;
  existing.isDeleted = true;
  existing.status = 'suspended';
  existing.updatedAt = new Date().toISOString();

  // Khóa tài khoản đăng nhập liên kết nếu có
  const locked = lockUserByExpertId(id);

  // Tự động chuyển các yêu cầu pending của chuyên gia này sang 'cancelled'
  cancelPendingRequestsByExpertId(id);

  return { success: true, id, lockedUser: locked?.username };
}

/**
 * Phê duyệt hồ sơ chuyên gia (chuyển sang 'active' và thêm 1 activity mới).
 */
export async function approveExpert(id: string): Promise<Expert> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expert = expertsStore.find((item) => item.id === id);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}" để phê duyệt.`);
  }

  const oldStatus = expert.status;
  const now = new Date().toISOString();

  expert.status = 'active';
  expert.rejectionReason = undefined;
  expert.suspensionReason = undefined;
  expert.updatedAt = now;

  addStatusActivity(
    expert,
    'Phê duyệt hồ sơ chuyên gia',
    `Chuyên gia đã được phê duyệt thành công (từ trạng thái "${oldStatus}" sang "active") và chính thức có hiệu lực hoạt động.`,
    now,
  );

  return JSON.parse(JSON.stringify(expert));
}

/**
 * Từ chối hồ sơ chuyên gia với lý do cụ thể (chuyển sang 'rejected' và thêm 1 activity mới).
 */
export async function rejectExpert(id: string, reason: string): Promise<Expert> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expert = expertsStore.find((item) => item.id === id);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}" để từ chối.`);
  }

  const oldStatus = expert.status;
  const now = new Date().toISOString();

  expert.status = 'rejected';
  expert.rejectionReason = reason;
  expert.updatedAt = now;

  addStatusActivity(
    expert,
    'Từ chối hồ sơ chuyên gia',
    `Hồ sơ chuyên gia bị từ chối phê duyệt (từ trạng thái "${oldStatus}" sang "rejected"). Lý do: ${reason}`,
    now,
  );

  return JSON.parse(JSON.stringify(expert));
}

/**
 * Tạm đình chỉ chuyên gia với lý do cụ thể (chuyển sang 'suspended' và thêm 1 activity mới).
 */
export async function suspendExpert(id: string, reason: string): Promise<Expert> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const expert = expertsStore.find((item) => item.id === id);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia với mã ID "${id}" để tạm đình chỉ.`);
  }

  const oldStatus = expert.status;
  const now = new Date().toISOString();

  expert.status = 'suspended';
  expert.suspensionReason = reason;
  expert.updatedAt = now;

  addStatusActivity(
    expert,
    'Tạm đình chỉ hoạt động chuyên gia',
    `Chuyên gia bị tạm đình chỉ hoạt động (từ trạng thái "${oldStatus}" sang "suspended"). Lý do: ${reason}`,
    now,
  );

  return JSON.parse(JSON.stringify(expert));
}

/**
 * Phê duyệt hàng loạt chuyên gia.
 * Mỗi chuyên gia được duyệt đều được cập nhật status = 'active' và bổ sung activity.
 */
export async function bulkApprove(ids: string[]): Promise<Expert[]> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const updatedList: Expert[] = [];
  const now = new Date().toISOString();

  for (const id of ids) {
    const expert = expertsStore.find((item) => item.id === id);
    if (expert) {
      const oldStatus = expert.status;
      expert.status = 'active';
      expert.rejectionReason = undefined;
      expert.suspensionReason = undefined;
      expert.updatedAt = now;

      addStatusActivity(
        expert,
        'Phê duyệt hàng loạt',
        `Chuyên gia được phê duyệt hàng loạt trong danh sách (từ "${oldStatus}" sang "active").`,
        now,
      );
      updatedList.push(JSON.parse(JSON.stringify(expert)));
    }
  }

  return updatedList;
}

/**
 * Tạm đình chỉ hàng loạt chuyên gia với lý do chung.
 * Mỗi chuyên gia được tạm đình chỉ đều được cập nhật status = 'suspended' và bổ sung activity.
 */
export async function bulkSuspend(ids: string[], reason: string): Promise<Expert[]> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const updatedList: Expert[] = [];
  const now = new Date().toISOString();

  for (const id of ids) {
    const expert = expertsStore.find((item) => item.id === id);
    if (expert) {
      const oldStatus = expert.status;
      expert.status = 'suspended';
      expert.suspensionReason = reason;
      expert.updatedAt = now;

      addStatusActivity(
        expert,
        'Tạm đình chỉ hàng loạt',
        `Chuyên gia bị tạm đình chỉ hàng loạt (từ "${oldStatus}" sang "suspended"). Lý do: ${reason}`,
        now,
      );
      updatedList.push(JSON.parse(JSON.stringify(expert)));
    }
  }

  return updatedList;
}

/**
 * Xóa hàng loạt chuyên gia theo danh sách IDs.
 */
export async function bulkDelete(
  ids: string[],
): Promise<{ success: boolean; count: number; deletedIds: string[]; lockedUsers: string[] }> {
  await delay();
  assertAdminExpertAccess('expert:manage');
  checkSimulatedError();

  const lockedUsers: string[] = [];
  ids.forEach((id) => {
    const locked = lockUserByExpertId(id);
    if (locked) {
      lockedUsers.push(locked.username);
    }
    cancelPendingRequestsByExpertId(id);
  });

  const idSet = new Set(ids);
  const initialLength = expertsStore.length;
  expertsStore = expertsStore.filter((item) => !idSet.has(item.id));
  const deletedCount = initialLength - expertsStore.length;

  return {
    success: true,
    count: deletedCount,
    deletedIds: ids,
    lockedUsers,
  };
}
