import { initialMockUsers } from '../mock/users';
import type {
  AuthUser,
  CreateUserDTO,
  GetUsersParams,
  GetUsersResponse,
  UpdateUserDTO,
  UserAccount,
} from '../types/auth';
import { delay } from '../utils/delay';
import { AppError } from '../utils/errors';
import { ForbiddenError, getStoredCurrentUser, hasUserPermission } from '../utils/rbac';
import { recordAuditLog } from './auditLog.service';
import { getLocalUsersStore, setLocalUsersStore, toAuthUser } from './auth.service';
import {
  createBlankExpertForUser,
  getExpertsSnapshot,
  markExpertHasAccount,
  syncExpertInfoFromUser,
  syncExpertStatusFromUser,
} from './expert.service';

/**
 * Helper kiểm tra quyền của người gọi:
 * - Superadmin: có quyền quản lý tài khoản Admin.
 * - Admin: có quyền quản lý tài khoản User (khi có module 'users' hoặc 'user:manage').
 */
function assertUserManagementCaller(): AuthUser {
  const caller = getStoredCurrentUser();
  if (!caller) {
    throw new ForbiddenError('403 Forbidden: Yêu cầu đăng nhập để tiếp tục.');
  }

  if (caller.status === 'locked') {
    throw new ForbiddenError('403 Forbidden: Tài khoản của bạn đã bị khóa.');
  }

  if (caller.role === 'superadmin') {
    return caller;
  }

  if (caller.role === 'admin') {
    const hasUsersModule =
      caller.adminModules?.includes('users') || hasUserPermission(caller, 'user:manage');
    if (hasUsersModule) {
      return caller;
    }
    throw new ForbiddenError('403 Forbidden: Bạn chưa được cấp quyền truy cập module Quản lý tài khoản.');
  }

  throw new ForbiddenError('403 Forbidden: Chuyên gia không có quyền quản lý tài khoản.');
}

/**
 * Đếm số lượng superadmin còn lại trong hệ thống
 */
function countSuperadmins(users: UserAccount[]): number {
  return users.filter((u) => u.role === 'superadmin' && u.status === 'active').length;
}

/**
 * Lấy danh sách tài khoản người dùng có tìm kiếm, lọc theo vai trò, trạng thái và phân trang.
 * Quy tắc phạm vi:
 * - Superadmin: Quản lý tài khoản role ADMIN, KHÔNG hiển thị dòng tài khoản superadmin.
 * - Admin: Quản lý tài khoản role USER, KHÔNG hiển thị và không thấy tài khoản admin hay superadmin.
 */
export async function getUsers(params: GetUsersParams = {}): Promise<GetUsersResponse> {
  await delay(200);
  const caller = assertUserManagementCaller();

  let list = [...getLocalUsersStore()];

  // Phân định phạm vi dữ liệu theo Role người gọi
  // Superadmin xem được TẤT CẢ tài khoản Admin và User trong hệ thống (vẫn không hiển thị superadmin)
  if (caller.role === 'superadmin') {
    list = list.filter((u) => u.role === 'admin' || u.role === 'user');
  } else if (caller.role === 'admin') {
    list = list.filter((u) => u.role === 'user');
  }

  // 1. Lọc theo từ khóa tìm kiếm (họ tên, username, personalEmail, companyEmail, phone, expertId)
  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    list = list.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.personalEmail && u.personalEmail.toLowerCase().includes(q)) ||
        (u.companyEmail && u.companyEmail.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.expertId && u.expertId.toLowerCase().includes(q)),
    );
  }

  // 2. Lọc theo vai trò (role) nếu có chỉ định hợp lệ ('admin', 'user', hoặc 'all')
  if (params.role && params.role !== 'all') {
    list = list.filter((u) => u.role === params.role);
  }

  // 3. Lọc theo trạng thái (status: 'active' | 'locked')
  if (params.status && params.status !== 'all') {
    list = list.filter((u) => u.status === params.status);
  }

  const total = list.length;
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 10;
  const start = (page - 1) * pageSize;
  const pagedData = list.slice(start, start + pageSize).map(toAuthUser);

  return {
    data: pagedData,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize) || 1,
  };
}

/**
 * Lấy thông tin một tài khoản người dùng theo ID.
 */
