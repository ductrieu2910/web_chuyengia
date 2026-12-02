export type MasterDataType =
  | 'contract_type'
  | 'professional_role'
  | 'specialization'
  | 'standard'
  | 'training_course'
  | 'certification'
  | 'skill'
  | 'certification_standard'
  | 'personnel_type'; // Giữ lại cho việc migration dữ liệu cũ nếu cần

export type CertificationCycleUnit = 'DAY' | 'MONTH' | 'YEAR';

export const CERTIFICATION_STANDARD_TYPE_FLAGS = [
  'A',
  'LA',
  'TE',
  'O',
  'ANLM',
  'LNLM',
  'TNLM',
  'NLM',
] as const;

export interface CertificationStandardSubGroup {
  id: string;
  code: string;
  name: string;
}

export interface CertificationStandardClause {
  id: string;
  code: string;
  name: string;
  description: string;
}

export interface CertificationStandardCodeLink {
  code: string;
  name: string;
}

export interface CertificationStandardDetail {
  subGroups: CertificationStandardSubGroup[];
  clauses: CertificationStandardClause[];
  codes: CertificationStandardCodeLink[];
}

export interface MasterDataItem {
  id: string;
  type: MasterDataType;
  code: string;
  name: string;
  normalizedName: string;
  description?: string;
  durationValue?: number;
  durationUnit?: 'day' | 'month' | 'year';
  // Các trường nghiệp vụ theo LIMS cho module Chuẩn mực chứng nhận
  productName?: string;
  requirement?: string;
  cycle?: number;
  cycleUnit?: CertificationCycleUnit;
  warningDays?: number;
  applicableTypes?: string[];
  subGroups?: CertificationStandardSubGroup[];
  subGroupCount?: number;
  clauseCount?: number;
  codeCount?: number;
  limsId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasterDataModuleConfig {
  type: MasterDataType;
  label: string;
  title: string;
  slug: string;
  route: string;
  codePrefix: string;
  isMultiSelect: boolean;
  description: string;
  iconName: string;
}

export const MASTER_DATA_MODULES: MasterDataModuleConfig[] = [
  {
    type: 'contract_type',
    label: 'Hợp đồng',
    title: 'Hợp đồng',
    slug: 'contract-types',
    route: '/contract-types',
    codePrefix: 'HD',
    isMultiSelect: false,
    description: 'Quản lý các loại hợp đồng công tác và loại hình làm việc (Hợp đồng lao động, tư vấn, dịch vụ...)',
    iconName: 'FileTextOutlined',
  },
  {
    type: 'professional_role',
    label: 'Vai trò',
    title: 'Vai trò',
    slug: 'professional-roles',
    route: '/professional-roles',
    codePrefix: 'VT',
    isMultiSelect: true,
    description: 'Quản lý các vai trò năng lực (Trưởng đoàn đánh giá, Chuyên gia kỹ thuật, Giảng viên...)',
    iconName: 'AuditOutlined',
  },
  {
    type: 'specialization',
    label: 'Chuyên môn',
    title: 'Chuyên môn',
    slug: 'specializations',
    route: '/specializations',
    codePrefix: 'LV',
    isMultiSelect: true,
    description: 'Quản lý các lĩnh vực chuyên môn (IT, Tài chính, Y tế, Giáo dục, Pháp lý...)',
    iconName: 'AppstoreOutlined',
  },
  {
    type: 'standard',
    label: 'Tiêu chuẩn',
    title: 'Tiêu chuẩn',
    slug: 'standards',
    route: '/standards',
    codePrefix: 'TC',
    isMultiSelect: true,
    description: 'Quản lý các tiêu chuẩn quốc tế & trong nước (ISO 9001, ISO 27001, HACCP, GMP...)',
    iconName: 'SafetyCertificateOutlined',
  },
  {
    type: 'training_course',
    label: 'Đào tạo',
    // title: 'Khóa đào tạo'
    title: 'Đào tạo',
    slug: 'training-courses',
    route: '/training-courses',
    codePrefix: 'DT',
    isMultiSelect: true,
    description: 'Quản lý các khóa đào tạo chuyên sâu đã hoàn thành',
    iconName: 'ReadOutlined',
  },
  {
    type: 'certification',
    label: 'Chứng chỉ',
    title: 'Chứng chỉ',
    slug: 'certifications',
    route: '/certifications',
    codePrefix: 'CC',
    isMultiSelect: true,
    description: 'Quản lý các chứng chỉ nghề nghiệp quốc tế (IRCA Lead Auditor, CISA, CISSP, PMP...)',
    iconName: 'TrophyOutlined',
  },
  {
    type: 'skill',
    label: 'Kỹ năng',
    title: 'Kỹ năng',
    slug: 'skills',
    route: '/skills',
    codePrefix: 'KN',
    isMultiSelect: true,
    description: 'Quản lý các kỹ năng chuyên môn trọng tâm (Kiểm toán bảo mật, Đánh giá quy trình...)',
    iconName: 'ThunderboltOutlined',
  },
  {
    type: 'certification_standard',
    label: 'Chuẩn mực',
    title: 'Chuẩn mực chứng nhận',
    slug: 'certification-standards',
    route: '/certification-standards',
    codePrefix: 'CM',
    isMultiSelect: true,
    description: 'Quản lý danh mục chuẩn mực chứng nhận đồng bộ từ hệ thống LIMS VinaCert',
    iconName: 'CheckCircleOutlined',
  },
];

export interface CreateMasterDataItemDTO {
  type: MasterDataType;
  code?: string;
  name: string;
  description?: string;
  durationValue?: number;
  durationUnit?: 'day' | 'month' | 'year';
  productName?: string;
  requirement?: string;
  cycle?: number;
  cycleUnit?: CertificationCycleUnit;
  warningDays?: number;
  applicableTypes?: string[];
  subGroups?: CertificationStandardSubGroup[];
  limsId?: string;
}

export interface UpdateMasterDataItemDTO {
  name?: string;
  description?: string;
  durationValue?: number;
  durationUnit?: 'day' | 'month' | 'year';
  productName?: string;
  requirement?: string;
  cycle?: number;
  cycleUnit?: CertificationCycleUnit;
  warningDays?: number;
  applicableTypes?: string[];
  subGroups?: CertificationStandardSubGroup[];
}

export interface GetMasterDataParams {
  keyword?: string;
  page?: number;
  pageSize?: number;
  sortField?: string;
  sortOrder?: 'ascend' | 'descend';
}

export interface GetMasterDataResponse {
  data: MasterDataItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MergeMasterDataDTO {
  type: MasterDataType;
  sourceIds: string[];
  targetId: string;
}

export interface MergeResult {
  success: boolean;
  targetItem: MasterDataItem;
  mergedCount: number;
  affectedExpertsCount: number;
}
