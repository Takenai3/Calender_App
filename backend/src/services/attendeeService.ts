import crypto from 'crypto';
import { EventAttendee as PrismaEventAttendee } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../middlewares/errorHandler';
import { AttendeeStatus, CreateAttendeeInput, EventAttendee } from '../types/models';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_STATUSES: ReadonlySet<AttendeeStatus> = new Set([
  'PENDING',
  'ACCEPTED',
  'DECLINED'
]);

function createPrefixedId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function mapAttendee(row: PrismaEventAttendee): EventAttendee {
  return {
    id: row.id,
    eventId: row.eventId,
    email: row.email,
    status: row.status
  };
}

export async function getAttendees(
  userId: string,
  eventId?: string
): Promise<EventAttendee[]> {
  const trimmedEventId = eventId?.trim();
  const rows = await prisma.eventAttendee.findMany({
    where: {
      event: { userId },
      ...(trimmedEventId ? { eventId: trimmedEventId } : {})
    }
  });
  return rows.map(mapAttendee);
}

export async function createAttendee(
  input: CreateAttendeeInput,
  userId: string
): Promise<EventAttendee> {
  if (typeof input.eventId !== 'string' || input.eventId.trim() === '') {
    throw new AppError(400, 'eventId không được để trống');
  }

  if (typeof input.email !== 'string' || input.email.trim() === '') {
    throw new AppError(400, 'Email người tham dự không được để trống');
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Định dạng email không hợp lệ');
  }

  const status: AttendeeStatus = input.status ?? 'PENDING';
  if (!VALID_STATUSES.has(status)) {
    throw new AppError(400, 'Trạng thái người tham dự không hợp lệ');
  }

  const eventId = input.eventId.trim();
  const event = await prisma.event.findFirst({
    where: { id: eventId, userId }
  });

  if (!event) {
    throw new AppError(400, `Sự kiện với id "${eventId}" không tồn tại`);
  }

  const created = await prisma.eventAttendee.create({
    data: {
      id: createPrefixedId('att'),
      eventId,
      email,
      status
    }
  });

  return mapAttendee(created);
}

export async function updateAttendeeStatus(
  id: string,
  status: AttendeeStatus,
  userId: string
): Promise<EventAttendee | null> {
  if (!VALID_STATUSES.has(status)) {
    throw new AppError(400, 'Trạng thái phản hồi phải là PENDING, ACCEPTED hoặc DECLINED');
  }

  const existing = await prisma.eventAttendee.findFirst({
    where: {
      id,
      event: { userId }
    }
  });

  if (!existing) {
    return null;
  }

  const updated = await prisma.eventAttendee.update({
    where: { id },
    data: { status }
  });

  return mapAttendee(updated);
}

export async function deleteAttendee(id: string, userId: string): Promise<boolean> {
  const existing = await prisma.eventAttendee.findFirst({
    where: {
      id,
      event: { userId }
    }
  });

  if (!existing) {
    return false;
  }

  await prisma.eventAttendee.delete({
    where: { id }
  });
  return true;
}
