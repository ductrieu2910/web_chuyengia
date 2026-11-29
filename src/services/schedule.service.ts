import dayjs from 'dayjs';
import { initialMockSchedules } from '../mock/schedules';
import {
  calculateScheduleProgress,
  type AssignedExpert,
  type CreateScheduleDTO,
  type ScheduleItem,
  type UpdateScheduleDTO,
} from '../types/schedule';
import { delay } from '../utils/delay';
import { assertPermission, ForbiddenError, getStoredCurrentUser } from '../utils/rbac';
import { getExpertDirectly } from './expert.service';
import { addNotificationDirectly } from './notification.service';

export const SCHEDULES_STORAGE_KEY = '__mock_schedules_store__';

export function getLocalSchedulesStore(): ScheduleItem[] {
  try {
    const raw = localStorage.getItem(SCHEDULES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(SCHEDULES_STORAGE_KEY, JSON.stringify(initialMockSchedules));
      return initialMockSchedules;
    }
    const parsed = JSON.parse(raw) as ScheduleItem[];
    // Chuẩn hóa dữ liệu cũ nếu chưa có trường status trong assignedExperts
    return parsed.map((s) => {
      s.assignedExperts = (s.assignedExperts || []).map((e) => {
        if (!e.status) {
          e.status = 'accepted';
        }
        return e;
      });
      return s;
    });
  } catch {
    return initialMockSchedules;
  }
}

export function setLocalSchedulesStore(items: ScheduleItem[]): void {
  try {
    localStorage.setItem(SCHEDULES_STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Không thể lưu lịch làm việc:', error);
  }
}

export async function getSchedules(params: {
  status?: string;
  keyword?: string;
  expertId?: string;
  isOpenOnly?: boolean;
  invitationsOnly?: boolean;
} = {}): Promise<ScheduleItem[]> {
  await delay(150);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để xem lịch làm việc.');
  }

  const all = getLocalSchedulesStore();
  let list = [...all];

  if (params.status && params.status !== 'all') {
    list = list.filter((s) => s.status === params.status);
  }

  if (params.isOpenOnly) {
    // Chỉ lấy chương trình còn slot và chưa kết thúc
    list = list.filter((s) => {
      const progress = calculateScheduleProgress(s.startDate, s.endDate);
      const acceptedExperts = s.assignedExperts.filter((e) => e.status === 'accepted');
      return (
        s.isOpenForApplication &&
        acceptedExperts.length < s.requiredExperts &&
        progress.autoStatus !== 'completed'
      );
    });
  }

  if (params.invitationsOnly && params.expertId) {
    // Chỉ lấy các lịch mà chuyên gia này đang có lời mời chờ phản hồi
    list = list.filter((s) =>
      s.assignedExperts.some((e) => e.expertId === params.expertId && e.status === 'pending'),
    );
  } else if (params.expertId) {
    // Lịch đã tham gia chính thức
    list = list.filter((s) =>
      s.assignedExperts.some((e) => e.expertId === params.expertId && e.status === 'accepted'),
    );
  }

  if (params.keyword?.trim()) {
    const q = params.keyword.trim().toLowerCase();
    list = list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.subject && s.subject.toLowerCase().includes(q)) ||
        (s.location && s.location.toLowerCase().includes(q)) ||
        (s.city && s.city.toLowerCase().includes(q)) ||
        (s.requiredRoleOrCode && s.requiredRoleOrCode.toLowerCase().includes(q)),
    );
  }

  return list.sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
  );
}

export async function getSchedule(id: string): Promise<ScheduleItem> {
  await delay(100);
  const all = getLocalSchedulesStore();
  const found = all.find((s) => s.id === id);
  if (!found) {
    throw new Error(`404: Không tìm thấy lịch làm việc với ID "${id}".`);
  }
  return JSON.parse(JSON.stringify(found));
}

