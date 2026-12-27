import crypto from 'crypto';
import { Event as PrismaEvent, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../middlewares/errorHandler';
import {
  CreateEventInput,
  Event,
  RecurrenceFrequency,
  RecurrenceRule,
  UpdateEventInput
} from '../types/models';

export interface EventFilterParams {
  calendarId?: string;
  category?: string;
  search?: string;
}

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_PREFIX_REGEX = /^(\d{4})-(\d{2})-(\d{2})/;
const MS_PER_DAY = 86_400_000;
export const MAX_MATERIALIZED_OCCURRENCES = 31;
export const MAX_RECURRENCE_SPAN_DAYS = 31;
const DEFAULT_UNBOUNDED_SHORT_COUNT = 31;
const DEFAULT_UNBOUNDED_LONG_COUNT = 1;
export const MAX_BULK_DELETE_IDS = 200;

export interface BulkDeleteEventsResult {
  deletedCount: number;
  requestedCount: number;
}
const VALID_FREQUENCIES: ReadonlySet<RecurrenceFrequency> = new Set([
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'YEARLY'
]);

export interface MaterializedOccurrenceRange {
  startTime: string;
  endTime: string;
}

export type CreateEventResult = Event & {
  createdCount?: number;
};

function parseDateOnlyToUtcMidnight(dateStr: string): Date {
  const match = DATE_ONLY_REGEX.exec(dateStr.trim());
  if (!match) {
    throw new AppError(400, 'Định dạng ngày cho sự kiện cả ngày không hợp lệ (YYYY-MM-DD)');
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatUtcDateOnly(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftUtcDateByFrequency(
  baseDate: Date,
  frequency: RecurrenceFrequency,
  step: number
): Date {
  if (step === 0) {
    return new Date(baseDate.getTime());
  }
  if (frequency === 'DAILY') {
    return new Date(baseDate.getTime() + step * MS_PER_DAY);
  }
  if (frequency === 'WEEKLY') {
    return new Date(baseDate.getTime() + step * 7 * MS_PER_DAY);
  }

  const baseYear = baseDate.getUTCFullYear();
  const baseMonth = baseDate.getUTCMonth();
  const baseDay = baseDate.getUTCDate();
  const hours = baseDate.getUTCHours();
  const minutes = baseDate.getUTCMinutes();
  const seconds = baseDate.getUTCSeconds();
  const ms = baseDate.getUTCMilliseconds();

  let targetYear = baseYear;
  let targetMonth = baseMonth;

  if (frequency === 'MONTHLY') {
    const totalMonths = baseMonth + step;
    targetYear = baseYear + Math.floor(totalMonths / 12);
    targetMonth = ((totalMonths % 12) + 12) % 12;
  } else {
    targetYear = baseYear + step;
  }

  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(baseDay, lastDay);

  return new Date(
    Date.UTC(targetYear, targetMonth, clampedDay, hours, minutes, seconds, ms)
  );
}

export function materializeEventOccurrences(
  startTime: string,
  endTime: string,
  isAllDay: boolean,
  recurrence: RecurrenceRule | null
): MaterializedOccurrenceRange[] {
  if (!recurrence) {
    return [{ startTime, endTime }];
  }

  const { frequency, count, endDate } = recurrence;
  const endDateLimit = endDate && endDate.trim() !== '' ? endDate.trim().slice(0, 10) : undefined;

  let maxCount: number;
  if (count !== undefined) {
    maxCount = Math.max(1, Math.min(count, MAX_MATERIALIZED_OCCURRENCES));
  } else if (endDateLimit) {
    maxCount = MAX_MATERIALIZED_OCCURRENCES;
  } else {
    maxCount =
      frequency === 'MONTHLY' || frequency === 'YEARLY'
        ? DEFAULT_UNBOUNDED_LONG_COUNT
        : DEFAULT_UNBOUNDED_SHORT_COUNT;
  }

  const ranges: MaterializedOccurrenceRange[] = [];

  if (isAllDay) {
    const baseStartUtc = parseDateOnlyToUtcMidnight(startTime);
    const baseEndUtc = parseDateOnlyToUtcMidnight(endTime);
    const daySpan = Math.max(
      0,
      Math.round((baseEndUtc.getTime() - baseStartUtc.getTime()) / MS_PER_DAY)
    );
    const maxSpanEndMs = baseStartUtc.getTime() + (MAX_RECURRENCE_SPAN_DAYS - 1) * MS_PER_DAY;

    for (let step = 0; ranges.length < maxCount; step += 1) {
      const shifted = shiftUtcDateByFrequency(baseStartUtc, frequency, step);
      if (shifted.getTime() > maxSpanEndMs) {
        break;
      }
      const occStart = formatUtcDateOnly(shifted);

      if (endDateLimit && occStart > endDateLimit) {
        break;
      }

      const occEnd = formatUtcDateOnly(new Date(shifted.getTime() + daySpan * MS_PER_DAY));
      ranges.push({ startTime: occStart, endTime: occEnd });
    }

    return ranges.length > 0 ? ranges : [{ startTime, endTime }];
  }

  const baseStart = new Date(startTime);
  const baseEnd = new Date(endTime);
  const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());
  const maxSpanEndMs = baseStart.getTime() + (MAX_RECURRENCE_SPAN_DAYS - 1) * MS_PER_DAY;

  for (let step = 0; ranges.length < maxCount; step += 1) {
    const shifted = shiftUtcDateByFrequency(baseStart, frequency, step);
    if (shifted.getTime() > maxSpanEndMs) {
      break;
    }
    const occStartIso = shifted.toISOString();
    const occStartDate = occStartIso.slice(0, 10);

    if (endDateLimit && occStartDate > endDateLimit) {
      break;
    }

    const occEndIso = new Date(shifted.getTime() + durationMs).toISOString();
    ranges.push({ startTime: occStartIso, endTime: occEndIso });
  }

  return ranges.length > 0 ? ranges : [{ startTime, endTime }];
}

function createPrefixedId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

export function parseRecurrenceJson(value: Prisma.JsonValue | null): RecurrenceRule | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const freq = record.frequency;
  if (typeof freq !== 'string' || !VALID_FREQUENCIES.has(freq as RecurrenceFrequency)) {
    return null;
  }

  const rule: RecurrenceRule = {
    frequency: freq as RecurrenceFrequency
  };

  if (typeof record.count === 'number' && Number.isInteger(record.count)) {
    rule.count = record.count;
  }

  if (typeof record.endDate === 'string' && record.endDate.trim() !== '') {
    rule.endDate = record.endDate;
  }

  return rule;
}

export function mapEvent(row: PrismaEvent): Event {
  return {
    id: row.id,
    calendarId: row.calendarId,
    title: row.title,
    description: row.description,
    startTime: row.startTime,
    endTime: row.endTime,
    isAllDay: row.isAllDay,
    location: row.location,
    color: row.color,
    category: row.category,
    recurrence: parseRecurrenceJson(row.recurrence),
    reminderMinutes: [...row.reminderMinutes],
    updatedAt: row.updatedAt.toISOString()
  };
}

function assertValidCalendarDateParts(year: number, month: number, day: number): void {
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new AppError(400, 'Ngày không tồn tại trong lịch');
  }
}

export function normalizeEventTime(value: string, isAllDay: boolean): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(400, 'Thời gian sự kiện không được để trống');
  }

  const trimmed = value.trim();

  if (isAllDay) {
    const exactMatch = DATE_ONLY_REGEX.exec(trimmed);
    if (exactMatch) {
      assertValidCalendarDateParts(
        Number(exactMatch[1]),
        Number(exactMatch[2]),
        Number(exactMatch[3])
      );
      return trimmed;
    }

    const prefixMatch = DATE_PREFIX_REGEX.exec(trimmed);
    if (prefixMatch) {
      assertValidCalendarDateParts(
        Number(prefixMatch[1]),
        Number(prefixMatch[2]),
        Number(prefixMatch[3])
      );
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError(
        400,
        'Định dạng ngày cho sự kiện cả ngày không hợp lệ (YYYY-MM-DD)'
      );
    }

    return parsed.toISOString().slice(0, 10);
  }

  const prefixMatch = DATE_PREFIX_REGEX.exec(trimmed);
  if (prefixMatch) {
    assertValidCalendarDateParts(
      Number(prefixMatch[1]),
      Number(prefixMatch[2]),
      Number(prefixMatch[3])
    );
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, 'Định dạng thời gian ISO 8601 không hợp lệ');
  }

  return parsed.toISOString();
}

