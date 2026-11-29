import type { ExpertStatus } from './expert';

export interface DashboardKPIs {
  totalExperts: number;
  totalAdmins: number;
  pendingReviewRequests: number; // số yêu cầu phê duyệt đang chờ (hồ sơ + code)
  pendingApplications: number; // số đơn ứng tuyển đang chờ
  upcomingSchedulesCount: number; // lịch làm việc sắp tới
  activeExperts: number;
  pendingExperts: number;
  suspendedExperts: number;
  rejectedExperts: number;
  totalMandays: number;
  averageMandays: number;
  newExpertsThisMonth: number;
  monthlyGrowthRate: number; // Tỷ lệ tăng trưởng so với tháng trước (%)
}

export interface MonthlyGrowthPoint {
  month: string; // YYYY-MM
  label: string; // MM/YYYY
  total: number; // Tổng lũy kế đến tháng đó
  newExperts: number; // Số lượng tạo mới trong tháng
  active: number;
  pending: number;
}

export interface StatusDistributionItem {
  status: ExpertStatus;
  label: string;
  count: number;
  percentage: number;
}

export interface SpecializationDistributionItem {
  specialization: string;
  count: number;
  percentage: number;
}

export interface DashboardStats {
  kpis: DashboardKPIs;
  monthlyGrowth: MonthlyGrowthPoint[];
  statusDistribution: StatusDistributionItem[];
  specializationDistribution: SpecializationDistributionItem[];
}
