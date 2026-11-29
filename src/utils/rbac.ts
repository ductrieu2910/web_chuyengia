import { getUserPermissions } from '../config/permissions';
import type { AuthUser, Permission } from '../types/auth';

export const CURRENT_USER_STORAGE_KEY = '__auth_current_user__';
export const TOKEN_STORAGE_KEY = '__auth_token__';

/**
 * Lỗi 403 Forbidden chuẩn cho các tầng route guard và mock service
 */
export class ForbiddenError extends Error {
  code = 403;
  constructor(message = '403 Forbidden: Bạn không có đủ quyền để thực hiện thao tác này.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * Lấy thông tin người dùng đang đăng nhập từ localStorage
 */
export function getStoredCurrentUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

/**
 * Lưu thông tin người dùng đang đăng nhập vào localStorage
 */
export function setStoredCurrentUser(user: AuthUser): void {
  try {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(user));
  } catch (error) {
    console.error('Không thể lưu thông tin phiên đăng nhập:', error);
  }
}

/**
 * Xóa thông tin phiên đăng nhập khỏi localStorage
 */
export function clearStoredCurrentUser(): void {
  try {
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch (error) {
    console.error('Không thể xóa thông tin phiên đăng nhập:', error);
  }
}

/**
 * Kiểm tra người dùng có một hoặc danh sách quyền hạn cụ thể hay không
 */
export function hasUserPermission(
  user: AuthUser | null | undefined,
  permission: Permission | Permission[],
  options: { requireAll?: boolean } = { requireAll: false },
): boolean {
  if (!user || user.status !== 'active') {
    return false;
  }

  const userPerms = getUserPermissions(user);

  if (Array.isArray(permission)) {
    if (permission.length === 0) return true;
    if (options.requireAll) {
      return permission.every((perm) => userPerms.includes(perm));
    }
    return permission.some((perm) => userPerms.includes(perm));
  }

  return userPerms.includes(permission);
}

// Alias để tương thích
export const hasPermission = hasUserPermission;

/**
 * Hàm kiểm tra quyền dùng tại tầng Mock Service (Service Layer Check).
 * Tự động lấy current user từ storage và ném ForbiddenError nếu không thỏa mãn quyền.
 */
export function assertPermission(
  permission: Permission | Permission[],
  options: { requireAll?: boolean; customMessage?: string } = {},
): AuthUser {
  const currentUser = getStoredCurrentUser();

  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập: Bạn cần đăng nhập để thực hiện thao tác này.');
  }

  if (currentUser.status === 'locked') {
    throw new ForbiddenError('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
  }

  if (!hasUserPermission(currentUser, permission, { requireAll: options.requireAll })) {
    const permString = Array.isArray(permission) ? permission.join(', ') : permission;
    throw new ForbiddenError(
      options.customMessage ||
        `403 Forbidden: Thao tác yêu cầu quyền [${permString}]. Vai trò '${currentUser.role}' không được phép.`,
    );
  }

  return currentUser;
}