export function validateTimeRange(
  startTime: string,
  endTime: string,
  isAllDay: boolean
): void {
  const normalizedStart = normalizeEventTime(startTime, isAllDay);
  const normalizedEnd = normalizeEventTime(endTime, isAllDay);

  if (isAllDay) {
    if (normalizedEnd < normalizedStart) {
      throw new AppError(400, 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu');
    }
    return;
  }

  if (new Date(normalizedEnd).getTime() < new Date(normalizedStart).getTime()) {
    throw new AppError(400, 'Thời gian kết thúc phải lớn hơn hoặc bằng thời gian bắt đầu');
  }
}

function normalizeRecurrence(
  recurrence: RecurrenceRule | null | undefined
): RecurrenceRule | null {
  if (recurrence === null || recurrence === undefined) {
    return null;
  }

  if (!VALID_FREQUENCIES.has(recurrence.frequency)) {
    throw new AppError(400, 'Tần suất lặp lại không hợp lệ');
  }

  const normalized: RecurrenceRule = {
    frequency: recurrence.frequency
  };

  if (recurrence.count !== undefined) {
    if (!Number.isInteger(recurrence.count) || recurrence.count < 1) {
      throw new AppError(400, 'Số lần lặp lại phải là số nguyên dương');
    }
    normalized.count = recurrence.count;
  }

  if (recurrence.endDate !== undefined && recurrence.endDate.trim() !== '') {
    normalized.endDate = normalizeEventTime(recurrence.endDate, true);
  }

  return normalized;
}

function toPrismaRecurrence(
  recurrence: RecurrenceRule | null
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (!recurrence) {
    return Prisma.JsonNull;
  }
  const jsonObj: Prisma.JsonObject = {
    frequency: recurrence.frequency
  };
  if (recurrence.count !== undefined) {
    jsonObj.count = recurrence.count;
  }
  if (recurrence.endDate !== undefined) {
    jsonObj.endDate = recurrence.endDate;
  }
  return jsonObj;
}

function normalizeReminderMinutes(reminderMinutes: number[] | undefined): number[] {
  if (!Array.isArray(reminderMinutes)) {
    return [];
  }

  const unique = new Set<number>();
  for (const minutes of reminderMinutes) {
    if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
      throw new AppError(400, 'Giá trị thời gian nhắc lịch không hợp lệ');
    }
    unique.add(Math.round(minutes));
  }

  return Array.from(unique).sort((a, b) => a - b);
}

