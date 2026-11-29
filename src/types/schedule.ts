import dayjs from 'dayjs';

export type ScheduleStatus =
  | 'draft'
  | 'published'
  | 'assigned'
  | 'completed'
  | 'cancelled'
  | 'open'
  | 'full';

export type ScheduleFormat = 'offline' | 'online' | 'hybrid';

export type AssignmentMethod = 'direct' | 'open_application';

export type ExpertInvitationStatus = 'pending' | 'accepted' | 'declined';

export interface AssignedExpert {
  expertId: string;
  expertName: string;
  expertEmail?: string;
  expertPhone?: string;
  assignedAt: string;
  method: 'direct' | 'application';
  roleOrCode?: string;
  role?: string;
  status: ExpertInvitationStatus; // pending: Chờ phản hồi, accepted: Đã tham gia, declined: Đã từ chối
  invitedBy?: string; // Người mời
  invitedAt?: string;
  respondedAt?: string;
  declineReason?: string; // Lý do từ chối
}

export interface ScheduleProgressInfo {
  totalDays: number;
  elapsedDays: number;
  percent: number;
  autoStatus: 'upcoming' | 'ongoing' | 'completed';
  statusKey: 'upcoming' | 'ongoing' | 'completed';
  statusText: 'Sắp diễn ra' | 'Đang diễn ra' | 'Đã kết thúc';
  statusColor: string;
}

/**
 * Tính tiến trình (%) và trạng thái tự động theo ngày:
 * - % = (số ngày đã trôi qua tính từ ngày bắt đầu, tính cả hôm nay) / (tổng số ngày của chương trình) * 100
 * - Làm tròn số nguyên, giới hạn trong khoảng 0-100%
 * - Trạng thái tự động theo ngày:
 *   + Trước ngày bắt đầu: "Sắp diễn ra" (0%)
 *   + Trong khoảng: "Đang diễn ra"
 *   + Đạt 100% / qua ngày kết thúc: "Đã kết thúc"
 */
export function calculateScheduleProgress(startDate: string, endDate: string): ScheduleProgressInfo {
  const start = dayjs(startDate).startOf('day');
  const end = dayjs(endDate).startOf('day');
  const today = dayjs().startOf('day');

  const totalDays = Math.max(1, end.diff(start, 'day') + 1);

  if (today.isBefore(start)) {
    return {
      totalDays,
      elapsedDays: 0,
      percent: 0,
      autoStatus: 'upcoming',
      statusKey: 'upcoming',
      statusText: 'Sắp diễn ra',
      statusColor: 'blue',
    };
  }

  if (today.isAfter(end)) {
    return {
      totalDays,
      elapsedDays: totalDays,
      percent: 100,
      autoStatus: 'completed',
      statusKey: 'completed',
      statusText: 'Đã kết thúc',
      statusColor: 'default',
    };
  }

  const elapsedDays = Math.min(totalDays, Math.max(1, today.diff(start, 'day') + 1));
  const percent = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

  if (percent >= 100) {
    return {
      totalDays,
      elapsedDays,
      percent: 100,
      autoStatus: 'completed',
      statusKey: 'completed',
      statusText: 'Đã kết thúc',
      statusColor: 'default',
    };
  }

  return {
    totalDays,
    elapsedDays,
    percent,
    autoStatus: 'ongoing',
    statusKey: 'ongoing',
    statusText: 'Đang diễn ra',
    statusColor: 'green',
  };
}

export interface ScheduleItem {
  id: string;
  title: string; // Tên lịch làm việc / khóa giảng dạy
  subject?: string; // Nội dung / Môn giảng dạy
  startDate: string; // ISO string
  endDate: string; // ISO string
  location?: string; // Địa điểm
  city?: string; // Tỉnh / Thành phố
  onlineLink?: string; // URL phòng học trực tuyến (nếu online/hybrid)
  format: ScheduleFormat; // offline | online | hybrid
  slotsNeeded: number; // Số lượng chuyên gia cần
  requiredExperts: number; // Tương thích ngược với requiredExperts
  assignedExperts: AssignedExpert[]; // Danh sách chuyên gia đã phân công/duyệt
  requiredCodes?: string[]; // Danh sách mã code yêu cầu
  requiredSpecializations?: string[]; // Chuyên môn yêu cầu
  requiredRoleOrCode?: string; // Yêu cầu về mã code hoặc vai trò
  assignmentType: 'direct' | 'open_application'; // Phân công trực tiếp hoặc Mở ứng tuyển
  assignmentMethod?: AssignmentMethod; // Tương thích ngược
  isOpenForApplication: boolean; // Đang mở ứng tuyển hay đã đóng
  status: ScheduleStatus;
  description?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScheduleDTO {
  title: string;
  subject?: string;
  startDate: string;
  endDate: string;
  location?: string;
  city?: string;
  onlineLink?: string;
  format: ScheduleFormat;
  slotsNeeded?: number;
  requiredExperts?: number;
  requiredCodes?: string[];
  requiredSpecializations?: string[];
  requiredRoleOrCode?: string;
  assignmentType?: 'direct' | 'open_application';
  assignmentMethod?: AssignmentMethod;
  isOpenForApplication?: boolean;
  status?: ScheduleStatus;
  description?: string;
  initialExpertIds?: string[];
  assignedExpertIds?: string[];
  initialExperts?: Array<{ expertId: string; role?: string }>;
}

export interface UpdateScheduleDTO {
  title?: string;
  subject?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  city?: string;
  onlineLink?: string;
  format?: ScheduleFormat;
  slotsNeeded?: number;
  requiredExperts?: number;
  requiredCodes?: string[];
  requiredSpecializations?: string[];
  requiredRoleOrCode?: string;
  assignmentType?: 'direct' | 'open_application';
  assignmentMethod?: AssignmentMethod;
  isOpenForApplication?: boolean;
  status?: ScheduleStatus;
  description?: string;
}
