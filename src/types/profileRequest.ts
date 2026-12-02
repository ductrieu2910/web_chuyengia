import type { Expert } from './expert';

export type RequestType = 'profile_update' | 'code_approval';

/**
 * Trạng thái của một yêu cầu thay đổi hồ sơ chuyên gia:
 * Chờ duyệt | Đã duyệt | Từ chối | Cần bổ sung | Đã rút/hủy
 */
export type ProfileRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'supplement_required'
  | 'cancelled';

/**
 * Chi tiết một trường thông tin được đề xuất thay đổi
 */
export interface ProfileFieldChange {
  field: string;
  label: string;
  oldValue: unknown;
  newValue: unknown;
}

/**
 * Xung đột (conflict) giữa giá trị cũ lúc gửi yêu cầu và giá trị hiện tại của chuyên gia
 */
export interface ProfileRequestConflict {
  field: string;
  label: string;
  oldValue: unknown;
  currentValue: unknown;
  newValue: unknown;
}

/**
 * Yêu cầu thay đổi hồ sơ hoặc bảng code do User gửi lên
 */
export interface ProfileChangeRequest {
  id: string;
  requestType: RequestType; // 'profile_update' (hồ sơ) | 'code_approval' (bảng code)
  expertId: string;
  requestedBy: string; // ID tài khoản người dùng (role 'user') gửi yêu cầu
  status: ProfileRequestStatus;
  changes?: ProfileFieldChange[]; // Dùng cho loại profile_update
  codeRows?: import('./expert').ExpertCodeItem[]; // Dùng cho loại code_approval
  note?: string; // Ghi chú / lý do của người gửi
  reviewedBy?: string; // ID người duyệt (admin / superadmin)
  reviewedAt?: string; // Thời điểm duyệt / từ chối (ISO string)
  reviewNote?: string; // Nhận xét / phản hồi của người duyệt / lý do từ chối
  supplementNote?: string; // Yêu cầu nội dung bổ sung
  createdAt: string;
  updatedAt?: string;
  expertName?: string;
  requestedByUsername?: string;
}

/**
 * Chi tiết một yêu cầu thay đổi kèm thông tin hồ sơ hiện tại và danh sách xung đột (nếu có)
 */
export interface ProfileChangeRequestDetail extends ProfileChangeRequest {
  expert: Expert | null;
  conflicts: ProfileRequestConflict[];
}

/**
 * Tham số truy vấn danh sách yêu cầu thay đổi hồ sơ (dành cho Admin/Superadmin)
 */
export interface GetChangeRequestsParams {
  type?: RequestType | 'all';
  status?: ProfileRequestStatus | 'all';
  keyword?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Kết quả phân trang danh sách yêu cầu thay đổi hồ sơ
 */
export interface GetChangeRequestsResponse {
  data: ProfileChangeRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Danh sách các trường thông tin mà User (Chuyên gia) ĐƯỢC PHÉP đề xuất chỉnh sửa:
 * phone, gender, dateOfBirth, address, city, country, skills, certifications,
 * education, training, experiences, documents (chỉ thêm mới).
 */
export const EDITABLE_FIELDS_BY_USER = [
  'expertName',
  'phone',
  'gender',
  'dateOfBirth',
  'address',
  'city',
  'country',
  'type',
  'personnelTypeId',
  'contract',
  'contractTypeId',
  'role',
  'roles',
  'roleIds',
  'specialization',
  'specializationIds',
  'standards',
  'standardIds',
  'education',
  'experience',
  'manday',
  'skills',
  'skillIds',
  'certifications',
  'certificationIds',
  'certificationStandards',
  'certificationStandardIds',
  'training',
  'trainingCourseIds',
  'experiences',
  'documents',
] as const;

export type EditableProfileField = (typeof EDITABLE_FIELDS_BY_USER)[number];

/**
 * Danh sách các trường hệ thống mà User (Chuyên gia) TUYỆT ĐỐI KHÔNG ĐƯỢC SỬA:
 * id (khóa chính không đổi), status (trạng thái tài khoản do Quản trị viên quản lý).
 */
export const READONLY_FIELDS_FOR_USER = [
  'id',
  'status',
] as const;

export type ReadonlyProfileField = (typeof READONLY_FIELDS_FOR_USER)[number];

/**
 * Bảng ánh xạ nhãn hiển thị tiếng Việt cho các trường thông tin hồ sơ
 */
export const PROFILE_FIELD_LABELS: Record<string, string> = {
  id: 'Mã định danh chuyên gia',
  expertName: 'Họ và tên chuyên gia',
  email: 'Email',
  phone: 'Số điện thoại',
  gender: 'Giới tính',
  dateOfBirth: 'Ngày sinh',
  address: 'Địa chỉ',
  city: 'Tỉnh / Thành phố',
  country: 'Quốc gia',
  type: 'Loại hình nhân sự (cũ)',
  personnelTypeId: 'Mã loại hình nhân sự (cũ)',
  contract: 'Loại hợp đồng',
  contractTypeId: 'Mã loại hợp đồng',
  role: 'Vai trò chính',
  roles: 'Danh sách vai trò',
  roleIds: 'Mã vai trò',
  specialization: 'Chuyên môn',
  specializationIds: 'Mã chuyên môn',
  standards: 'Tiêu chuẩn áp dụng',
  standardIds: 'Mã tiêu chuẩn áp dụng',
  skills: 'Kỹ năng chuyên môn',
  skillIds: 'Mã kỹ năng chuyên môn',
  certifications: 'Chứng chỉ chuyên nghiệp',
  certificationIds: 'Mã chứng chỉ chuyên nghiệp',
  certificationStandards: 'Chuẩn mực chứng nhận',
  certificationStandardIds: 'Mã chuẩn mực chứng nhận',
  education: 'Trình độ học vấn',
  experience: 'Số năm kinh nghiệm',
  training: 'Khóa đào tạo',
  trainingCourseIds: 'Mã khóa đào tạo',
  experiences: 'Kinh nghiệm công tác',
  documents: 'Hồ sơ & Tài liệu đính kèm',
  manday: 'Mức manday đề xuất',
  status: 'Trạng thái hoạt động',
  code: 'Mã ngành chuyên gia',
};