export async function getAllEvents(
  userId: string,
  filters?: EventFilterParams
): Promise<Event[]> {
  const where: Prisma.EventWhereInput = { userId };

  if (filters?.calendarId && filters.calendarId.trim() !== '') {
    where.calendarId = filters.calendarId.trim();
  }

  if (filters?.category && filters.category.trim() !== '') {
    const trimmedCategory = filters.category.trim();
    if (trimmedCategory.toLowerCase() !== 'all') {
      where.category = {
        equals: trimmedCategory,
        mode: 'insensitive'
      };
    }
  }

  if (filters?.search && filters.search.trim() !== '') {
    const keyword = filters.search.trim();
    where.OR = [
      { title: { contains: keyword, mode: 'insensitive' } },
      { description: { contains: keyword, mode: 'insensitive' } },
      { location: { contains: keyword, mode: 'insensitive' } }
    ];
  }

  const rows = await prisma.event.findMany({
    where,
    orderBy: { startTime: 'asc' }
  });
  return rows.map(mapEvent);
}

export async function getEventById(
  id: string,
  userId: string
): Promise<Event | undefined> {
  const row = await prisma.event.findFirst({
    where: { id, userId }
  });
  return row ? mapEvent(row) : undefined;
}

export async function createEvent(
  input: CreateEventInput,
  userId: string
): Promise<CreateEventResult> {
  if (typeof input.title !== 'string' || input.title.trim() === '') {
    throw new AppError(400, 'Tiêu đề sự kiện không được để trống');
  }

  if (typeof input.calendarId !== 'string' || input.calendarId.trim() === '') {
    throw new AppError(400, 'calendarId không được để trống');
  }

  if (typeof input.startTime !== 'string' || input.startTime.trim() === '') {
    throw new AppError(400, 'Thời gian bắt đầu không được để trống');
  }

  if (typeof input.endTime !== 'string' || input.endTime.trim() === '') {
    throw new AppError(400, 'Thời gian kết thúc không được để trống');
  }

  const calendarId = input.calendarId.trim();
  const targetCalendar = await prisma.calendar.findFirst({
    where: { id: calendarId, userId }
  });

  if (!targetCalendar) {
    throw new AppError(400, `Lịch với id "${calendarId}" không tồn tại`);
  }

  const isAllDay = Boolean(input.isAllDay);
  const startTime = normalizeEventTime(input.startTime, isAllDay);
  const endTime = normalizeEventTime(input.endTime, isAllDay);
  validateTimeRange(startTime, endTime, isAllDay);

  const normalizedRecurrence = normalizeRecurrence(input.recurrence);
  const occurrences = materializeEventOccurrences(
    startTime,
    endTime,
    isAllDay,
    normalizedRecurrence
  );

  const sharedFields = {
    userId,
    calendarId,
    title: input.title.trim(),
    description: typeof input.description === 'string' ? input.description.trim() : '',
    isAllDay,
    location: typeof input.location === 'string' ? input.location.trim() : '',
    color:
      typeof input.color === 'string' && input.color.trim() !== ''
        ? input.color.trim()
        : targetCalendar.color,
    category:
      typeof input.category === 'string' && input.category.trim() !== ''
        ? input.category.trim()
        : 'General',
    recurrence: Prisma.JsonNull,
    reminderMinutes: normalizeReminderMinutes(input.reminderMinutes)
  };

  const createdRows = await prisma.$transaction(async (tx) => {
    const rows: PrismaEvent[] = [];
    for (const occ of occurrences) {
      const row = await tx.event.create({
        data: {
          id: createPrefixedId('evt'),
          ...sharedFields,
          startTime: occ.startTime,
          endTime: occ.endTime
        }
      });
      rows.push(row);
    }
    return rows;
  });

  const firstMapped = mapEvent(createdRows[0]);
  return {
    ...firstMapped,
    createdCount: createdRows.length
  };
}