export async function createSchedule(payload: CreateScheduleDTO): Promise<ScheduleItem> {
  await delay(200);
  const user = assertPermission('schedule:manage');

  // Validate ngày kết thúc >= ngày bắt đầu
  if (dayjs(payload.endDate).isBefore(dayjs(payload.startDate), 'day')) {
    throw new Error('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
  }

  const all = getLocalSchedulesStore();
  const nextNum = all.length + 1;
  const newId = `SCH-${String(nextNum).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const assignedExperts: AssignedExpert[] = [];
  if (payload.initialExperts && payload.initialExperts.length > 0) {
    for (const item of payload.initialExperts) {
      const exp = getExpertDirectly(item.expertId);
      if (exp) {
        const assignedRole = item.role || exp.role || payload.requiredRoleOrCode;
        assignedExperts.push({
          expertId: exp.id,
          expertName: exp.expertName,
          expertEmail: exp.email,
          expertPhone: exp.phone,
          assignedAt: now,
          method: 'direct',
          role: assignedRole,
          roleOrCode: assignedRole,
          status: 'pending', // Chờ phản hồi
          invitedBy: user.fullName || user.username || 'Quản trị viên',
          invitedAt: now,
        });

        // Gửi thông báo đến chuyên gia kèm vai trò
        addNotificationDirectly({
          userId: exp.id,
          title: 'Lời mời tham gia chương trình',
          message: `${user.fullName || 'Quản trị viên'} đã gửi lời mời bạn tham gia chương trình "${payload.title}" với vai trò ${assignedRole || 'chuyên gia'}. Vui lòng phản hồi.`,
          type: 'schedule_assignment',
          link: '/schedule',
        });
      }
    }
  } else {
    const expertIdsToInvite = payload.initialExpertIds || payload.assignedExpertIds || [];
    if (expertIdsToInvite.length > 0) {
      for (const expId of expertIdsToInvite) {
        const exp = getExpertDirectly(expId);
        if (exp) {
          assignedExperts.push({
            expertId: exp.id,
            expertName: exp.expertName,
            expertEmail: exp.email,
            expertPhone: exp.phone,
            assignedAt: now,
            method: 'direct',
            role: exp.role || payload.requiredRoleOrCode,
            roleOrCode: exp.role || payload.requiredRoleOrCode,
            status: 'pending', // Chờ phản hồi
            invitedBy: user.fullName || user.username || 'Quản trị viên',
            invitedAt: now,
          });

          // Gửi thông báo đến chuyên gia
          addNotificationDirectly({
            userId: exp.id,
            title: 'Lời mời tham gia chương trình',
            message: `${user.fullName || 'Quản trị viên'} đã gửi lời mời bạn tham gia chương trình "${payload.title}". Vui lòng phản hồi.`,
            type: 'schedule_assignment',
            link: '/schedule',
          });
        }
      }
    }
  }

  const slots = payload.slotsNeeded || payload.requiredExperts || 1;
  const assignmentType = payload.assignmentType || payload.assignmentMethod || 'open_application';
  const acceptedCount = assignedExperts.filter((e) => e.status === 'accepted').length;
  const isOpen = assignmentType === 'open_application' && acceptedCount < slots;

  const newSchedule: ScheduleItem = {
    id: newId,
    title: payload.title.trim(),
    subject: payload.subject?.trim() || '',
    startDate: payload.startDate,
    endDate: payload.endDate,
    location: payload.location?.trim() || (payload.format === 'online' ? 'Online' : 'Văn phòng'),
    city: payload.city?.trim() || undefined,
    onlineLink: payload.onlineLink?.trim() || undefined,
    format: payload.format,
    slotsNeeded: slots,
    requiredExperts: slots,
    assignedExperts,
    requiredCodes: payload.requiredCodes || [],
    requiredSpecializations: payload.requiredSpecializations || [],
    requiredRoleOrCode: payload.requiredRoleOrCode?.trim() || undefined,
    assignmentType,
    assignmentMethod: assignmentType,
    isOpenForApplication: isOpen,
    status: payload.status ?? (acceptedCount >= slots ? 'full' : 'open'),
    description: payload.description?.trim() || undefined,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };

  all.unshift(newSchedule);
  setLocalSchedulesStore(all);
  return newSchedule;
}

export async function updateSchedule(id: string, payload: UpdateScheduleDTO): Promise<ScheduleItem> {
  await delay(150);
  assertPermission('schedule:manage');

  const all = getLocalSchedulesStore();
  const index = all.findIndex((s) => s.id === id);
  if (index === -1) {
    throw new Error(`404: Không tìm thấy chương trình với ID "${id}".`);
  }

  const current = all[index]!;

  const targetStartDate = payload.startDate || current.startDate;
  const targetEndDate = payload.endDate || current.endDate;
  if (dayjs(targetEndDate).isBefore(dayjs(targetStartDate), 'day')) {
    throw new Error('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
  }

  const now = new Date().toISOString();

  const updated: ScheduleItem = {
    ...current,
    ...payload,
    startDate: targetStartDate,
    endDate: targetEndDate,
    updatedAt: now,
  };

  // Tự động kiểm tra số lượng vị trí chính thức
  const acceptedCount = updated.assignedExperts.filter((e) => e.status === 'accepted').length;
  if (acceptedCount >= updated.requiredExperts) {
    updated.isOpenForApplication = false;
    if (updated.status === 'published' || updated.status === 'open') {
      updated.status = 'assigned';
    }
  }

  all[index] = updated;
  setLocalSchedulesStore(all);
  return updated;
}

export async function deleteSchedule(id: string): Promise<void> {
  await delay(150);
  assertPermission('schedule:manage');

  const all = getLocalSchedulesStore();
  const filtered = all.filter((s) => s.id !== id);
  setLocalSchedulesStore(filtered);
}

/**
 * Gán chuyên gia vào chương trình
 * - Nếu method là 'application' (đã duyệt qua Đơn ứng tuyển): vào thẳng status 'accepted' (Đã tham gia)
 * - Nếu method là 'direct': vào status 'pending' (Chờ phản hồi)
 */
export function assignExpertDirectly(
  scheduleId: string,
  expertId: string,
  method: 'direct' | 'application' = 'direct',
  roleOrCode?: string,
): ScheduleItem {
  const all = getLocalSchedulesStore();
  const schedule = all.find((s) => s.id === scheduleId);
  if (!schedule) {
    throw new Error(`Không tìm thấy chương trình "${scheduleId}".`);
  }

  const expert = getExpertDirectly(expertId);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia "${expertId}".`);
  }

  // Không cho mời trùng một chuyên gia đang ở trạng thái Chờ phản hồi hoặc Đã tham gia
  const existingIndex = schedule.assignedExperts.findIndex((e) => e.expertId === expertId);
  if (existingIndex !== -1) {
    const existing = schedule.assignedExperts[existingIndex]!;
    if (existing.status === 'pending' || existing.status === 'accepted') {
      return schedule;
    }
  }

  const now = new Date().toISOString();
  const currentUser = getStoredCurrentUser();
  const status: AssignedExpert['status'] = method === 'application' ? 'accepted' : 'pending';

  if (existingIndex !== -1) {
    schedule.assignedExperts[existingIndex] = {
      ...schedule.assignedExperts[existingIndex]!,
      status,
      method,
      assignedAt: now,
      invitedBy: currentUser?.fullName || currentUser?.username || 'Quản trị viên',
      invitedAt: now,
      declineReason: undefined,
    };
  } else {
    schedule.assignedExperts.push({
      expertId: expert.id,
      expertName: expert.expertName,
      expertEmail: expert.email,
      expertPhone: expert.phone,
      assignedAt: now,
      method,
      roleOrCode: roleOrCode || expert.role,
      status,
      invitedBy: currentUser?.fullName || currentUser?.username || 'Quản trị viên',
      invitedAt: now,
    });
  }

  const acceptedCount = schedule.assignedExperts.filter((e) => e.status === 'accepted').length;
  if (acceptedCount >= schedule.requiredExperts) {
    schedule.isOpenForApplication = false;
    if (schedule.status === 'published' || schedule.status === 'open') {
      schedule.status = 'assigned';
    }
  }

  schedule.updatedAt = now;
  setLocalSchedulesStore(all);
  return schedule;
}

