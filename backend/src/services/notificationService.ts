import crypto from 'crypto';
import { Notification as PrismaNotification } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../middlewares/errorHandler';
import { CreateNotificationInput, Notification } from '../types/models';

function createPrefixedId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function mapNotification(row: PrismaNotification): Notification {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    eventId: row.eventId,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString()
  };
}

export async function getAllNotifications(userId: string): Promise<Notification[]> {
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' }
  });
  return rows.map(mapNotification);
}

export async function createNotification(
  input: CreateNotificationInput,
  userId: string
): Promise<Notification> {
  if (typeof input.message !== 'string' || input.message.trim() === '') {
    throw new AppError(400, 'Nội dung thông báo không được để trống');
  }

  if (typeof input.eventId !== 'string' || input.eventId.trim() === '') {
    throw new AppError(400, 'eventId không được để trống');
  }

  const eventId = input.eventId.trim();
  const event = await prisma.event.findFirst({
    where: { id: eventId, userId }
  });

  if (!event) {
    throw new AppError(400, `Sự kiện với id "${eventId}" không tồn tại`);
  }

  const created = await prisma.notification.create({
    data: {
      id: createPrefixedId('notif'),
      userId,
      eventId,
      type: input.type ?? 'REMINDER',
      message: input.message.trim(),
      isRead: input.isRead !== undefined ? Boolean(input.isRead) : false
    }
  });

  return mapNotification(created);
}

export async function markNotificationRead(
  id: string,
  userId: string,
  isRead = true
): Promise<Notification | null> {
  const existing = await prisma.notification.findFirst({
    where: { id, userId }
  });

  if (!existing) {
    return null;
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead }
  });

  return mapNotification(updated);
}

export async function markAllNotificationsRead(userId: string): Promise<Notification[]> {
  await prisma.notification.updateMany({
    where: { userId },
    data: { isRead: true }
  });

  return getAllNotifications(userId);
}

export async function deleteNotification(id: string, userId: string): Promise<boolean> {
  const existing = await prisma.notification.findFirst({
    where: { id, userId }
  });

  if (!existing) {
    return false;
  }

  await prisma.notification.delete({
    where: { id }
  });
  return true;
}