export async function getUser(id: string): Promise<AuthUser> {
  await delay(150);
  const caller = assertUserManagementCaller();

  const list = getLocalUsersStore();
  const account = list.find((u) => u.id === id);

  if (!account) {
    throw new Error(`Không tìm thấy tài khoản người dùng với ID "${id}".`);
  }

  // Kiểm tra phạm vi truy cập:
  if (caller.role === 'admin' && account.role !== 'user') {
    throw new ForbiddenError('403 Forbidden: Admin chỉ có quyền xem tài khoản Chuyên gia (User).');
  }

  return toAuthUser(account);
}

// Alias tương thích
export const getUserById = getUser;

/**
 * Tạo mới một tài khoản người dùng.
 * Quy tắc:
 * - Superadmin CHỈ tạo tài khoản role ADMIN, không tạo tài khoản user (Backend từ chối nếu role khác admin).
 * - Admin CHỈ tạo tài khoản role USER, không tạo được admin/superadmin (Backend từ chối nếu role khác user).
 * - Khi Admin tạo tài khoản user, tự động tạo hồ sơ user rỗng để user vào cập nhật.
 */
export async function createUser(payload: CreateUserDTO): Promise<AuthUser> {
  await delay(250);
  const caller = assertUserManagementCaller();

  // Ép buộc quy tắc role tạo
  if (caller.role === 'superadmin' && payload.role !== 'admin') {
    throw new ForbiddenError('403 Forbidden: Superadmin chỉ được tạo tài khoản Quản trị viên (Admin), không được tạo vai trò khác.');
  }

  if (caller.role === 'admin' && payload.role !== 'user') {
    throw new ForbiddenError('403 Forbidden: Admin chỉ được tạo tài khoản Chuyên gia (User), không được tạo vai trò khác.');
  }

  const list = getLocalUsersStore();
  const trimmedUsername = payload.username.trim();

  // 1. Kiểm tra username duy nhất
  const existsUsername = list.some(
    (u) => u.username.toLowerCase() === trimmedUsername.toLowerCase(),
  );
  if (existsUsername) {
    throw new AppError('USERNAME_EXISTS', `Tên đăng nhập "${trimmedUsername}" đã tồn tại trên hệ thống.`, { username: trimmedUsername });
  }

  // 2. Kiểm tra Email cá nhân & Email công ty
  const personalEmail = (payload.personalEmail || payload.email || '').trim();
  const companyEmail = (payload.companyEmail || '').trim();

  if (!personalEmail) {
    throw new AppError('EMAIL_PERSONAL_REQUIRED', 'Vui lòng nhập Email cá nhân!');
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(personalEmail)) {
    throw new AppError('EMAIL_PERSONAL_INVALID', 'Email cá nhân không đúng định dạng!');
  }
  if (companyEmail && !emailRegex.test(companyEmail)) {
    throw new AppError('EMAIL_COMPANY_INVALID', 'Email công ty không đúng định dạng!');
  }

  const checkEmailConflict = (emailToCheck: string, excludeId?: string) => {
    const lower = emailToCheck.toLowerCase();
    return list.some((u) => {
      if (excludeId && u.id === excludeId) return false;
      const uPersonal = (u.personalEmail || u.email || '').toLowerCase();
      const uCompany = (u.companyEmail || '').toLowerCase();
      return uPersonal === lower || (uCompany && uCompany === lower);
    });
  };

  if (checkEmailConflict(personalEmail)) {
    throw new AppError('EMAIL_PERSONAL_EXISTS', `Email cá nhân "${personalEmail}" đã được đăng ký cho tài khoản khác.`, { email: personalEmail });
  }
  if (companyEmail && checkEmailConflict(companyEmail)) {
    throw new AppError('EMAIL_COMPANY_EXISTS', `Email công ty "${companyEmail}" đã được đăng ký cho tài khoản khác.`, { email: companyEmail });
  }
  if (companyEmail && personalEmail.toLowerCase() === companyEmail.toLowerCase()) {
    throw new AppError('EMAIL_SAME_CONFLICT', 'Email cá nhân và Email công ty không được trùng nhau.');
  }

  // 3. Quy tắc: role 'user'
  let targetExpertId: string | undefined = undefined;
  if (payload.role === 'user') {
    if (payload.expertId?.trim()) {
      targetExpertId = payload.expertId.trim();
      const experts = getExpertsSnapshot();
      const expertFound = experts.some((e) => e.id === targetExpertId);
      if (!expertFound) {
        throw new AppError('EXPERT_NOT_FOUND', `Mã chuyên gia "${targetExpertId}" không tồn tại trong hệ thống.`, { expertId: targetExpertId });
      }

      const alreadyLinked = list.find(
        (u) => u.role === 'user' && u.expertId === targetExpertId,
      );
      if (alreadyLinked) {
        throw new AppError(
          'EXPERT_ALREADY_LINKED',
          `Chuyên gia "${targetExpertId}" đã được gắn với tài khoản "${alreadyLinked.username}". Mỗi chuyên gia chỉ tối đa 1 tài khoản.`,
          { expertId: targetExpertId, username: alreadyLinked.username },
        );
      }
    } else {
      // Khi admin tạo tài khoản user mà chưa gắn expert: Tự động tạo hồ sơ user rỗng để user vào cập nhật!
      const blankExpert = createBlankExpertForUser({
        id: '',
        fullName: payload.fullName.trim(),
        email: personalEmail,
        phone: payload.phone?.trim(),
      });
      targetExpertId = blankExpert.id;
    }
  }

  // 4. Quy tắc: role 'admin' bắt buộc chọn ít nhất 1 module
  if (payload.role === 'admin') {
    if (!payload.adminModules || payload.adminModules.length === 0) {
      throw new AppError('ADMIN_MODULE_REQUIRED', 'Vui lòng chọn ít nhất 1 module được phép quản lý cho tài khoản Quản trị viên (Admin).');
    }
  }

  // Sinh ID mới
  const nextNum = list.length + 1;
  const newId = `USR-${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const newAccount: UserAccount = {
    id: newId,
    username: trimmedUsername,
    password: payload.password || 'password123',
    fullName: payload.fullName.trim(),
    email: personalEmail,
    personalEmail,
    companyEmail: companyEmail || undefined,
    phone: payload.phone?.trim() || '',
    role: payload.role,
    adminModules: payload.role === 'admin' ? payload.adminModules : undefined,
    masterDataPermissions: payload.role === 'admin' ? payload.masterDataPermissions : undefined,
    status: payload.status ?? 'active',
    expertId: targetExpertId,
    createdBy: caller.id,
    createdAt: now,
    updatedAt: now,
  };

  if (targetExpertId) {
    markExpertHasAccount(targetExpertId);
  }

  const updatedList = [newAccount, ...list];
  setLocalUsersStore(updatedList);

  recordAuditLog({
    entityType: 'user',
    entityId: newAccount.id,
    entityName: `@${newAccount.username} (${newAccount.fullName})`,
    action: 'create',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} tạo mới tài khoản ${newAccount.role}: "${newAccount.fullName}" (@${newAccount.username})`,
      after: newAccount as unknown as Record<string, unknown>,
    },
  });

  return toAuthUser(newAccount);
}

