import crypto from 'crypto';
import { Calendar as PrismaCalendar } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../middlewares/errorHandler';
import { Calendar, CreateCalendarInput, UpdateCalendarInput } from '../types/models';

function createPrefixedId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function mapCalendar(row: PrismaCalendar): Calendar {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    isDefault: row.isDefault,
    isVisible: row.isVisible
  };
}

export async function getAllCalendars(userId: string): Promise<Calendar[]> {
  const rows = await prisma.calendar.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' }
  });
  return rows.map(mapCalendar);
}

export async function getCalendarById(
  id: string,
  userId: string
): Promise<Calendar | undefined> {
  const row = await prisma.calendar.findFirst({
    where: { id, userId }
  });
  return row ? mapCalendar(row) : undefined;
}

export async function createCalendar(
  input: CreateCalendarInput,
  userId: string
): Promise<Calendar> {
  if (typeof input.name !== 'string' || input.name.trim() === '') {
    throw new AppError(400, 'Tên lịch không được để trống');
  }

  const isDefault = Boolean(input.isDefault);
  const data = {
    id: createPrefixedId('cal'),
    userId,
    name: input.name.trim(),
    description: typeof input.description === 'string' ? input.description.trim() : '',
    color:
      typeof input.color === 'string' && input.color.trim() !== ''
        ? input.color.trim()
        : '#3b82f6',
    isDefault,
    isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : true
  };

  if (isDefault) {
    const created = await prisma.$transaction(async (tx) => {
      await tx.calendar.updateMany({
        where: { userId },
        data: { isDefault: false }
      });
      return tx.calendar.create({ data });
    });
    return mapCalendar(created);
  }

  const created = await prisma.calendar.create({ data });
  return mapCalendar(created);
}

export async function updateCalendar(
  id: string,
  input: UpdateCalendarInput,
  userId: string
): Promise<Calendar | null> {
  const existing = await prisma.calendar.findFirst({
    where: { id, userId }
  });

  if (!existing) {
    return null;
  }

  let name = existing.name;
  if (input.name !== undefined) {
    if (typeof input.name !== 'string' || input.name.trim() === '') {
      throw new AppError(400, 'Tên lịch không được để trống');
    }
    name = input.name.trim();
  }

  const nextIsDefault =
    input.isDefault !== undefined ? Boolean(input.isDefault) : existing.isDefault;

  const updateData = {
    name,
    description:
      input.description !== undefined ? input.description.trim() : existing.description,
    color:
      input.color !== undefined && input.color.trim() !== ''
        ? input.color.trim()
        : existing.color,
    isDefault: nextIsDefault,
    isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : existing.isVisible
  };

  if (input.isDefault === true) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.calendar.updateMany({
        where: { userId, NOT: { id } },
        data: { isDefault: false }
      });
      return tx.calendar.update({
        where: { id },
        data: updateData
      });
    });
    return mapCalendar(updated);
  }

  const updated = await prisma.calendar.update({
    where: { id },
    data: updateData
  });
  return mapCalendar(updated);
}

export async function deleteCalendar(id: string, userId: string): Promise<boolean> {
  const target = await prisma.calendar.findFirst({
    where: { id, userId }
  });

  if (!target) {
    return false;
  }

  if (target.isDefault) {
    throw new AppError(400, 'Không thể xóa lịch mặc định');
  }

  await prisma.calendar.delete({
    where: { id }
  });
  return true;
}
