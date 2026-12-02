export type Role = 'superadmin' | 'admin' | 'user';

// Alias phục vụ tương thích
export type UserRole = Role;

export type AdminModule =
  | 'experts'
  | 'users'
  | 'schedule'
  | 'profile_requests'
  | 'teaching_applications'
  | 'contract_type'
  | 'professional_role'
  | 'specialization'
  | 'standard'
  | 'training_course'
  | 'certification'
  | 'skill'
  | 'certification_standard';

export interface AdminModuleConfig {
  key: AdminModule;
  label: string;
  description: string;
}

export const ADMIN_MODULES: AdminModuleConfig[] = [
  {
    key: 'experts',
    label: 'Quản lý chuyên gia',
    description: 'Thêm chuyên gia cơ bản, xem danh sách và chi tiết chuyên gia',
  },
  {
    key: 'users',
    label: 'Quản lý tài khoản',
    description: 'Quản lý danh sách tài khoản chuyên gia (role user)',
  },
  {
    key: 'schedule',
    label: 'Chương trình',
    description: 'Tạo chương trình, phân công trực tiếp và mở ứng tuyển',
  },
  {
    key: 'profile_requests',
    label: 'Yêu cầu phê duyệt',
    description: 'Phê duyệt hồ sơ chuyên gia và bảng code',
  },
  {
    key: 'teaching_applications',
    label: 'Duyệt ứng tuyển giảng dạy',
    description: 'Xét duyệt đơn ứng tuyển của chuyên gia vào chương trình mở',
  },
  {
    key: 'contract_type',
    label: 'Loại hợp đồng',
    description: 'Quản lý danh mục loại hợp đồng và loại hình làm việc',
  },
  {
    key: 'professional_role',
    label: 'Vai trò',
    description: 'Quản lý danh mục vai trò năng lực của chuyên gia',
  },
  {
    key: 'specialization',
    label: 'Chuyên môn',
    description: 'Quản lý danh mục chuyên môn của chuyên gia',
  },
  {
    key: 'standard',
    label: 'Tiêu chuẩn áp dụng',
    description: 'Quản lý danh mục tiêu chuẩn đánh giá, chứng nhận',
  },
  {
    key: 'training_course',
    label: 'Khóa đào tạo',
    description: 'Quản lý danh mục khóa đào tạo, bồi dưỡng',
  },
  {
    key: 'certification',
    label: 'Chứng chỉ chuyên nghiệp',
    description: 'Quản lý danh mục chứng chỉ nghề nghiệp quốc tế',
  },
  {
    key: 'skill',
    label: 'Kỹ năng chuyên môn',
    description: 'Quản lý danh mục kỹ năng chuyên môn trọng tâm',
  },
  {
    key: 'certification_standard',
    label: 'Chuẩn mực chứng nhận',
    description: 'Quản lý danh mục chuẩn mực chứng nhận (nguồn LIMS VinaCert)',
  },
];

export interface AdminModulePermissionCluster {
  key: string;
  label: string;
  subText?: string;
  modules: AdminModule[];
  iconName?: string;
}

export const ADMIN_PERMISSION_CLUSTERS: AdminModulePermissionCluster[] = [
  {
    key: 'cluster_experts',
    label: 'Quản lý chuyên gia',
    subText: 'Bao gồm: Danh sách chuyên gia, Yêu cầu phê duyệt',
    modules: ['experts', 'profile_requests'],
  },
  {
    key: 'cluster_schedule',
    label: 'Chương trình',
    subText: 'Bao gồm: Chương trình, Duyệt ứng tuyển giảng dạy',
    modules: ['schedule', 'teaching_applications'],
  },
  {
    key: 'contract_type',
    label: 'Loại hợp đồng',
    modules: ['contract_type'],
  },
  {
    key: 'professional_role',
    label: 'Vai trò',
    modules: ['professional_role'],
  },
  {
    key: 'specialization',
    label: 'Chuyên môn',
    modules: ['specialization'],
  },
  {
    key: 'standard',
    label: 'Tiêu chuẩn áp dụng',
    modules: ['standard'],
  },
  {
    key: 'training_course',
    label: 'Khóa đào tạo',
    modules: ['training_course'],
  },
  {
    key: 'certification',
    label: 'Chứng chỉ chuyên nghiệp',
    modules: ['certification'],
  },
  {
    key: 'skill',
    label: 'Kỹ năng chuyên môn',
    modules: ['skill'],
  },
  {
    key: 'certification_standard',
    label: 'Chuẩn mực chứng nhận',
    modules: ['certification_standard'],
  },
];

/**
 * Tự động cấp cả cụm nếu admin có ít nhất 1 module trong cụm
 */