function assertCanManageAccount(
  caller: AuthUser,
  target: UserAccount,
  action?: 'lock' | 'unlock' | 'resetPassword' | 'update' | 'delete',
): void {
  if (caller.role === 'superadmin') {
    if (target.role === 'superadmin' && caller.id !== target.id) {
      throw new ForbiddenError('403 Forbidden: Không thể thao tác trên tài khoản Superadmin khác.');
    }
    if (target.role === 'user') {
      if (action === 'delete') {
        throw new ForbiddenError(
          '403 Forbidden: Superadmin không được xóa tài khoản Chuyên gia (User). Việc này do Admin thực hiện trong module Quản lý chuyên gia.',
        );
      }
      // Superadmin được phép khóa/mở khóa, đặt lại mật khẩu, sửa thông tin đăng nhập User
      return;
    }
  } else if (caller.role === 'admin') {
    if (target.role !== 'user') {
      throw new ForbiddenError('403 Forbidden: Admin chỉ có quyền quản lý tài khoản Chuyên gia (User).');
    }
  } else {
    throw new ForbiddenError('403 Forbidden: Chuyên gia không có quyền quản lý tài khoản.');
  }
}

/**
 * Cập nhật thông tin tài khoản người dùng.
 * Quy tắc:
 * - Superadmin quản lý tài khoản Admin (chỉ xem User).
 * - Admin quản lý tài khoản User.
 * - Không được hạ quyền superadmin cuối cùng.
 * - Email cá nhân và Email công ty phải đúng định dạng và duy nhất.
 */
