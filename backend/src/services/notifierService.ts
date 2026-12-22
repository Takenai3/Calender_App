import { prisma } from '../db/prisma';
import { Event } from '../types/models';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DEFAULT_EMBED_COLOR = 0x3b82f6;
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const HEX_COLOR_REGEX = /^#?([0-9a-fA-F]{6})$/;

export interface DiscordDmTarget {
  userId: string;
  discordUserId: string;
  discordDmChannelId: string | null;
}

export interface DiscordReminderPayload {
  event: Event;
  occurrenceStart: string;
  occurrenceEnd?: string;
  minutesBefore: number;
  calendarName?: string;
  target: DiscordDmTarget;
}

export interface DiscordMessageBody {
  content?: string;
  embeds?: unknown[];
}

export interface NotifyResult {
  status: 'sent' | 'skipped' | 'failed';
  reason?: string;
  dmChannelId?: string | null;
}

interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

interface DiscordEmbed {
  title: string;
  description?: string;
  color: number;
  fields: DiscordEmbedField[];
  footer: { text: string };
  timestamp: string;
}

function hexToDiscordColor(hex?: string): number {
  if (!hex) {
    return DEFAULT_EMBED_COLOR;
  }
  const match = HEX_COLOR_REGEX.exec(hex.trim());
  if (!match) {
    return DEFAULT_EMBED_COLOR;
  }
  return Number.parseInt(match[1], 16);
}

function extractChannelId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const record = data as Record<string, unknown>;
  if (typeof record.id === 'string' && record.id.trim() !== '') {
    return record.id.trim();
  }
  return null;
}

function sanitizeToken(raw: string, token: string): string {
  return token ? raw.split(token).join('[REDACTED]') : raw;
}

export function formatReminderTime(
  value: string,
  isAllDay: boolean,
  timeZone?: string
): string {
  const effectiveTimeZone =
    timeZone?.trim() || process.env.REMINDER_TIMEZONE?.trim() || DEFAULT_TIMEZONE;

  if (isAllDay) {
    const dateMatch = DATE_ONLY_REGEX.exec(value.trim());
    if (dateMatch) {
      return `Cả ngày (${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]})`;
    }

    const parsedAllDay = new Date(value);
    if (!Number.isNaN(parsedAllDay.getTime())) {
      const formattedDate = new Intl.DateTimeFormat('vi-VN', {
        timeZone: effectiveTimeZone,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }).format(parsedAllDay);
      return `Cả ngày (${formattedDate})`;
    }

    return `Cả ngày (${value})`;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: effectiveTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour12: false
  }).format(parsed);
}

function formatDatePartInTz(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
}

function formatTimePartInTz(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

export function formatReminderTimeRange(
  startValue: string,
  endValue: string | undefined,
  isAllDay: boolean,
  timeZone?: string
): string {
  if (!endValue || endValue.trim() === '') {
    return formatReminderTime(startValue, isAllDay, timeZone);
  }

  const effectiveTimeZone =
    timeZone?.trim() || process.env.REMINDER_TIMEZONE?.trim() || DEFAULT_TIMEZONE;

  if (isAllDay) {
    const startTrimmed = startValue.trim();
    const endTrimmed = endValue.trim();
    if (startTrimmed === endTrimmed) {
      return formatReminderTime(startTrimmed, true, effectiveTimeZone);
    }

    const startMatch = DATE_ONLY_REGEX.exec(startTrimmed);
    const endMatch = DATE_ONLY_REGEX.exec(endTrimmed);
    if (startMatch && endMatch) {
      return `Cả ngày (${startMatch[3]}/${startMatch[2]}/${startMatch[1]} → ${endMatch[3]}/${endMatch[2]}/${endMatch[1]})`;
    }

    return `${formatReminderTime(startTrimmed, true, effectiveTimeZone)} → ${formatReminderTime(endTrimmed, true, effectiveTimeZone)}`;
  }

  const startDate = new Date(startValue);
  const endDate = new Date(endValue);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return formatReminderTime(startValue, false, effectiveTimeZone);
  }

  const startDay = formatDatePartInTz(startDate, effectiveTimeZone);
  const endDay = formatDatePartInTz(endDate, effectiveTimeZone);
  const startClock = formatTimePartInTz(startDate, effectiveTimeZone);
  const endClock = formatTimePartInTz(endDate, effectiveTimeZone);

  if (startDay === endDay) {
    return `${startClock} – ${endClock}, ${startDay}`;
  }

  return `${startClock} ${startDay} → ${endClock} ${endDay}`;
}

