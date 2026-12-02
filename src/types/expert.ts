import type { ExpertCode } from './code';

export type ExpertStatus = 'active' | 'pending' | 'rejected' | 'suspended' | 'draft';

export const SPEC_COLOR_MAP: Record<string, string> = {
  IT: 'cyan',
  Finance: 'green',
  Marketing: 'magenta',
  HR: 'orange',
  Legal: 'purple',
  Healthcare: 'volcano',
  Education: 'blue',
  Other: 'default',
};

export interface ExpertDocument {
  id: string;
  name: string;
  url: string;
  uploadedAt: string;
}

export interface ExpertExperience {
  id: string;
  organization: string;
  position: string;
  startDate: string;
  endDate?: string;
  description?: string;
}

export interface ExpertActivity {
  id: string;
  title: string;
  date: string;
  description?: string;
}

export type CodeItemStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'supplement_required';

export interface ExpertCodeItem {
  id: string;
  expertId?: string;
  standard: string;         // Tiêu chuẩn
  role: string;             // Vai trò
  code: string;             // Code
  evaluationMethod: string; // Phương pháp đánh giá năng lực
  description?: string;     // Diễn giải
  interpretation?: string;  // Alias cho Diễn giải
  validPeriod?: string;     // Thời gian
  time?: string;            // Alias cho Thời gian
  approvedAt?: string;      // Ngày duyệt
  documentName?: string;    // Hồ sơ đính kèm minh chứng
  documentUrl?: string;
  status: CodeItemStatus;   // Nháp / Chờ duyệt / Đã duyệt / Từ chối / Cần bổ sung
  rejectReason?: string;
  supplementReason?: string;
  supplementNote?: string;
  rejectionReason?: string;
  note?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ExpertAccountStatus =
  | 'no_account'
  | 'has_account'
  | 'unregistered'
  | 'registered'
  | 'pending'
  | 'approved';

export interface Expert {
  id: string;
  expertName: string;
  email: string;
  personalEmail?: string;   // Email cá nhân (thông tin đăng nhập chính)
  companyEmail?: string;    // Email công ty (thông tin đăng nhập phụ)
  phone: string;
  userId?: string;          // Khóa ngoại liên kết 1-1 tới bảng UserAccount
  isDeleted?: boolean;      // Đánh dấu xóa mềm
  workplace?: string;       // Đơn vị công tác (giữ trong database, ẩn khỏi giao diện)
  type?: string;            // Cũ: Loại hình nhân sự (đã gộp vào contract)
  legacyPersonnelType?: string; // Dữ liệu cũ của loại hình nhân sự để không mất mát thông tin
  contract: string;         // Loại hợp đồng (dùng chung cho cả loại hợp đồng và loại hình làm việc)
  specialization: string[];
  experience?: number;
  training?: string[];
  standards: string[];
  role: string;
  code?: ExpertCode;
  approvedCodes?: string[];        // Danh sách các mã classCode đã được phê duyệt của chuyên gia
  manday: number;
  status: ExpertStatus;
  accountStatus?: ExpertAccountStatus;
  codeRows?: ExpertCodeItem[]; // Bảng Vai trò & Code riêng biệt
  documents: ExpertDocument[];
  experiences: ExpertExperience[];
  activities: ExpertActivity[];
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  city?: string;
  country?: string;
  skills?: string[];
  certifications?: string[];
  education?: string;
  rejectionReason?: string;
  suspensionReason?: string;
  // Master Data Foreign Keys & Multi-select
  personnelTypeId?: string;
  contractTypeId?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  roleIds?: string[];
  roles?: string[];
  specializationIds?: string[];
  standardIds?: string[];
  trainingIds?: string[];
  trainingCourseIds?: string[];
  certificationIds?: string[];
  skillIds?: string[];
  certificationStandards?: string[];
  certificationStandardIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GetExpertsParams {
  keyword?: string;
  type?: string | string[];
  contract?: string | string[];
  specialization?: string | string[];
  standards?: string | string[];
  role?: string | string[];
  trainingCourses?: string | string[];
  certifications?: string | string[];
  skills?: string | string[];
  codes?: string | string[];
  status?: ExpertStatus | 'all';
  sortField?: keyof Expert | string;
  sortOrder?: 'ascend' | 'descend' | 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface GetExpertsResponse {
  data: Expert[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type CreateExpertDTO = Omit<
  Expert,
  'id' | 'createdAt' | 'updatedAt' | 'activities' | 'code'
> & {
  code?: ExpertCode;
  activities?: ExpertActivity[];
};

export type UpdateExpertDTO = Partial<Omit<Expert, 'id' | 'createdAt'>>;

export interface CreateBasicExpertDTO {
  expertName: string;
  email: string;
  personalEmail?: string;
  companyEmail?: string;
  phone: string;
  workplace?: string;
  specialization: string[];
}

export interface CreateExpertWithAccountDTO {
  expertName: string;
  personalEmail: string;
  companyEmail?: string;
  phone: string;
  workplace?: string;
  contract?: string;
  contractTypeId?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  specialization: string[];
  specializationIds?: string[];
  standards?: string[];
  standardIds?: string[];
  role?: string;
  roleIds?: string[];
  roles?: string[];
  training?: string[];
  trainingCourseIds?: string[];
  certifications?: string[];
  certificationIds?: string[];
  skills?: string[];
  skillIds?: string[];
  certificationStandards?: string[];
  certificationStandardIds?: string[];
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  city?: string;
  country?: string;
  education?: string;
}

export interface CreateExpertResult {
  expert: Expert;
  initialPassword: string;
}