export function normalizeAdminModules(modules: AdminModule[] = []): AdminModule[] {
  const set = new Set<AdminModule>(modules);
  if (set.has('experts') || set.has('users') || set.has('profile_requests')) {
    set.add('experts');
    set.add('users');
    set.add('profile_requests');
  }
  if (set.has('schedule') || set.has('teaching_applications')) {
    set.add('schedule');
    set.add('teaching_applications');
  }
  return Array.from(set);
}

import type { MasterDataType } from './masterData';

export type MasterDataAction =
  'view' | 'create' | 'edit' | 'toggle_status' | 'delete_merge' | 'import_export';

export const MASTER_DATA_ACTIONS: { key: MasterDataAction; label: string }[] = [
  { key: 'view', label: 'Xem danh sách' },
  { key: 'create', label: 'Thêm mới' },
  { key: 'edit', label: 'Chỉnh sửa' },
  { key: 'toggle_status', label: 'Ẩn / Hiện' },
  { key: 'delete_merge', label: 'Xóa / Gộp' },
  { key: 'import_export', label: 'Import / Export' },
];

export type MasterDataPermission = `md:${MasterDataType}:${MasterDataAction}`;

export type Permission =
  | 'dashboard:view'
  | 'schedule:view'
  | 'schedule:manage'
  | 'user:manage'
  | 'expert:manage'
  | 'expert:view_all'
  | 'code:manage'
  | 'profile:view_own'
  | 'profile:request_update'
  | 'profile_request:review'
  | 'teaching_application:review'
  | 'teaching_application:apply'
  | MasterDataPermission;

export interface UserAccount {
  id: string;
  username: string;
  password?: string; // Mật khẩu (chỉ dùng cho prototype)
  fullName: string;
  email: string; // Đồng bộ với personalEmail để tương thích với các module khác
  personalEmail: string; // Email cá nhân (dùng để đăng nhập)
  companyEmail?: string; // Email công ty
  phone?: string; // Số điện thoại liên hệ
  role: Role;
  adminModules?: AdminModule[]; // Danh sách các module được cấp quyền cho tài khoản Admin
  masterDataPermissions?: Partial<Record<MasterDataType, MasterDataAction[]>>; // Quyền hạn theo từng module Master Data (tương thích)
  status: 'active' | 'locked';
  expertId?: string; // Bắt buộc nếu role = 'user', gắn với đúng 1 expert trong mockExperts
  mustChangePassword?: boolean; // Yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên
  language?: 'vi' | 'en'; // Ngôn ngữ giao diện đã chọn ('vi' | 'en')
  activeSessionToken?: string; // Token phiên làm việc hiện tại (dùng để vô hiệu hóa các phiên khác)
  tokenVersion?: number; // Phiên bản token xác thực
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export type AuthUser = Omit<UserAccount, 'password'>;

export interface LoginCredentials {
  username: string;
  password?: string;
}

export interface CreateUserDTO {
  username: string;
  password?: string;
  fullName: string;
  email?: string;
  personalEmail: string;
  companyEmail?: string;
  phone?: string;
  role: Role;
  adminModules?: AdminModule[];
  masterDataPermissions?: Partial<Record<MasterDataType, MasterDataAction[]>>;
  status?: 'active' | 'locked';
  expertId?: string;
  language?: 'vi' | 'en';
}

export interface UpdateUserDTO {
  fullName?: string;
  email?: string;
  personalEmail?: string;
  companyEmail?: string;
  phone?: string;
  role?: Role;
  adminModules?: AdminModule[];
  masterDataPermissions?: Partial<Record<MasterDataType, MasterDataAction[]>>;
  status?: 'active' | 'locked';
  expertId?: string;
  password?: string;
  language?: 'vi' | 'en';
}

export interface GetUsersParams {
  keyword?: string;
  role?: Role | 'all';
  status?: 'active' | 'locked' | 'all';
  page?: number;
  pageSize?: number;
}

export interface GetUsersResponse {
  data: AuthUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const ROLE_LABELS: Record<Role, { label: string; color: string; description: string }> = {
  superadmin: {
    label: 'Super Admin',
    color: 'red',
    description: 'Toàn quyền hệ thống, duy nhất được quản lý tài khoản (/users)',
  },
  admin: {
    label: 'Quản trị viên',
    color: 'blue',
    description: 'Dùng Dashboard, Lịch làm việc, Quản lý chuyên gia và Quản lý code',
  },
  user: {
    label: 'Chuyên gia (User)',
    color: 'green',
    description: 'Chỉ xem hồ sơ của chính mình (/me), chỉ đọc, không truy cập route khác',
  },
};
