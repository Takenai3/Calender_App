import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { Event, RecurrenceFrequency } from '../types/models';
import { mapEvent } from './eventService';
import { formatReminderTimeRange, sendDiscordReminder } from './notifierService';

export interface ReminderCheckSummary {
  checkedAt: string;
  matched: number;
  inAppCreated: number;
  discord: {
    sent: number;
    skipped: number;
    failed: number;
  };
}

export interface OccurrenceCandidate {
  occurrenceStart: string;
  occurrenceEnd: string;
  occurrenceStartMs: number;
  occurrenceEndMs: number;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const DEFAULT_POLL_INTERVAL_MS = 60_000;
const DEFAULT_TOLERANCE_MINUTES = 2;
const DEFAULT_DISCORD_DELAY_MS = 300;
const DEFAULT_MAX_OCCURRENCES = 365;
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

let isChecking = false;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;

function createNotificationId(): string {
  return `notif-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseDateOnlyToUtcMidnight(dateStr: string): Date | null {
  const match = DATE_ONLY_REGEX.exec(dateStr.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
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

// All-day events are anchored at 08:00:00+07:00 (01:00:00.000Z) on their date.
function allDayDateToAnchorMs(dateStr: string): number | null {
  const utcMidnight = parseDateOnlyToUtcMidnight(dateStr);
  if (!utcMidnight) {
    return null;
  }
  return utcMidnight.getTime() + 60 * MS_PER_MINUTE;
}

export function generateEventOccurrences(
  event: Event,
  maxOccurrences = DEFAULT_MAX_OCCURRENCES
): OccurrenceCandidate[] {
  const recurrence = event.recurrence;
  const maxCount =
    recurrence?.count !== undefined
      ? Math.max(1, Math.min(recurrence.count, maxOccurrences))
      : recurrence
        ? maxOccurrences
        : 1;
  const endDateLimit =
    recurrence?.endDate && recurrence.endDate.trim() !== ''
      ? recurrence.endDate.trim().slice(0, 10)
      : undefined;

  const occurrences: OccurrenceCandidate[] = [];

  if (event.isAllDay) {
    const baseUtc = parseDateOnlyToUtcMidnight(event.startTime);
    if (!baseUtc) {
      return [];
    }
    const baseEndUtc = parseDateOnlyToUtcMidnight(event.endTime) ?? baseUtc;
    const daySpan = Math.max(
      0,
      Math.round((baseEndUtc.getTime() - baseUtc.getTime()) / MS_PER_DAY)
    );

    for (let step = 0; occurrences.length < maxCount; step += 1) {
      const shifted = recurrence
        ? shiftUtcDateByFrequency(baseUtc, recurrence.frequency, step)
        : baseUtc;
      const dateStr = formatUtcDateOnly(shifted);

      if (endDateLimit && dateStr > endDateLimit) {
        break;
      }

      const endDateStr = formatUtcDateOnly(new Date(shifted.getTime() + daySpan * MS_PER_DAY));
      const anchorMs = allDayDateToAnchorMs(dateStr);
      const endAnchorMs = allDayDateToAnchorMs(endDateStr);
      if (anchorMs !== null && endAnchorMs !== null) {
        occurrences.push({
          occurrenceStart: dateStr,
          occurrenceEnd: endDateStr,
          occurrenceStartMs: anchorMs,
          occurrenceEndMs: endAnchorMs
        });
      }

      if (!recurrence) {
        break;
      }
    }

    return occurrences;
  }

  const baseDate = new Date(event.startTime);
  if (Number.isNaN(baseDate.getTime())) {
    return [];
  }
  const baseEndDate = new Date(event.endTime);
  const durationMs = !Number.isNaN(baseEndDate.getTime())
    ? Math.max(0, baseEndDate.getTime() - baseDate.getTime())
    : 0;

  for (let step = 0; occurrences.length < maxCount; step += 1) {
    const shifted = recurrence
      ? shiftUtcDateByFrequency(baseDate, recurrence.frequency, step)
      : baseDate;
    const iso = shifted.toISOString();
    const dateOnly = iso.slice(0, 10);

    if (endDateLimit && dateOnly > endDateLimit) {
      break;
    }

    const occStartMs = shifted.getTime();
    const occEndMs = occStartMs + durationMs;
    const occEndIso = new Date(occEndMs).toISOString();

    occurrences.push({
      occurrenceStart: iso,
      occurrenceEnd: occEndIso,
      occurrenceStartMs: occStartMs,
      occurrenceEndMs: occEndMs
    });

    if (!recurrence) {
      break;
    }
  }

  return occurrences;
}

function resolveToleranceMinutes(override?: number): number {
  if (override !== undefined && Number.isFinite(override) && override >= 0) {
    return override;
  }
  const envVal = Number(process.env.REMINDER_TOLERANCE_MINUTES);
  if (Number.isFinite(envVal) && envVal >= 0 && process.env.REMINDER_TOLERANCE_MINUTES?.trim()) {
    return envVal;
  }
  return DEFAULT_TOLERANCE_MINUTES;
}

function resolvePollIntervalMs(override?: number): number {
  if (override !== undefined && Number.isFinite(override) && override > 0) {
    return override;
  }
  const envVal = Number(process.env.REMINDER_POLL_INTERVAL_MS);
  if (Number.isFinite(envVal) && envVal > 0) {
    return envVal;
  }
  return DEFAULT_POLL_INTERVAL_MS;
}

function resolveDiscordDelayMs(): number {
  const raw = process.env.REMINDER_DISCORD_DELAY_MS?.trim();
  if (!raw) {
    return DEFAULT_DISCORD_DELAY_MS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_DISCORD_DELAY_MS;
  }
  return parsed <= 0 ? 0 : parsed;
}

export async function checkAndDispatchReminders(
  now: Date = new Date(),
  toleranceMinutesOverride?: number
): Promise<ReminderCheckSummary> {
  const summary: ReminderCheckSummary = {
    checkedAt: now.toISOString(),
    matched: 0,
    inAppCreated: 0,
    discord: {
      sent: 0,
      skipped: 0,
      failed: 0
    }
  };

  if (isChecking) {
    return summary;
  }

  isChecking = true;

  try {
    const eventRows = await prisma.event.findMany({
      include: {
        calendar: true,
        user: {
          select: {
            id: true,
            discordUserId: true,
            discordDmChannelId: true
          }
        }
      }
    });

    const nowMs = now.getTime();
    const toleranceMs = resolveToleranceMinutes(toleranceMinutesOverride) * MS_PER_MINUTE;
    const discordDelayMs = resolveDiscordDelayMs();

    // Local per-tick cache so multiple due events for the same user in one tick reuse newly opened DM channel
    const dmChannelByUserId = new Map<string, string | null>();
    let hasSentDiscordCall = false;

    for (const row of eventRows) {
      const event = mapEvent(row);
      if (!Array.isArray(event.reminderMinutes) || event.reminderMinutes.length === 0) {
        continue;
      }

      const occurrences = generateEventOccurrences(event);

      for (const occurrence of occurrences) {
        for (const minutesBefore of event.reminderMinutes) {
          if (
            typeof minutesBefore !== 'number' ||
            !Number.isFinite(minutesBefore) ||
            minutesBefore < 0
          ) {
            continue;
          }

          const remindAtMs = occurrence.occurrenceStartMs - minutesBefore * MS_PER_MINUTE;
          const elapsedSinceRemindAt = nowMs - remindAtMs;

          if (elapsedSinceRemindAt < 0 || elapsedSinceRemindAt > toleranceMs) {
            continue;
          }

          summary.matched += 1;

          const inAppKey = `IN_APP::${row.userId}::${row.id}::${occurrence.occurrenceStart}::${minutesBefore}`;
          const discordKey = `DISCORD::${row.userId}::${row.id}::${occurrence.occurrenceStart}::${minutesBefore}`;

          // 1. In-app notification (independent of Discord configuration)
          try {
            const existingInApp = await prisma.sentReminder.findUnique({
              where: { dedupeKey: inAppKey }
            });

            if (!existingInApp) {
              const formattedRange = formatReminderTimeRange(
                occurrence.occurrenceStart,
                occurrence.occurrenceEnd,
                event.isAllDay
              );
              const message =
                minutesBefore > 0
                  ? `Nhắc lịch: ${event.title} sẽ diễn ra sau ${minutesBefore} phút (${formattedRange})`
                  : `Nhắc lịch: ${event.title} đang diễn ra (${formattedRange})`;

              try {
                await prisma.$transaction(async (tx) => {
                  await tx.sentReminder.create({
                    data: {
                      userId: row.userId,
                      eventId: row.id,
                      channel: 'IN_APP',
                      dedupeKey: inAppKey,
                      sentAt: now
                    }
                  });
                  await tx.notification.create({
                    data: {
                      id: createNotificationId(),
                      userId: row.userId,
                      eventId: row.id,
                      type: 'REMINDER',
                      message,
                      isRead: false,
                      createdAt: now
                    }
                  });
                });
                summary.inAppCreated += 1;
              } catch (error) {
                if (!isUniqueConstraintError(error)) {
                  throw error;
                }
              }
            }
          } catch (error) {
            const msg = error instanceof Error ? error.message : 'Unknown in-app reminder error';
            console.error(`[ReminderScheduler] In-app error for event ${row.id}:`, msg);
          }

          // 2. Per-user Discord Bot DM delivery (isolated per user so one failure never stops others)
          try {
            if (!row.user.discordUserId) {
              summary.discord.skipped += 1;
              continue;
            }

            const existingDiscord = await prisma.sentReminder.findUnique({
              where: { dedupeKey: discordKey }
            });

            if (existingDiscord) {
              continue;
            }

            if (hasSentDiscordCall && discordDelayMs > 0) {
              await sleep(discordDelayMs);
            }

            const cachedChannelId = dmChannelByUserId.has(row.user.id)
              ? (dmChannelByUserId.get(row.user.id) ?? null)
              : row.user.discordDmChannelId;

            const result = await sendDiscordReminder({
              event,
              occurrenceStart: occurrence.occurrenceStart,
              occurrenceEnd: occurrence.occurrenceEnd,
              minutesBefore,
              calendarName: row.calendar.name,
              target: {
                userId: row.user.id,
                discordUserId: row.user.discordUserId,
                discordDmChannelId: cachedChannelId
              }
            });

            if (result.dmChannelId !== undefined) {
              dmChannelByUserId.set(row.user.id, result.dmChannelId);
            }

            if (result.status !== 'skipped') {
              hasSentDiscordCall = true;
            }

            if (result.status === 'sent') {
              try {
                await prisma.sentReminder.create({
                  data: {
                    userId: row.userId,
                    eventId: row.id,
                    channel: 'DISCORD',
                    dedupeKey: discordKey,
                    sentAt: now
                  }
                });
                summary.discord.sent += 1;
              } catch (error) {
                if (!isUniqueConstraintError(error)) {
                  throw error;
                }
              }
            } else if (result.status === 'skipped') {
              summary.discord.skipped += 1;
            } else {
              summary.discord.failed += 1;
            }
          } catch (error) {
            summary.discord.failed += 1;
            const msg = error instanceof Error ? error.message : 'Unknown Discord reminder error';
            console.error(`[ReminderScheduler] Discord error for event ${row.id}:`, msg);
          }
        }
      }
    }

    return summary;
  } finally {
    isChecking = false;
  }
}

export function startReminderScheduler(intervalMs?: number): void {
  if (schedulerTimer !== null) {
    return;
  }

  const effectiveInterval = resolvePollIntervalMs(intervalMs);
  schedulerTimer = setInterval(() => {
    void checkAndDispatchReminders();
  }, effectiveInterval);
}

export function stopReminderScheduler(): void {
  if (schedulerTimer !== null) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