export async function openDiscordDmChannel(
  botToken: string,
  target: DiscordDmTarget
): Promise<string> {
  if (target.discordDmChannelId && target.discordDmChannelId.trim() !== '') {
    return target.discordDmChannelId.trim();
  }

  const response = await globalThis.fetch(`${DISCORD_API_BASE}/users/@me/channels`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${botToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ recipient_id: target.discordUserId }),
    signal: AbortSignal.timeout(5000)
  });

  if (!response.ok) {
    throw new Error(`Discord API failed to open DM channel (HTTP ${response.status})`);
  }

  const payload: unknown = await response.json();
  const channelId = extractChannelId(payload);

  if (!channelId) {
    throw new Error('Discord API returned invalid DM channel response (missing id)');
  }

  await prisma.user.update({
    where: { id: target.userId },
    data: { discordDmChannelId: channelId }
  });

  return channelId;
}

export async function sendDiscordDm(
  body: DiscordMessageBody,
  target: DiscordDmTarget
): Promise<NotifyResult> {
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();

  if (!botToken) {
    console.warn(
      '[Notifier] DISCORD_BOT_TOKEN is not configured; skipping Discord DM.'
    );
    return {
      status: 'skipped',
      reason: 'DISCORD_BOT_TOKEN is not configured'
    };
  }

  if (!target.discordUserId || target.discordUserId.trim() === '') {
    return {
      status: 'skipped',
      reason: 'User has no linked discordUserId'
    };
  }

  try {
    const channelId = await openDiscordDmChannel(botToken, target);

    const response = await globalThis.fetch(
      `${DISCORD_API_BASE}/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000)
      }
    );

    if (response.ok) {
      return {
        status: 'sent',
        dmChannelId: channelId
      };
    }

    if (response.status === 403 || response.status === 404) {
      await prisma.user.update({
        where: { id: target.userId },
        data: { discordDmChannelId: null }
      });

      const detail = await response.text().catch(() => '');
      const suffix = detail ? `: ${sanitizeToken(detail.slice(0, 200), botToken)}` : '';
      return {
        status: 'failed',
        reason: `Discord API failed to send DM (HTTP ${response.status})${suffix}`,
        dmChannelId: null
      };
    }

    const detail = await response.text().catch(() => '');
    const suffix = detail ? `: ${sanitizeToken(detail.slice(0, 200), botToken)}` : '';
    return {
      status: 'failed',
      reason: `Discord API failed to send DM (HTTP ${response.status})${suffix}`,
      dmChannelId: channelId
    };
  } catch (error) {
    const rawReason =
      error instanceof Error ? error.message : 'Unknown network error sending Discord DM';
    return {
      status: 'failed',
      reason: sanitizeToken(rawReason, botToken)
    };
  }
}

export async function sendDiscordReminder(
  payload: DiscordReminderPayload
): Promise<NotifyResult> {
  const { event, occurrenceStart, occurrenceEnd, minutesBefore, calendarName, target } = payload;

  const formattedTime = formatReminderTimeRange(
    occurrenceStart,
    occurrenceEnd,
    event.isAllDay
  );
  const leadTimeLabel =
    minutesBefore > 0 ? `Còn ${minutesBefore} phút nữa` : 'Đang diễn ra';

  const fields: DiscordEmbedField[] = [
    { name: 'Thời gian', value: formattedTime, inline: true },
    { name: 'Mốc nhắc', value: leadTimeLabel, inline: true }
  ];

  if (calendarName && calendarName.trim() !== '') {
    fields.push({ name: 'Lịch', value: calendarName.trim(), inline: true });
  }

  if (event.location && event.location.trim() !== '') {
    fields.push({ name: 'Địa điểm', value: event.location.trim(), inline: false });
  }

  const trimmedDescription = event.description?.trim() ?? '';
  const shortDescription =
    trimmedDescription.length > 300
      ? `${trimmedDescription.slice(0, 297)}...`
      : trimmedDescription;

  const embed: DiscordEmbed = {
    title: `🔔 Nhắc lịch: ${event.title}`,
    ...(shortDescription ? { description: shortDescription } : {}),
    color: hexToDiscordColor(event.color),
    fields,
    footer: { text: 'Calendar & Event Tracker' },
    timestamp: new Date().toISOString()
  };

  return sendDiscordDm({ embeds: [embed] }, target);
}
