import { CreateNotificationInput, Notification } from '../types/models';

export function getAllNotifications(): Notification[] {
  throw new Error('Chưa cài đặt chức năng');
}

export function createNotification(_input: CreateNotificationInput): Notification {
  throw new Error('Chưa cài đặt chức năng');
}

export function markNotificationRead(_id: string, _isRead = true): Notification | null {
  throw new Error('Chưa cài đặt chức năng');
}

export function markAllNotificationsRead(): Notification[] {
  throw new Error('Chưa cài đặt chức năng');
}

export function deleteNotification(_id: string): boolean {
  throw new Error('Chưa cài đặt chức năng');
}