export async function updateEvent(
  id: string,
  input: UpdateEventInput,
  userId: string
): Promise<Event | null> {
  const existing = await prisma.event.findFirst({
    where: { id, userId }
  });

  if (!existing) {
    return null;
  }

  let title = existing.title;
  if (input.title !== undefined) {
    if (typeof input.title !== 'string' || input.title.trim() === '') {
      throw new AppError(400, 'Tiêu đề sự kiện không được để trống');
    }
    title = input.title.trim();
  }

  let calendarId = existing.calendarId;
  if (input.calendarId !== undefined) {
    if (typeof input.calendarId !== 'string' || input.calendarId.trim() === '') {
      throw new AppError(400, 'calendarId không được để trống');
    }
    const nextCalendarId = input.calendarId.trim();
    const targetCalendar = await prisma.calendar.findFirst({
      where: { id: nextCalendarId, userId }
    });
    if (!targetCalendar) {
      throw new AppError(400, `Lịch với id "${nextCalendarId}" không tồn tại`);
    }
    calendarId = nextCalendarId;
  }

  const isAllDay = input.isAllDay !== undefined ? Boolean(input.isAllDay) : existing.isAllDay;
  const rawStartTime = input.startTime !== undefined ? input.startTime : existing.startTime;
  const rawEndTime = input.endTime !== undefined ? input.endTime : existing.endTime;

  const startTime = normalizeEventTime(rawStartTime, isAllDay);
  const endTime = normalizeEventTime(rawEndTime, isAllDay);
  validateTimeRange(startTime, endTime, isAllDay);

  const nextRecurrence =
    input.recurrence !== undefined
      ? toPrismaRecurrence(normalizeRecurrence(input.recurrence))
      : toPrismaRecurrence(parseRecurrenceJson(existing.recurrence));

  const updated = await prisma.event.update({
    where: { id },
    data: {
      calendarId,
      title,
      description:
        input.description !== undefined ? input.description.trim() : existing.description,
      startTime,
      endTime,
      isAllDay,
      location: input.location !== undefined ? input.location.trim() : existing.location,
      color:
        input.color !== undefined && input.color.trim() !== ''
          ? input.color.trim()
          : existing.color,
      category:
        input.category !== undefined && input.category.trim() !== ''
          ? input.category.trim()
          : existing.category,
      recurrence: nextRecurrence,
      reminderMinutes:
        input.reminderMinutes !== undefined
          ? normalizeReminderMinutes(input.reminderMinutes)
          : existing.reminderMinutes
    }
  });

  return mapEvent(updated);
}

export async function deleteEvent(id: string, userId: string): Promise<boolean> {
  const existing = await prisma.event.findFirst({
    where: { id, userId }
  });

  if (!existing) {
    return false;
  }

  await prisma.event.delete({
    where: { id }
  });
  return true;
}

export async function bulkDeleteEvents(
  userId: string,
  rawIds: unknown
): Promise<BulkDeleteEventsResult> {
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new AppError(400, 'Danh sách ids phải là mảng không rỗng');
  }

  const cleanedIds: string[] = [];
  for (const item of rawIds) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new AppError(400, 'Mỗi phần tử trong danh sách ids phải là chuỗi không rỗng');
    }
    cleanedIds.push(item.trim());
  }

  const uniqueIds = Array.from(new Set(cleanedIds));

  if (uniqueIds.length > MAX_BULK_DELETE_IDS) {
    throw new AppError(
      400,
      `Chỉ được xóa tối đa ${MAX_BULK_DELETE_IDS} sự kiện trong một lần thao tác`
    );
  }

  const result = await prisma.event.deleteMany({
    where: {
      id: { in: uniqueIds },
      userId
    }
  });

  return {
    deletedCount: result.count,
    requestedCount: uniqueIds.length
  };
}
