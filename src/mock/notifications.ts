import type { AppNotification } from '../types/notification';

export const initialMockNotifications: AppNotification[] = [
  {
    id: 'NOTIF-001',
    userId: 'USR-005', // user1 (Nguyễn Văn An)
    title: 'Phân công lịch làm việc mới',
    message: 'Bạn đã được phân công tham gia lịch "Đánh giá chứng nhận ISO 27001 tại Tập đoàn VNPT" từ 15/10/2026.',
    type: 'schedule_assignment',
    read: false,
    link: '/schedule',
    createdAt: '2026-10-01T09:05:00.000Z',
  },
  {
    id: 'NOTIF-002',
    userId: 'USR-005', // user1
    title: 'Đơn ứng tuyển được phê duyệt',
    message: 'Đơn ứng tuyển tham gia "Khóa đào tạo Chuyên gia đánh giá nội bộ ISO 9001:2015" đã được phê duyệt.',
    type: 'application_approved',
    read: false,
    link: '/schedule',
    createdAt: '2026-10-03T09:05:00.000Z',
  },
  {
    id: 'NOTIF-003',
    userId: 'USR-002', // Admin 1
    title: 'Yêu cầu phê duyệt mới',
    message: 'Chuyên gia Nguyễn Văn An đã gửi yêu cầu cập nhật hồ sơ cá nhân.',
    type: 'system',
    read: false,
    link: '/profile-requests',
    createdAt: '2026-10-03T09:02:00.000Z',
  },
  {
    id: 'NOTIF-004',
    userId: 'USR-004', // Admin 3 (Teaching applications)
    title: 'Đơn ứng tuyển giảng dạy mới',
    message: 'Chuyên gia Phạm Minh Đức vừa nộp đơn ứng tuyển cho lịch "Đánh giá chứng nhận ISO 27001 tại Tập đoàn VNPT".',
    type: 'system',
    read: false,
    link: '/teaching-applications',
    createdAt: '2026-10-03T10:16:00.000Z',
  },
  {
    id: 'NOTIF-005',
    userId: 'USR-006', // user_ngoc (Trần Thị Bích Ngọc)
    title: 'Kết quả xét duyệt đơn ứng tuyển',
    message: 'Đơn ứng tuyển của bạn cho lịch "Đánh giá chứng nhận ISO 27001 tại Tập đoàn VNPT" chưa được chấp thuận do chuyên môn chưa phù hợp.',
    type: 'application_rejected',
    read: true,
    link: '/schedule',
    createdAt: '2026-10-03T08:35:00.000Z',
  },
];