export async function updateUser(id: string, payload: UpdateUserDTO): Promise<AuthUser> {
  await delay(250);
  const caller = assertUserManagementCaller();

  const list = getLocalUsersStore();
  const index = list.findIndex((u) => u.id === id);

  if (index === -1) {
    throw new Error(`Không tìm thấy người dùng với ID "${id}".`);
  }

  const current = list[index];
  if (!current) {
    throw new Error(`Không tìm thấy người dùng với ID "${id}".`);
  }

  // Kiểm tra quyền thao tác trên tài khoản mục tiêu
  assertCanManageAccount(caller, current, 'update');

  // 1. Kiểm tra Email cá nhân & Email công ty
  const personalEmail = (payload.personalEmail !== undefined
    ? payload.personalEmail
    : (payload.email !== undefined ? payload.email : current.personalEmail || current.email || '')).trim();
  const companyEmail = (payload.companyEmail !== undefined
    ? payload.companyEmail
    : current.companyEmail || '').trim();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!personalEmail) {
    throw new Error('Vui lòng nhập Email cá nhân!');
  }
  if (!emailRegex.test(personalEmail)) {
    throw new Error('Email cá nhân không đúng định dạng!');
  }
  if (companyEmail && !emailRegex.test(companyEmail)) {
    throw new Error('Email công ty không đúng định dạng!');
  }

  const checkEmailConflict = (emailToCheck: string, excludeId?: string) => {
    const lower = emailToCheck.toLowerCase();
    return list.some((u) => {
      if (excludeId && u.id === excludeId) return false;
      const uPersonal = (u.personalEmail || u.email || '').toLowerCase();
      const uCompany = (u.companyEmail || '').toLowerCase();
      return uPersonal === lower || (uCompany && uCompany === lower);
    });
  };

  if (checkEmailConflict(personalEmail, id)) {
    throw new Error(`Email cá nhân "${personalEmail}" đã được sử dụng bởi tài khoản khác.`);
  }
  if (companyEmail && checkEmailConflict(companyEmail, id)) {
    throw new Error(`Email công ty "${companyEmail}" đã được sử dụng bởi tài khoản khác.`);
  }
  if (companyEmail && personalEmail.toLowerCase() === companyEmail.toLowerCase()) {
    throw new Error('Email cá nhân và Email công ty không được trùng nhau.');
  }

  // 2. Quy tắc role
  const targetRole = payload.role ?? current.role;
  if (caller.role === 'admin' && targetRole !== 'user') {
    throw new ForbiddenError('403 Forbidden: Admin chỉ được phân vai trò User.');
  }
  if (caller.role === 'superadmin' && current.role === 'admin' && targetRole !== 'admin') {
    throw new ForbiddenError('403 Forbidden: Superadmin chỉ quản lý tài khoản vai trò Admin.');
  }
  if (caller.role === 'superadmin' && current.role === 'user' && targetRole !== 'user') {
    throw new ForbiddenError('403 Forbidden: Không thể thay đổi vai trò của tài khoản Chuyên gia (User).');
  }

  if (current.role === 'superadmin' && targetRole !== 'superadmin') {
    const superadminCount = countSuperadmins(list);
    if (superadminCount <= 1) {
      throw new Error(
        'Không thể hạ quyền Superadmin cuối cùng của hệ thống. Hệ thống cần ít nhất 1 Superadmin đang hoạt động.',
      );
    }
  }

  // 3. Quy tắc: role 'user' liên kết với expertId
  let targetExpertId: string | undefined = undefined;
  if (targetRole === 'user') {
    const expertIdCandidate = payload.expertId !== undefined ? payload.expertId : current.expertId;
    if (expertIdCandidate?.trim()) {
      targetExpertId = expertIdCandidate.trim();
      const experts = getExpertsSnapshot();
      const expertFound = experts.some((e) => e.id === targetExpertId);
      if (!expertFound) {
        throw new Error(`Mã chuyên gia "${targetExpertId}" không tồn tại trong hệ thống.`);
      }

      const alreadyLinked = list.find(
        (u) => u.id !== id && u.role === 'user' && u.expertId === targetExpertId,
      );
      if (alreadyLinked) {
        throw new Error(
          `Chuyên gia "${targetExpertId}" đã được gắn với tài khoản "${alreadyLinked.username}". Mỗi chuyên gia chỉ tối đa 1 tài khoản.`,
        );
      }
    } else {
      targetExpertId = current.expertId;
    }
  }

  // 4. Quy tắc: role 'admin' bắt buộc có ít nhất 1 module
  let targetAdminModules = current.adminModules;
  if (targetRole === 'admin') {
    if (payload.adminModules !== undefined) {
      if (!payload.adminModules || payload.adminModules.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 module được phép quản lý cho tài khoản Quản trị viên (Admin).');
      }
      targetAdminModules = payload.adminModules;
    } else if (!targetAdminModules || targetAdminModules.length === 0) {
      targetAdminModules = ['experts'];
    }
  } else {
    targetAdminModules = undefined;
  }

  const now = new Date().toISOString();
  const updatedAccount: UserAccount = {
    ...current,
    fullName: payload.fullName ? payload.fullName.trim() : current.fullName,
    email: personalEmail,
    personalEmail,
    companyEmail: companyEmail || undefined,
    phone: payload.phone !== undefined ? payload.phone.trim() : current.phone,
    role: targetRole,
    adminModules: targetAdminModules,
    masterDataPermissions:
      targetRole === 'admin'
        ? payload.masterDataPermissions !== undefined
          ? payload.masterDataPermissions
          : current.masterDataPermissions
        : undefined,
    status: payload.status ?? current.status,
    expertId: targetExpertId,
    password: payload.password ? payload.password : current.password,
    updatedAt: now,
  };

  if (targetExpertId) {
    markExpertHasAccount(targetExpertId);
  }

  list[index] = updatedAccount;
  setLocalUsersStore(list);

  // Đồng bộ thông tin sang hồ sơ chuyên gia nếu là tài khoản User
  if (updatedAccount.expertId) {
    syncExpertInfoFromUser(updatedAccount.expertId, {
      fullName: updatedAccount.fullName,
      personalEmail: updatedAccount.personalEmail,
      companyEmail: updatedAccount.companyEmail,
      phone: updatedAccount.phone,
    });
  }

  recordAuditLog({
    entityType: 'user',
    entityId: updatedAccount.id,
    entityName: `@${updatedAccount.username} (${updatedAccount.fullName})`,
    action: 'update',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} cập nhật thông tin tài khoản: "${updatedAccount.fullName}" (@${updatedAccount.username})`,
      before: current as unknown as Record<string, unknown>,
      after: updatedAccount as unknown as Record<string, unknown>,
    },
  });

  return toAuthUser(updatedAccount);
}

/**
 * Đặt lại mật khẩu cho tài khoản người dùng.
 */
export async function resetPassword(
  id: string,
  newPassword = 'password123',
): Promise<{ success: boolean; message: string }> {
  await delay(200);
  const caller = assertUserManagementCaller();

  const list = getLocalUsersStore();
  const account = list.find((u) => u.id === id);

  if (!account) {
    throw new Error(`Không tìm thấy tài khoản với ID "${id}".`);
  }

  assertCanManageAccount(caller, account, 'resetPassword');

  account.password = newPassword;
  account.mustChangePassword = true; // Yêu cầu đổi mật khẩu ở lần đăng nhập tới
  account.updatedAt = new Date().toISOString();

  setLocalUsersStore(list);

  recordAuditLog({
    entityType: 'user',
    entityId: account.id,
    entityName: `@${account.username} (${account.fullName})`,
    action: 'update',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} đặt lại mật khẩu cho tài khoản "${account.fullName}" (@${account.username})`,
      after: { passwordReset: true, mustChangePassword: true },
    },
  });

  return {
    success: true,
    message: `Đã đặt lại mật khẩu cho tài khoản "${account.username}" thành công.`,
  };
}