/**
 * Admin mời chuyên gia tham gia chương trình
 */
export async function inviteExpertToSchedule(
  scheduleId: string,
  expertId: string,
  roleOrCode?: string,
): Promise<ScheduleItem> {
  await delay(150);
  const caller = assertPermission('schedule:manage');

  const all = getLocalSchedulesStore();
  const schedule = all.find((s) => s.id === scheduleId);
  if (!schedule) {
    throw new Error(`Không tìm thấy chương trình "${scheduleId}".`);
  }

  // Kiểm tra nếu chương trình đã kết thúc
  const progress = calculateScheduleProgress(schedule.startDate, schedule.endDate);
  if (progress.autoStatus === 'completed') {
    throw new Error('Chương trình đã kết thúc, không thể mời thêm chuyên gia.');
  }

  const expert = getExpertDirectly(expertId);
  if (!expert) {
    throw new Error(`Không tìm thấy chuyên gia "${expertId}".`);
  }

  // Kiểm tra trùng
  const existing = schedule.assignedExperts.find((e) => e.expertId === expertId);
  if (existing) {
    if (existing.status === 'pending') {
      throw new Error(`Chuyên gia "${expert.expertName}" đang có lời mời chờ phản hồi.`);
    }
    if (existing.status === 'accepted') {
      throw new Error(`Chuyên gia "${expert.expertName}" đã tham gia chương trình này.`);
    }
    // Nếu là 'declined', mời lại
    existing.status = 'pending';
    existing.declineReason = undefined;
    existing.invitedAt = new Date().toISOString();
    existing.invitedBy = caller.fullName || caller.username || 'Quản trị viên';
  } else {
    schedule.assignedExperts.push({
      expertId: expert.id,
      expertName: expert.expertName,
      expertEmail: expert.email,
      expertPhone: expert.phone,
      assignedAt: new Date().toISOString(),
      method: 'direct',
      roleOrCode: roleOrCode || expert.role,
      status: 'pending',
      invitedBy: caller.fullName || caller.username || 'Quản trị viên',
      invitedAt: new Date().toISOString(),
    });
  }

  // Gửi thông báo đến chuyên gia
  addNotificationDirectly({
    userId: expert.id,
    title: 'Lời mời tham gia chương trình',
    message: `${caller.fullName || 'Quản trị viên'} đã gửi lời mời bạn tham gia chương trình "${schedule.title}". Vui lòng phản hồi.`,
    type: 'schedule_assignment',
    link: '/schedule',
  });

  schedule.updatedAt = new Date().toISOString();
  setLocalSchedulesStore(all);
  return schedule;
}

