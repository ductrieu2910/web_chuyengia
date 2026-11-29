import { Spin } from 'antd';
import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getUserPermissions, ROUTE_PERMISSIONS } from '../../config/permissions';
import { useAuth } from '../../contexts/AuthContext';
import type { Permission } from '../../types/auth';

export interface ProtectedRouteProps {
  /**
   * Quyền yêu cầu (tùy chọn đơn lẻ hoặc mảng). Nếu không truyền, sẽ tự động tìm theo ROUTE_PERMISSIONS ứng với pathname
   */
  permission?: Permission | Permission[];

  /**
   * Component con nếu không dùng Outlet
   */
  children?: React.ReactNode;
}

/**
 * Tìm Permission tương ứng cho pathname dựa theo bảng ROUTE_PERMISSIONS
 */
export function getRequiredPermission(pathname: string): Permission | undefined {
  // 1. So khớp chính xác
  if (ROUTE_PERMISSIONS[pathname]) {
    return ROUTE_PERMISSIONS[pathname];
  }

  // 2. So khớp mẫu đường dẫn động (chứa :id, :code,...)
  for (const [pattern, perm] of Object.entries(ROUTE_PERMISSIONS)) {
    if (pattern.includes(':')) {
      const regexPattern = '^' + pattern.replace(/:[a-zA-Z0-9_]+/g, '[^/]+') + '$';
      if (new RegExp(regexPattern).test(pathname)) {
        return perm;
      }
    }
  }

  // 3. So khớp theo tiền tố route (fallback bảo đảm an toàn)
  if (pathname.startsWith('/users')) return 'user:manage';
  if (pathname.startsWith('/experts')) return 'expert:manage';
  if (pathname.startsWith('/codes')) return 'code:manage';
  if (pathname.startsWith('/schedule')) return 'schedule:view';
  if (pathname.startsWith('/me')) return 'profile:view_own';
  if (pathname.startsWith('/dashboard')) return 'dashboard:view';
  if (pathname.startsWith('/profile-requests')) return 'profile_request:review';
  if (pathname.startsWith('/teaching-applications')) return 'teaching_application:review';

  return undefined;
}

/**
 * Route Guard (Lớp 2 RBAC): Bảo vệ route
 * - Chưa đăng nhập -> redirect /login (kèm state from để quay lại sau khi login)
 * - Không đủ quyền -> redirect /403 (dùng getUserPermissions)
 * - Người dùng role 'user' (chuyên gia) -> chỉ được phép truy cập /me và /schedule
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  permission,
  children,
}) => {
  const { isAuthenticated, isLoading, user, role } = useAuth();
  const location = useLocation();

  // Đang kiểm tra phiên đăng nhập
  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
        }}
      >
        <Spin size="large" tip="Đang kiểm tra quyền truy cập..." />
      </div>
    );
  }

  // 1. Kiểm tra xác thực: Chưa đăng nhập -> redirect /login
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Bỏ qua kiểm tra quyền đối với chính trang /403 để tránh vòng lặp chuyển hướng
  if (location.pathname === '/403') {
    return children ? <>{children}</> : <Outlet />;
  }

  // 2. Ràng buộc nghiêm ngặt cho vai trò 'user' (Chuyên gia):
  // Chỉ truy cập hồ sơ cá nhân (/me) và Chương trình đào tạo (/schedule)
  if (role === 'user' && !location.pathname.startsWith('/me') && !location.pathname.startsWith('/schedule')) {
    return <Navigate to="/schedule" replace />;
  }

  // 3. Xác định quyền yêu cầu cho route
  const requiredPermission = permission || getRequiredPermission(location.pathname);

  // 4. Kiểm tra quyền hạn của người dùng (tính theo Role + adminModules)
  if (requiredPermission) {
    const userPermissions = getUserPermissions(user);
    const isAllowed = Array.isArray(requiredPermission)
      ? requiredPermission.some((p) => userPermissions.includes(p))
      : userPermissions.includes(requiredPermission);

    if (!isAllowed) {
      const denied = Array.isArray(requiredPermission) ? requiredPermission[0] : requiredPermission;
      return <Navigate to="/403" state={{ deniedPermission: denied }} replace />;
    }
  }

  return children ? <>{children}</> : <Outlet />;
};

export default ProtectedRoute;
