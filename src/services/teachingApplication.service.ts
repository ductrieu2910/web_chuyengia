import { initialMockTeachingApplications } from '../mock/teachingApplications';
import type {
  CreateTeachingApplicationDTO,
  TeachingApplication,
} from '../types/teachingApplication';
import { delay } from '../utils/delay';
import { assertPermission, ForbiddenError, getStoredCurrentUser } from '../utils/rbac';
import { getExpertDirectly } from './expert.service';
import { addNotificationDirectly } from './notification.service';
import {
  assignExpertDirectly,
  getLocalSchedulesStore,
} from './schedule.service';

export const TEACHING_APPLICATIONS_STORAGE_KEY = '__mock_teaching_applications_store__';

export function getLocalApplicationsStore(): TeachingApplication[] {
  try {
    const raw = localStorage.getItem(TEACHING_APPLICATIONS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(
        TEACHING_APPLICATIONS_STORAGE_KEY,
        JSON.stringify(initialMockTeachingApplications),
      );
      return initialMockTeachingApplications;
    }
    return JSON.parse(raw) as TeachingApplication[];
  } catch {
    return initialMockTeachingApplications;
  }
}

export function setLocalApplicationsStore(items: TeachingApplication[]): void {
  try {
    localStorage.setItem(TEACHING_APPLICATIONS_STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Không thể lưu đơn ứng tuyển:', error);
  }
}

export async function getTeachingApplications(params: {
  scheduleId?: string;
  status?: string;
  expertId?: string;
  keyword?: string;
} = {}): Promise<TeachingApplication[]> {
  await delay(150);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để xem danh sách đơn ứng tuyển.');
  }

  const all = getLocalApplicationsStore();
  let list = [...all];

  if (params.scheduleId && params.scheduleId !== 'all') {
    list = list.filter((a) => a.scheduleId === params.scheduleId);
  }

  if (params.status && params.status !== 'all') {
    list = list.filter((a) => a.status === params.status);
  }

  if (params.expertId) {
    list = list.filter((a) => a.expertId === params.expertId);
  }

  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    list = list.filter(
      (a) =>
        a.expertName.toLowerCase().includes(q) ||
        a.scheduleTitle.toLowerCase().includes(q) ||
        a.scheduleSubject.toLowerCase().includes(q) ||
        a.expertCodeOrRole.toLowerCase().includes(q),
    );
  }

  return list.sort(
    (a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime(),
  );
}

export async function getTeachingApplication(id: string): Promise<TeachingApplication> {
  await delay(100);
  const all = getLocalApplicationsStore();
  const found = all.find((a) => a.id === id);
  if (!found) {
    throw new Error(`404: Không tìm thấy đơn ứng tuyển với ID "${id}".`);
  }
  return JSON.parse(JSON.stringify(found));
}

/**
 * Kiểm tra xem chuyên gia có bị trùng lịch với ca khác hay không
 */
export function checkScheduleConflict(
  expertId: string,
  targetScheduleId: string,
): { hasConflict: boolean; conflictingScheduleTitle?: string } {
  const schedules = getLocalSchedulesStore();
  const target = schedules.find((s) => s.id === targetScheduleId);
  if (!target) return { hasConflict: false };

  const targetStart = new Date(target.startDate).getTime();
  const targetEnd = new Date(target.endDate).getTime();

  for (const s of schedules) {
    if (s.id === targetScheduleId) continue;
    const isAssigned = s.assignedExperts.some((e) => e.expertId === expertId);
    if (!isAssigned) continue;

    const sStart = new Date(s.startDate).getTime();
    const sEnd = new Date(s.endDate).getTime();

    // Check overlap
    if (targetStart < sEnd && targetEnd > sStart) {
      return {
        hasConflict: true,
        conflictingScheduleTitle: s.title,
      };
    }
  }

  return { hasConflict: false };
}

/**
 * Nộp đơn ứng tuyển giảng dạy (Dành cho Chuyên gia)
 */