/**
 * Admin hủy lời mời khi đang ở trạng thái 'pending'
 */
export async function cancelExpertInvitation(
  scheduleId: string,
  expertId: string,
): Promise<ScheduleItem> {
  await delay(150);
  assertPermission('schedule:manage');

  const all = getLocalSchedulesStore();
  const schedule = all.find((s) => s.id === scheduleId);
  if (!schedule) {
    throw new Error(`Không tìm thấy chương trình "${scheduleId}".`);
  }

  schedule.assignedExperts = schedule.assignedExperts.filter(
    (e) => !(e.expertId === expertId && e.status === 'pending'),
  );

  schedule.updatedAt = new Date().toISOString();
  setLocalSchedulesStore(all);
  return schedule;
}

/**
 * Admin mời lại chuyên gia đã từ chối ('declined')
 */
export async function reinviteExpert(
  scheduleId: string,
  expertId: string,
): Promise<ScheduleItem> {
  return inviteExpertToSchedule(scheduleId, expertId);
}

/**
 * Chuyên gia phản hồi lời mời: Đồng ý (accept=true) hoặc Từ chối (accept=false kèm lý do)
 */
export async function respondToScheduleInvitation(
  scheduleId: string,
  expertId: string,
  accept: boolean,
  declineReason?: string,
): Promise<ScheduleItem> {
  await delay(150);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) {
    throw new ForbiddenError('Yêu cầu đăng nhập để phản hồi lời mời.');
  }

  const all = getLocalSchedulesStore();
  const schedule = all.find((s) => s.id === scheduleId);
  if (!schedule) {
    throw new Error(`Không tìm thấy chương trình "${scheduleId}".`);
  }

  const invite = schedule.assignedExperts.find(
    (e) => e.expertId === expertId && e.status === 'pending',
  );
  if (!invite) {
    throw new Error('Không tìm thấy lời mời đang chờ phản hồi.');
  }

  const now = new Date().toISOString();
  if (accept) {
    invite.status = 'accepted';
    invite.respondedAt = now;

    // Kiểm tra đủ số lượng chuyên gia
    const acceptedCount = schedule.assignedExperts.filter((e) => e.status === 'accepted').length;
    if (acceptedCount >= schedule.requiredExperts) {
      schedule.isOpenForApplication = false;
      if (schedule.status === 'published' || schedule.status === 'open') {
        schedule.status = 'assigned';
      }
    }

    addNotificationDirectly({
      userId: 'admin',
      title: 'Chuyên gia đồng ý tham gia chương trình',
      message: `Chuyên gia ${invite.expertName} đã ĐỒNG Ý tham gia chương trình "${schedule.title}".`,
      type: 'system',
      link: '/schedule',
    });
  } else {
    invite.status = 'declined';
    invite.declineReason = declineReason?.trim() || undefined;
    invite.respondedAt = now;

    addNotificationDirectly({
      userId: 'admin',
      title: 'Chuyên gia từ chối lời mời',
      message: `Chuyên gia ${invite.expertName} đã TỪ CHỐI tham gia chương trình "${schedule.title}"${declineReason ? ` (Lý do: ${declineReason.trim()})` : ''}.`,
      type: 'system',
      link: '/schedule',
    });
  }

  schedule.updatedAt = now;
  setLocalSchedulesStore(all);
  return schedule;
}

export async function removeExpertFromSchedule(
  scheduleId: string,
  expertId: string,
): Promise<ScheduleItem> {
  await delay(150);
  assertPermission('schedule:manage');

  const all = getLocalSchedulesStore();
  const schedule = all.find((s) => s.id === scheduleId);
  if (!schedule) {
    throw new Error(`Không tìm thấy chương trình "${scheduleId}".`);
  }

  schedule.assignedExperts = schedule.assignedExperts.filter((e) => e.expertId !== expertId);
  const acceptedCount = schedule.assignedExperts.filter((e) => e.status === 'accepted').length;
  if (schedule.assignmentMethod === 'open_application' && acceptedCount < schedule.requiredExperts) {
    schedule.isOpenForApplication = true;
    if (schedule.status === 'assigned') {
      schedule.status = 'open';
    }
  }

  schedule.updatedAt = new Date().toISOString();
  setLocalSchedulesStore(all);
  return schedule;
}
