import { getLocalUsersStore } from './auth.service';
import { getExpertsSnapshot, getSimulateError } from './expert.service';
import { getLocalProfileRequestsStore } from './profileRequest.service';
import { getLocalSchedulesStore } from './schedule.service';
import { getLocalApplicationsStore } from './teachingApplication.service';
import type {
  DashboardKPIs,
  DashboardStats,
  MonthlyGrowthPoint,
  SpecializationDistributionItem,
  StatusDistributionItem,
} from '../types/dashboard';
import type { ExpertStatus } from '../types/expert';
import { delay } from '../utils/delay';
import { assertPermission } from '../utils/rbac';

const STATUS_LABELS: Record<ExpertStatus, string> = {
  active: 'Đang hoạt động',
  pending: 'Chờ duyệt',
  suspended: 'Tạm đình chỉ',
  rejected: 'Đã từ chối',
  draft: 'Bản nháp',
};

const ALL_SPECIALIZATIONS = [
  'IT',
  'Finance',
  'Marketing',
  'HR',
  'Legal',
  'Healthcare',
  'Education',
  'Other',
];

/**
 * Tính toán các chỉ số Dashboard động từ dữ liệu chuyên gia trong bộ nhớ.
 * Bao gồm: KPIs, tăng trưởng theo tháng, phân bổ trạng thái, phân bổ chuyên môn.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  await delay();
  assertPermission('dashboard:view');

  if (getSimulateError()) {
    throw new Error('Lỗi giả lập từ hệ thống: Không thể tải thống kê Dashboard vào lúc này.');
  }

  const experts = getExpertsSnapshot();
  const totalExperts = experts.length;

  // 1. Phân bổ theo trạng thái (statusDistribution)
  const statusCounts: Record<ExpertStatus, number> = {
    active: 0,
    pending: 0,
    suspended: 0,
    rejected: 0,
    draft: 0,
  };

  experts.forEach((exp) => {
    if (statusCounts[exp.status] !== undefined) {
      statusCounts[exp.status]++;
    } else {
      statusCounts.active++;
    }
  });

  const statusesToReport: ExpertStatus[] = ['active', 'pending', 'suspended', 'rejected'];
  const statusDistribution: StatusDistributionItem[] = statusesToReport.map((status) => {
    const count = statusCounts[status] || 0;
    const percentage = totalExperts > 0 ? Math.round((count / totalExperts) * 1000) / 10 : 0;
    return {
      status,
      label: STATUS_LABELS[status] || status,
      count,
      percentage,
    };
  });

  // 2. Phân bổ chuyên môn (specializationDistribution)
  const specializationDistribution: SpecializationDistributionItem[] = ALL_SPECIALIZATIONS.map(
    (spec) => {
      const count = experts.filter((e) =>
        e.specialization.some((s) => s.toLowerCase() === spec.toLowerCase()),
      ).length;
      const percentage = totalExperts > 0 ? Math.round((count / totalExperts) * 1000) / 10 : 0;
      return {
        specialization: spec,
        count,
        percentage,
      };
    },
  );

  // 3. Tăng trưởng lũy kế và theo tháng (growthByMonth / monthlyGrowth)
  const monthSet = new Set<string>();
  experts.forEach((exp) => {
    if (exp.createdAt) {
      monthSet.add(exp.createdAt.slice(0, 7)); // YYYY-MM
    }
  });

  const sortedMonths = Array.from(monthSet).sort();

  let cumulativeTotal = 0;
  let cumulativeActive = 0;
  let cumulativePending = 0;

  const monthlyGrowth: MonthlyGrowthPoint[] = sortedMonths.map((month) => {
    const inMonth = experts.filter((e) => e.createdAt && e.createdAt.startsWith(month));
    const activeInMonth = inMonth.filter((e) => e.status === 'active').length;
    const pendingInMonth = inMonth.filter((e) => e.status === 'pending').length;

    cumulativeTotal += inMonth.length;
    cumulativeActive += activeInMonth;
    cumulativePending += pendingInMonth;

    const parts = month.split('-');
    const label = parts.length === 2 ? `${parts[1]}/${parts[0]}` : month;

    return {
      month,
      label,
      total: cumulativeTotal,
      newExperts: inMonth.length,
      active: cumulativeActive,
      pending: cumulativePending,
    };
  });

  // 4. Tổng hợp KPIs
  const activeExperts = statusCounts.active;
  const pendingExperts = statusCounts.pending;
  const suspendedExperts = statusCounts.suspended;
  const rejectedExperts = statusCounts.rejected;

  const totalMandays = experts.reduce((sum, item) => sum + (item.manday || 0), 0);
  const averageMandays = totalExperts > 0 ? Math.round(totalMandays / totalExperts) : 0;

  // Tính số lượng mới và tốc độ tăng trưởng tháng gần nhất so với tháng trước
  const latestMonthData = monthlyGrowth[monthlyGrowth.length - 1];
  const previousMonthData =
    monthlyGrowth.length > 1 ? monthlyGrowth[monthlyGrowth.length - 2] : null;

  const newExpertsThisMonth = latestMonthData ? latestMonthData.newExperts : 0;
  const prevNewExperts = previousMonthData ? previousMonthData.newExperts : 0;

  let monthlyGrowthRate = 0;
  if (prevNewExperts > 0) {
    monthlyGrowthRate =
      Math.round(((newExpertsThisMonth - prevNewExperts) / prevNewExperts) * 1000) / 10;
  }

  const users = getLocalUsersStore();
  const totalAdmins = users.filter((u) => u.role === 'admin' && u.status === 'active').length;

  const profileRequests = getLocalProfileRequestsStore();
  const pendingReviewRequests = profileRequests.filter((r) => r.status === 'pending').length;

  const teachingApplications = getLocalApplicationsStore();
  const pendingApplications = teachingApplications.filter((a) => a.status === 'pending').length;

  const schedules = getLocalSchedulesStore();
  const upcomingSchedulesCount = schedules.filter(
    (s) => new Date(s.endDate).getTime() >= Date.now(),
  ).length;

  const kpis: DashboardKPIs = {
    totalExperts,
    totalAdmins,
    pendingReviewRequests,
    pendingApplications,
    upcomingSchedulesCount,
    activeExperts,
    pendingExperts,
    suspendedExperts,
    rejectedExperts,
    totalMandays,
    averageMandays,
    newExpertsThisMonth,
    monthlyGrowthRate,
  };

  return {
    kpis,
    monthlyGrowth,
    statusDistribution,
    specializationDistribution,
  };
}
