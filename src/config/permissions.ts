import type {
  AdminModule,
  AuthUser,
  MasterDataAction,
  MasterDataPermission,
  Permission,
  Role,
} from '../types/auth';

/**
 * Bảng ánh xạ module của Admin sang danh sách Permissions
 * Mỗi module được chọn sẽ cấp toàn bộ quyền liên quan đến module đó.
 */
export const ADMIN_MODULE_PERMISSIONS: Record<AdminModule, Permission[]> = {
  experts: ['expert:manage', 'expert:view_all'],
  users: ['user:manage'],
  profile_requests: ['profile_request:review'],
  teaching_applications: ['teaching_application:review'],
  schedule: ['schedule:manage', 'schedule:view'],
  contract_type: [
    'md:contract_type:view',
    'md:contract_type:create',
    'md:contract_type:edit',
    'md:contract_type:toggle_status',
    'md:contract_type:delete_merge',
    'md:contract_type:import_export',
  ],
  professional_role: [
    'md:professional_role:view',
    'md:professional_role:create',
    'md:professional_role:edit',
    'md:professional_role:toggle_status',
    'md:professional_role:delete_merge',
    'md:professional_role:import_export',
  ],
  specialization: [
    'md:specialization:view',
    'md:specialization:create',
    'md:specialization:edit',
    'md:specialization:toggle_status',
    'md:specialization:delete_merge',
    'md:specialization:import_export',
  ],
  standard: [
    'md:standard:view',
    'md:standard:create',
    'md:standard:edit',
    'md:standard:toggle_status',
    'md:standard:delete_merge',
    'md:standard:import_export',
  ],
  training_course: [
    'md:training_course:view',
    'md:training_course:create',
    'md:training_course:edit',
    'md:training_course:toggle_status',
    'md:training_course:delete_merge',
    'md:training_course:import_export',
  ],
  certification: [
    'md:certification:view',
    'md:certification:create',
    'md:certification:edit',
    'md:certification:toggle_status',
    'md:certification:delete_merge',
    'md:certification:import_export',
  ],
  skill: [
    'md:skill:view',
    'md:skill:create',
    'md:skill:edit',
    'md:skill:toggle_status',
    'md:skill:delete_merge',
    'md:skill:import_export',
  ],
  certification_standard: [
    'md:certification_standard:view',
    'md:certification_standard:create',
    'md:certification_standard:edit',
    'md:certification_standard:toggle_status',
    'md:certification_standard:delete_merge',
    'md:certification_standard:import_export',
  ],
};

/**
 * Bảng ánh xạ quyền hạn theo vai trò (Role-Based Access Control matrix)
 * - superadmin: Dashboard, Quản lý tài khoản Admin, Quản lý code, 7 Module Master Data
 * - admin: Dashboard dạng ô, và các module được cấp quyền
 * - user: Chương trình đào tạo và Hồ sơ cá nhân
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  superadmin: [
    'dashboard:view',
    'user:manage',
    'profile:view_own',
    'code:manage',
  ],
  admin: [
    'dashboard:view',
    'profile:view_own',
  ],
  user: [
    'profile:view_own',
    'profile:request_update',
    'schedule:view',
    'teaching_application:apply',
  ],
};

import { MASTER_DATA_MODULES } from '../types/masterData';

const ALL_MD_ACTIONS: MasterDataAction[] = [
  'view',
  'create',
  'edit',
  'toggle_status',
  'delete_merge',
  'import_export',
];

/**
 * Danh sách toàn bộ quyền Master Data (8 module x 6 actions)
 */
export const ALL_MASTER_DATA_PERMISSIONS: MasterDataPermission[] = MASTER_DATA_MODULES.flatMap((mod) =>
  ALL_MD_ACTIONS.map((action) => `md:${mod.type}:${action}` as MasterDataPermission),
);

/**
 * Bảng ánh xạ route trong hệ thống tới Permission tương ứng cần có để truy cập
 */
export const ROUTE_PERMISSIONS: Record<string, Permission> = {
  '/dashboard': 'dashboard:view',
  '/users': 'user:manage',
  '/users/create': 'user:manage',
  '/users/:id/edit': 'user:manage',
  '/experts': 'expert:view_all',
  '/experts/create': 'expert:manage',
  '/experts/:id': 'expert:view_all',
  '/experts/:id/edit': 'expert:manage',
  '/codes': 'code:manage',
  '/codes/:code': 'code:manage',
  '/me': 'profile:view_own',
  '/profile-requests': 'profile_request:review',
  '/teaching-applications': 'teaching_application:review',
  '/schedule': 'schedule:view',
  // 8 Module Master Data
  '/personnel-types': 'md:personnel_type:view',
  '/contract-types': 'md:contract_type:view',
  '/professional-roles': 'md:professional_role:view',
  '/specializations': 'md:specialization:view',
  '/standards': 'md:standard:view',
  '/training-courses': 'md:training_course:view',
  '/certifications': 'md:certification:view',
  '/skills': 'md:skill:view',
  '/certification-standards': 'md:certification_standard:view',
  '/certification-standards/:id': 'md:certification_standard:view',
};

/**
 * Lấy danh sách toàn bộ quyền hạn mà một người dùng sở hữu (tính theo Role + adminModules + masterDataPermissions)
 */
export function getUserPermissions(user: AuthUser | null | undefined): Permission[] {
  if (!user || user.status !== 'active') {
    return [];
  }

  const basePermissions = [...(ROLE_PERMISSIONS[user.role] || [])];

  // Superadmin có toàn quyền trên tất cả 8 module Master Data
  if (user.role === 'superadmin') {
    basePermissions.push(...ALL_MASTER_DATA_PERMISSIONS);
  }

  // Admin có quyền theo adminModules và masterDataPermissions được cấp
  if (user.role === 'admin') {
    if (user.adminModules && Array.isArray(user.adminModules)) {
      for (const mod of user.adminModules) {
        const modPerms = ADMIN_MODULE_PERMISSIONS[mod] || [];
        basePermissions.push(...modPerms);
      }
    }

    if (user.masterDataPermissions) {
      for (const [type, actions] of Object.entries(user.masterDataPermissions)) {
        if (Array.isArray(actions)) {
          for (const action of actions) {
            basePermissions.push(`md:${type}:${action}` as MasterDataPermission);
          }
        }
      }
    }
  }

  return Array.from(new Set(basePermissions));
}

/**
 * Kiểm tra xem một vai trò có quyền hạn cụ thể hay không (fallback khi chỉ có role)
 */
export function hasPermission(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) {
    return false;
  }
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}