/**
 * Khóa tài khoản người dùng (chuyển status sang 'locked').
 */
export async function lockUser(id: string): Promise<AuthUser> {
  await delay(200);
  const caller = assertUserManagementCaller();

  if (caller.id === id) {
    throw new Error('Bạn không thể tự khóa tài khoản của chính mình.');
  }

  const list = getLocalUsersStore();
  const account = list.find((u) => u.id === id);

  if (!account) {
    throw new Error(`Không tìm thấy tài khoản với ID "${id}".`);
  }

  assertCanManageAccount(caller, account, 'lock');

  if (account.role === 'superadmin') {
    const superadminCount = countSuperadmins(list);
    if (superadminCount <= 1) {
      throw new Error('Không thể khóa Superadmin cuối cùng đang hoạt động của hệ thống.');
    }
  }

  account.status = 'locked';
  account.updatedAt = new Date().toISOString();
  setLocalUsersStore(list);

  // Khóa tài khoản User đồng thời chuyển chuyên gia tương ứng sang ngừng hoạt động
  if (account.expertId) {
    syncExpertStatusFromUser(account.expertId, 'locked');
  }

  recordAuditLog({
    entityType: 'user',
    entityId: account.id,
    entityName: `@${account.username} (${account.fullName})`,
    action: 'toggle_status',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} khóa tài khoản "${account.fullName}" (@${account.username})`,
      after: { status: 'locked' },
    },
  });

  return toAuthUser(account);
}

/**
 * Mở khóa tài khoản người dùng (chuyển status sang 'active').
 */
export async function unlockUser(id: string): Promise<AuthUser> {
  await delay(200);
  const caller = assertUserManagementCaller();

  const list = getLocalUsersStore();
  const account = list.find((u) => u.id === id);

  if (!account) {
    throw new Error(`Không tìm thấy tài khoản với ID "${id}".`);
  }

  assertCanManageAccount(caller, account, 'unlock');

  account.status = 'active';
  account.updatedAt = new Date().toISOString();
  setLocalUsersStore(list);

  // Mở khóa tài khoản User đồng thời chuyển chuyên gia tương ứng sang hoạt động
  if (account.expertId) {
    syncExpertStatusFromUser(account.expertId, 'active');
  }

  recordAuditLog({
    entityType: 'user',
    entityId: account.id,
    entityName: `@${account.username} (${account.fullName})`,
    action: 'toggle_status',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} mở khóa tài khoản "${account.fullName}" (@${account.username})`,
      after: { status: 'active' },
    },
  });

  return toAuthUser(account);
}

