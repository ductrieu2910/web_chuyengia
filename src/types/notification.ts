export type NotificationType =
  | 'schedule_assignment'
  | 'application_approved'
  | 'application_rejected'
  | 'profile_approved'
  | 'profile_rejected'
  | 'code_approved'
  | 'code_rejected'
  | 'system';

export interface AppNotification {
  id: string;
  userId: string; // ID người nhận (hoặc 'admin', 'user1', v.v.)
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  link?: string;
  createdAt: string;
}