export async function applyForSchedule(
  payload: CreateTeachingApplicationDTO,
): Promise<TeachingApplication> {
  await delay(200);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để nộp đơn ứng tuyển.');
  }

  const expertId = payload.expertId || currentUser.expertId;
  if (!expertId) {
    throw new Error('Không xác định được ID chuyên gia ứng tuyển.');
  }

  if (currentUser.role === 'user' && currentUser.expertId !== expertId) {
    throw new ForbiddenError('Bạn chỉ có quyền nộp đơn cho chính tài khoản chuyên gia của mình.');
  }

  const schedules = getLocalSchedulesStore();
  const schedule = schedules.find((s) => s.id === payload.scheduleId);
  if (!schedule) {
    throw new Error(`404: Không tìm thấy lịch làm việc "${payload.scheduleId}".`);
  }

  if (!schedule.isOpenForApplication) {
    throw new Error('Chương trình này hiện không mở tiếp nhận ứng tuyển.');
  }

  if (schedule.assignedExperts.length >= schedule.requiredExperts) {
    throw new Error('Chương trình này đã đủ số lượng chuyên gia tham gia.');
  }

  const allApps = getLocalApplicationsStore();
  const alreadyApplied = allApps.some(
    (a) =>
      a.scheduleId === payload.scheduleId &&
      a.expertId === expertId &&
      (a.status === 'pending' || a.status === 'approved'),
  );
  if (alreadyApplied) {
    throw new Error('Bạn đã nộp đơn ứng tuyển cho lịch làm việc này trước đó.');
  }

  const expert = getExpertDirectly(expertId);
  if (!expert) {
    throw new Error(`404: Không tìm thấy thông tin chuyên gia "${expertId}".`);
  }

  const nextNum = allApps.length + 1;
  const newId = `APP-${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  // Định dạng thời gian hiển thị
  const startD = new Date(schedule.startDate);
  const endD = new Date(schedule.endDate);
  const timeFormatted = `${startD.toLocaleDateString('vi-VN')} - ${endD.toLocaleDateString('vi-VN')}`;
  const expertCodeOrRole = payload.expertCodeOrRole || payload.appliedRole || 'Chuyên gia';
  const appNote = payload.note || payload.notes;

  const newApp: TeachingApplication = {
    id: newId,
    scheduleId: schedule.id,
    scheduleTitle: schedule.title,
    scheduleSubject: schedule.subject || '',
    scheduleStartDate: schedule.startDate,
    scheduleEndDate: schedule.endDate,
    scheduleTime: timeFormatted,
    scheduleLocation: schedule.location || (schedule.format === 'online' ? 'Online' : 'Văn phòng'),
    scheduleFormat: schedule.format,
    expertId: expert.id,
    expertName: expert.expertName,
    expertEmail: expert.email,
    expertPhone: expert.phone,
    expertCodeOrRole,
    appliedAt: now,
    status: 'pending',
    note: appNote?.trim() || undefined,
  };

  allApps.unshift(newApp);
  setLocalApplicationsStore(allApps);

  // Gửi thông báo đến Admin quản lý duyệt ứng tuyển
  addNotificationDirectly({
    userId: 'admin',
    title: 'Đơn ứng tuyển giảng dạy mới',
    message: `Chuyên gia ${expert.expertName} vừa nộp đơn ứng tuyển cho lịch "${schedule.title}".`,
    type: 'system',
    link: '/teaching-applications',
  });

  return newApp;
}

/**
 * Phê duyệt đơn ứng tuyển (Dành cho Admin duyệt ứng tuyển)
 */
export async function approveApplication(id: string): Promise<TeachingApplication> {
  await delay(200);
  const reviewer = assertPermission('teaching_application:review');

  const allApps = getLocalApplicationsStore();
  const index = allApps.findIndex((a) => a.id === id);
  if (index === -1) {
    throw new Error(`404: Không tìm thấy đơn ứng tuyển với ID "${id}".`);
  }

  const app = allApps[index]!;
  if (app.status !== 'pending') {
    throw new Error(`Chỉ có thể phê duyệt đơn đang chờ duyệt. Trạng thái hiện tại: "${app.status}".`);
  }

  // Gán chuyên gia vào lịch làm việc
  assignExpertDirectly(app.scheduleId, app.expertId, 'application', app.expertCodeOrRole);

  const now = new Date().toISOString();
  app.status = 'approved';
  app.reviewedBy = reviewer.id;
  app.reviewedAt = now;

  allApps[index] = app;
  setLocalApplicationsStore(allApps);

  // Gửi thông báo đến chuyên gia
  addNotificationDirectly({
    userId: app.expertId,
    title: 'Đơn ứng tuyển được phê duyệt',
    message: `Chúc mừng! Đơn ứng tuyển tham gia lịch "${app.scheduleTitle}" của bạn đã được phê duyệt.`,
    type: 'application_approved',
    link: '/schedule',
  });

  return app;
}

/**
 * Từ chối đơn ứng tuyển (Bắt buộc nhập lý do)
 */
export async function rejectApplication(id: string, reason: string): Promise<TeachingApplication> {
  await delay(200);
  const reviewer = assertPermission('teaching_application:review');

  const trimmedReason = (reason || '').trim();
  if (!trimmedReason) {
    throw new Error('Lý do từ chối đơn ứng tuyển là bắt buộc và không được để trống.');
  }

  const allApps = getLocalApplicationsStore();
  const index = allApps.findIndex((a) => a.id === id);
  if (index === -1) {
    throw new Error(`404: Không tìm thấy đơn ứng tuyển với ID "${id}".`);
  }

  const app = allApps[index]!;
  if (app.status !== 'pending') {
    throw new Error(`Chỉ có thể từ chối đơn đang chờ duyệt. Trạng thái hiện tại: "${app.status}".`);
  }

  const now = new Date().toISOString();
  app.status = 'rejected';
  app.rejectionReason = trimmedReason;
  app.reviewedBy = reviewer.id;
  app.reviewedAt = now;

  allApps[index] = app;
  setLocalApplicationsStore(allApps);

  // Gửi thông báo đến chuyên gia kèm lý do
  addNotificationDirectly({
    userId: app.expertId,
    title: 'Kết quả xét duyệt đơn ứng tuyển',
    message: `Đơn ứng tuyển tham gia lịch "${app.scheduleTitle}" của bạn chưa được duyệt. Lý do: "${trimmedReason}".`,
    type: 'application_rejected',
    link: '/schedule',
  });

  return app;
}

/**
 * Phê duyệt hàng loạt đơn ứng tuyển
 */
export async function batchApproveApplications(ids: string[]): Promise<TeachingApplication[]> {
  await delay(300);
  const results: TeachingApplication[] = [];
  for (const id of ids) {
    try {
      const res = await approveApplication(id);
      results.push(res);
    } catch (err) {
      console.warn(`Lỗi khi duyệt đơn ${id}:`, err);
    }
  }
  return results;
}

/**
 * Chuyên gia tự hủy đơn ứng tuyển khi còn ở trạng thái Chờ duyệt
 */
export async function cancelApplication(id: string): Promise<TeachingApplication> {
  await delay(150);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để rút lại đơn ứng tuyển.');
  }

  const allApps = getLocalApplicationsStore();
  const index = allApps.findIndex((a) => a.id === id);
  if (index === -1) {
    throw new Error(`404: Không tìm thấy đơn ứng tuyển với ID "${id}".`);
  }

  const app = allApps[index]!;
  if (currentUser.role === 'user' && currentUser.expertId !== app.expertId) {
    throw new ForbiddenError('Bạn chỉ có quyền hủy đơn ứng tuyển của chính mình.');
  }

  if (app.status !== 'pending') {
    throw new Error('Chỉ có thể hủy đơn ứng tuyển khi đang ở trạng thái Chờ duyệt.');
  }

  app.status = 'cancelled';
  allApps[index] = app;
  setLocalApplicationsStore(allApps);

  return app;
}
