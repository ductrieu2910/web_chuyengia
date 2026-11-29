import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getUserPermissions } from '../config/permissions';
import { setAppLanguage } from '../i18n';
import i18next from '../i18n';
import {
  login as apiLogin,
  logout as apiLogout,
  switchUser as apiSwitchUser,
} from '../services/auth.service';
import type { AuthUser, LoginCredentials, Permission, Role, UserRole } from '../types/auth';
import { getStoredCurrentUser, hasUserPermission } from '../utils/rbac';

export interface AuthContextType {
  user: AuthUser | null;
  role: Role | undefined;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasPermission: (permission: Permission) => boolean;
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  logout: () => Promise<void>;
  switchUser: (userId: string) => Promise<AuthUser>;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Khởi tạo trạng thái phiên đăng nhập từ localStorage
  const refreshUser = useCallback(() => {
    const current = getStoredCurrentUser();
    setUser(current);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Kiểm tra quyền của người dùng hiện tại (kết hợp cả Role và Module phân quyền)
  const hasPermission = useCallback(
    (permission: Permission): boolean => {
      if (!user || user.status !== 'active') {
        return false;
      }
      return hasUserPermission(user, permission);
    },
    [user],
  );

  const handleLogin = async (credentials: LoginCredentials): Promise<AuthUser> => {
    setIsLoading(true);
    try {
      const loggedUser = await apiLogin(credentials);
      if (loggedUser.language) {
        setAppLanguage(loggedUser.language, loggedUser.id);
      } else {
        const cur = (i18next.language || 'vi').startsWith('en') ? 'en' : 'vi';
        loggedUser.language = cur;
        setAppLanguage(cur, loggedUser.id);
      }
      setUser(loggedUser);
      return loggedUser;
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    setIsLoading(true);
    try {
      await apiLogout();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchUser = async (userId: string): Promise<AuthUser> => {
    setIsLoading(true);
    try {
      const switched = await apiSwitchUser(userId);
      if (switched.language) {
        setAppLanguage(switched.language, switched.id);
      }
      setUser(switched);
      return switched;
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role,
        isAuthenticated: Boolean(user && user.status === 'active'),
        isLoading,
        hasPermission,
        login: handleLogin,
        logout: handleLogout,
        switchUser: handleSwitchUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

/**
 * Hook useAuth cung cấp toàn bộ trạng thái và hành động xác thực
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return context;
}

export interface UsePermissionObjectReturn {
  can: (permission: Permission | Permission[], options?: { requireAll?: boolean }) => boolean;
  hasPermission: (permission: Permission | Permission[], options?: { requireAll?: boolean }) => boolean;
  user: AuthUser | null;
  role: UserRole | undefined;
  permissions: Permission[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isUser: boolean;
}

/**
 * Hook kiểm tra quyền truy cập theo RBAC
 * - Khi truyền tham số permission: trả về boolean (true/false)
 * - Khi không truyền tham số: trả về object chứa { can, hasPermission, user, role, ... }
 *
 * @example
 * const canManageUsers = usePermission('user:manage'); // boolean
 * const { can } = usePermission(); // object
 */
export function usePermission(permission: Permission): boolean;
export function usePermission(): UsePermissionObjectReturn;
export function usePermission(permission?: Permission): boolean | UsePermissionObjectReturn {
  const { user, role, hasPermission: authHasPermission } = useAuth();

  if (permission) {
    return authHasPermission(permission);
  }

  const can = (
    perm: Permission | Permission[],
    options: { requireAll?: boolean } = { requireAll: false },
  ): boolean => {
    if (!user || user.status !== 'active') return false;
    if (Array.isArray(perm)) {
      if (perm.length === 0) return true;
      if (options.requireAll) {
        return perm.every((p) => authHasPermission(p));
      }
      return perm.some((p) => authHasPermission(p));
    }
    return authHasPermission(perm);
  };

  const permissions = getUserPermissions(user);

  return {
    can,
    hasPermission: can,
    user,
    role,
    permissions,
    isSuperAdmin: role === 'superadmin',
    isAdmin: role === 'admin',
    isUser: role === 'user',
  };
}

export default useAuth;