/**
 * Xóa tài khoản người dùng khỏi hệ thống.
 */
export async function deleteUser(id: string): Promise<{ success: boolean; id: string }> {
  await delay(200);
  const caller = assertUserManagementCaller();

  if (caller.id === id) {
    throw new Error('Bạn không thể tự xóa tài khoản của chính mình.');
  }

  const list = getLocalUsersStore();
  const account = list.find((u) => u.id === id);

  if (!account) {
    throw new Error(`Không tìm thấy tài khoản với ID "${id}".`);
  }

  assertCanManageAccount(caller, account, 'delete');

  if (account.role === 'superadmin') {
    const superadminCount = countSuperadmins(list);
    if (superadminCount <= 1) {
      throw new Error('Không thể xóa Superadmin cuối cùng của hệ thống.');
    }
  }

  const updated = list.filter((u) => u.id !== id);
  setLocalUsersStore(updated);

  recordAuditLog({
    entityType: 'user',
    entityId: account.id,
    entityName: `@${account.username} (${account.fullName})`,
    action: 'delete',
    details: {
      description: `${caller.role === 'superadmin' ? 'Superadmin' : 'Admin'} xóa tài khoản "${account.fullName}" (@${account.username})`,
      before: account as unknown as Record<string, unknown>,
    },
  });

  return { success: true, id };
}

/**
 * Khôi phục danh sách người dùng về 14 tài khoản mẫu ban đầu (1 superadmin, 3 admin, 10 user)
 */
export async function resetUsers(): Promise<void> {
  await delay(200);
  const caller = assertUserManagementCaller();
  if (caller.role !== 'superadmin') {
    throw new ForbiddenError('403 Forbidden: Chỉ Superadmin mới có quyền khôi phục danh sách người dùng.');
  }
  setLocalUsersStore(initialMockUsers);
}

/**
 * Tìm tài khoản người dùng gắn với expertId cụ thể (tra cứu nhanh đồng bộ)
 */
export function findUserByExpertId(expertId: string): UserAccount | undefined {
  const list = getLocalUsersStore();
  return list.find((u) => u.expertId === expertId);
}

/**
 * Tự động khóa tài khoản gắn với expertId khi chuyên gia bị xóa.
 * Trả về tài khoản bị khóa nếu có.
 */
export function lockUserByExpertId(expertId: string): UserAccount | null {
  const list = getLocalUsersStore();
  const targetIndex = list.findIndex((u) => u.expertId === expertId);
  if (targetIndex === -1) return null;

  const target = list[targetIndex]!;
  target.status = 'locked';
  target.updatedAt = new Date().toISOString();
  list[targetIndex] = target;
  setLocalUsersStore(list);
  return target;
}

/**
 * Lấy thông tin tài khoản người dùng gắn với một chuyên gia (dành cho màn hình chi tiết chuyên gia)
 */
export async function getUserByExpert(expertId: string): Promise<AuthUser | null> {
  await delay(100);
  const caller = getStoredCurrentUser();
  if (!caller) {
    throw new ForbiddenError('403 Forbidden: Yêu cầu đăng nhập để tiếp tục.');
  }
  const account = findUserByExpertId(expertId);
  return account ? toAuthUser(account) : null;
}
