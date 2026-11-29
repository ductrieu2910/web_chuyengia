import { initialMockNotifications } from '../mock/notifications';
import type { AppNotification } from '../types/notification';
import { delay } from '../utils/delay';
import { getStoredCurrentUser } from '../utils/rbac';

export const NOTIFICATIONS_STORAGE_KEY = '__mock_notifications_store__';

export function getLocalNotificationsStore(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(initialMockNotifications));
      return initialMockNotifications;
    }
    return JSON.parse(raw) as AppNotification[];
  } catch {
    return initialMockNotifications;
  }
}

export function setLocalNotificationsStore(items: AppNotification[]): void {
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Không thể lưu thông báo:', error);
  }
}

export async function getNotifications(): Promise<AppNotification[]> {
  await delay(100);
  const currentUser = getStoredCurrentUser();
  const all = getLocalNotificationsStore();
  if (!currentUser) return [];

  // Superadmin / Admin xem thông báo của mình hoặc thông báo gửi cho admin
  if (currentUser.role === 'superadmin' || currentUser.role === 'admin') {
    return all
      .filter((n) => n.userId === currentUser.id || n.userId === 'admin')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // User xem thông báo của mình
  return all
    .filter((n) => n.userId === currentUser.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getUnreadNotificationCount(): Promise<number> {
  const notifs = await getNotifications();
  return notifs.filter((n) => !n.read).length;
}

export async function markNotificationAsRead(id: string): Promise<void> {
  await delay(50);
  const all = getLocalNotificationsStore();
  const index = all.findIndex((n) => n.id === id);
  if (index !== -1) {
    all[index]!.read = true;
    setLocalNotificationsStore(all);
  }
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await delay(100);
  const currentUser = getStoredCurrentUser();
  if (!currentUser) return;
  const all = getLocalNotificationsStore();

  for (const n of all) {
    if (
      n.userId === currentUser.id ||
      ((currentUser.role === 'superadmin' || currentUser.role === 'admin') && n.userId === 'admin')
    ) {
      n.read = true;
    }
  }
  setLocalNotificationsStore(all);
}

export function addNotificationDirectly(
  payload: Omit<AppNotification, 'id' | 'createdAt' | 'read'>,
): AppNotification {
  const all = getLocalNotificationsStore();
  const nextNum = all.length + 1;
  const newNotif: AppNotification = {
    ...payload,
    id: `NOTIF-${String(nextNum).padStart(3, '0')}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  all.unshift(newNotif);
  setLocalNotificationsStore(all);
  return newNotif;
}
