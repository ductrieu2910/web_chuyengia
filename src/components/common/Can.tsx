import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import type { Permission } from '../../types/auth';

export interface CanProps {
  /**
   * Quyền hoặc danh sách quyền cần có để hiển thị các phần tử con
   * Ví dụ: permission="user:manage" hoặc permission={['expert:manage', 'code:manage']}
   */
  permission: Permission | Permission[];

  /**
   * Nếu truyền mảng quyền:
   * - true: Yêu cầu thỏa mãn tất cả quyền
   * - false: Thỏa mãn ít nhất một quyền (mặc định)
   */
  requireAll?: boolean;

  /**
   * Nội dung hiển thị thay thế nếu không đủ quyền (mặc định: null)
   */
  fallback?: React.ReactNode;

  /**
   * Các component con (nút bấm, hành động, form...) được hiển thị khi đủ quyền
   */
  children: React.ReactNode;
}

/**
 * Component <Can permission="...">...</Can>
 * Điều khiển ẩn/hiện nút hoặc khối giao diện theo quyền hạn RBAC
 * Không hard-code kiểm tra role trong component giao diện
 *
 * @example
 * <Can permission="user:manage">
 *   <Button type="primary">Thêm tài khoản</Button>
 * </Can>
 */
export const Can: React.FC<CanProps> = ({
  permission,
  requireAll = false,
  fallback = null,
  children,
}) => {
  const { hasPermission } = useAuth();

  if (!permission) {
    return <>{children}</>;
  }

  let isAllowed = false;
  if (Array.isArray(permission)) {
    if (permission.length === 0) {
      isAllowed = true;
    } else if (requireAll) {
      isAllowed = permission.every((p) => hasPermission(p));
    } else {
      isAllowed = permission.some((p) => hasPermission(p));
    }
  } else {
    isAllowed = hasPermission(permission);
  }

  if (isAllowed) {
    return <>{children}</>;
  }

  return <>{fallback}</>;
};

export default Can;
