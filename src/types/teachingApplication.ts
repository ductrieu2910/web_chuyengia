export type TeachingApplicationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface TeachingApplication {
  id: string;
  scheduleId: string;
  scheduleTitle: string;
  scheduleSubject: string;
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  scheduleTime: string; // e.g. "15/10/2026 (08:00 - 17:00)"
  scheduleLocation: string;
  scheduleFormat: 'offline' | 'online' | 'hybrid';
  expertId: string;
  expertName: string;
  expertEmail?: string;
  expertPhone?: string;
  expertCodeOrRole: string; // Lấy từ các dòng code đã duyệt của chuyên gia
  appliedAt: string;
  status: TeachingApplicationStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  note?: string;
}

export interface CreateTeachingApplicationDTO {
  scheduleId: string;
  expertId?: string;
  expertCodeOrRole?: string;
  appliedRole?: string;
  note?: string;
  notes?: string;
}
