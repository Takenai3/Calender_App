import fs from 'fs';
import path from 'path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAuthHeader,
  disconnectTestDb,
  getTestPrisma,
  resetAndSeedTestDb
} from './testDb';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import app from '../src/app';
import { DEFAULT_USER_ID } from '../src/constants/defaultUser';
import {
  formatReminderTime,
  formatReminderTimeRange,
  sendDiscordDm
} from '../src/services/notifierService';
import {
  checkAndDispatchReminders,
  generateEventOccurrences
} from '../src/services/reminderScheduler';
import { Event } from '../src/types/models';
import { loadEnv } from '../src/utils/env';

const TEMP_ENV_PATH = path.join(__dirname, '../src/data/.env.test.tmp');
const MOCK_BOT_TOKEN = 'mock-discord-bot-token-secret';
const MOCK_CRON_SECRET = 'test-cron-secret-key-123456';
const DEMO_DISCORD_ID = '987654321098765432';
const OPEN_DM_URL = 'https://discord.com/api/v10/users/@me/channels';

function createOkResponse(jsonPayload: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => jsonPayload,
    text: async () => JSON.stringify(jsonPayload)
  };
}

function createErrorResponse(status: number, bodyText: string) {
  return {
    ok: false,
    status,
    json: async () => ({ message: bodyText }),
    text: async () => bodyText
  };
}

describe('Backend Multi-User Reminder Scheduler, Cron Secret & Persistent Discord DM Tests', () => {
  const originalEnv = { ...process.env };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    await resetAndSeedTestDb();

    // Link demo user to a mock Discord User ID by default for reminder tests
    const prisma = await getTestPrisma();
    await prisma.user.update({
      where: { id: DEFAULT_USER_ID },
      data: {
        discordUserId: DEMO_DISCORD_ID,
        discordDmChannelId: null
      }
    });

    process.env.DISCORD_BOT_TOKEN = MOCK_BOT_TOKEN;
    process.env.CRON_SECRET = MOCK_CRON_SECRET;
    process.env.REMINDER_TOLERANCE_MINUTES = '2';
    process.env.REMINDER_DISCORD_DELAY_MS = '0';
    process.env.REMINDER_TIMEZONE = 'Asia/Ho_Chi_Minh';

    fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === OPEN_DM_URL) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { recipient_id?: string };
        return createOkResponse({ id: `dm-${parsed.recipient_id ?? 'default'}` });
      }
      if (url.startsWith('https://discord.com/api/v10/channels/') && url.endsWith('/messages')) {
        return createOkResponse({ id: 'msg-1' });
      }
      return createErrorResponse(404, 'Not Found');
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();

    if (fs.existsSync(TEMP_ENV_PATH)) {
      fs.unlinkSync(TEMP_ENV_PATH);
    }

    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, originalEnv);
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it('dispatches a due timed event via Bot DM, persists discordDmChannelId in PostgreSQL, and reuses it without calling users/@me/channels again', async () => {
    const prisma = await getTestPrisma();
    const beforeCount = await prisma.notification.count();

    // evt-2 starts at 2026-11-05T07:00:00.000Z with reminderMinutes: [15, 60]
    const now15 = new Date('2026-11-05T06:45:30.000Z');
    const summary1 = await checkAndDispatchReminders(now15);

    expect(summary1.matched).toBe(1);
    expect(summary1.inAppCreated).toBe(1);
    expect(summary1.discord).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(fetchMock.mock.calls.filter((c) => c[0] === OPEN_DM_URL)).toHaveLength(1);
    expect(await prisma.notification.count()).toBe(beforeCount + 1);

    // Verify discordDmChannelId persisted to PostgreSQL users table
    const updatedUser = await prisma.user.findUnique({ where: { id: DEFAULT_USER_ID } });
    expect(updatedUser?.discordDmChannelId).toBe(`dm-${DEMO_DISCORD_ID}`);

    // Verify second send (60-min reminder) reads discordDmChannelId from DB and does NOT call users/@me/channels again
    const now60 = new Date('2026-11-05T06:00:30.000Z');
    const summary2 = await checkAndDispatchReminders(now60);
    expect(summary2.discord.sent).toBe(1);
    expect(fetchMock.mock.calls.filter((c) => c[0] === OPEN_DM_URL)).toHaveLength(1);

    const msgCalls = fetchMock.mock.calls.filter(
      (c) => String(c[0]) === `https://discord.com/api/v10/channels/dm-${DEMO_DISCORD_ID}/messages`
    );
    expect(msgCalls).toHaveLength(2);
  });

  it('enforces UNIQUE(dedupeKey) constraint in sent_reminders table', async () => {
    const prisma = await getTestPrisma();
    const dedupeKey = `IN_APP::${DEFAULT_USER_ID}::evt-2::2026-11-05T07:00:00.000Z::15`;

    await prisma.sentReminder.create({
      data: {
        userId: DEFAULT_USER_ID,
        eventId: 'evt-2',
        channel: 'IN_APP',
        dedupeKey
      }
    });

    await expect(
      prisma.sentReminder.create({
        data: {
          userId: DEFAULT_USER_ID,
          eventId: 'evt-2',
          channel: 'IN_APP',
          dedupeKey
        }
      })
    ).rejects.toMatchObject({
      code: 'P2002'
    } satisfies Partial<Prisma.PrismaClientKnownRequestError>);
  });

  it('dispatches a due all-day event anchored at 08:00:00+07:00 (01:00:00.000Z) and recurring 2nd+ occurrence', async () => {
    const prisma = await getTestPrisma();

    // All-day evt-3 on 2026-11-06 with reminderMinutes: [1440]
    const allDaySummary = await checkAndDispatchReminders(new Date('2026-11-05T01:01:00.000Z'));
    expect(allDaySummary.matched).toBe(1);
    expect(allDaySummary.inAppCreated).toBe(1);
    expect(allDaySummary.discord.sent).toBe(1);

    // Recurring evt-1 2nd occurrence 2026-11-11T02:00:00.000Z (10m before)
    const recurringSummary = await checkAndDispatchReminders(
      new Date('2026-11-11T01:50:45.000Z')
    );
    expect(recurringSummary.matched).toBe(1);
    expect(recurringSummary.inAppCreated).toBe(1);
    expect(recurringSummary.discord.sent).toBe(1);

    const recurringRow = await prisma.sentReminder.findUnique({
      where: {
        dedupeKey: `DISCORD::${DEFAULT_USER_ID}::evt-1::2026-11-11T02:00:00.000Z::10`
      }
    });
    expect(recurringRow).not.toBeNull();
  });

  it('is idempotent and skips missed reminders past REMINDER_TOLERANCE_MINUTES', async () => {
    const now = new Date('2026-11-05T06:45:00.000Z');
    const first = await checkAndDispatchReminders(now);
    expect(first.inAppCreated).toBe(1);
    expect(first.discord.sent).toBe(1);

    const second = await checkAndDispatchReminders(now);
    expect(second.inAppCreated).toBe(0);
    expect(second.discord.sent).toBe(0);

    const lateSummary = await checkAndDispatchReminders(new Date('2026-11-05T06:50:00.000Z'));
    expect(lateSummary.matched).toBe(0);
  });

  it('resets users.discordDmChannelId to null in DB on HTTP 403 and does not write sent_reminders DISCORD row', async () => {
    const prisma = await getTestPrisma();
    // Pre-populate cached channel ID in DB
    await prisma.user.update({
      where: { id: DEFAULT_USER_ID },
      data: { discordDmChannelId: 'stale-channel-403' }
    });

    fetchMock.mockImplementationOnce(async () =>
      createErrorResponse(403, 'Cannot send messages to this user')
    );

    const discordKey = `DISCORD::${DEFAULT_USER_ID}::evt-2::2026-11-05T07:00:00.000Z::15`;
    const first = await checkAndDispatchReminders(new Date('2026-11-05T06:45:00.000Z'));

    expect(first.inAppCreated).toBe(1);
    expect(first.discord).toEqual({ sent: 0, skipped: 0, failed: 1 });

    // DB cache must be cleared to null and no DISCORD sent_reminder created
    const userAfter403 = await prisma.user.findUnique({ where: { id: DEFAULT_USER_ID } });
    expect(userAfter403?.discordDmChannelId).toBeNull();
    expect(
      await prisma.sentReminder.findUnique({ where: { dedupeKey: discordKey } })
    ).toBeNull();

    // Retry within tolerance -> re-opens channel, succeeds, no duplicate in-app notification
    const retry = await checkAndDispatchReminders(new Date('2026-11-05T06:45:30.000Z'));
    expect(retry.inAppCreated).toBe(0);
    expect(retry.discord).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(fetchMock.mock.calls.filter((c) => c[0] === OPEN_DM_URL)).toHaveLength(1);
    expect(
      await prisma.sentReminder.findUnique({ where: { dedupeKey: discordKey } })
    ).not.toBeNull();
  });

  it('handles multi-user reminders: creates in-app for all users, sends DM only to linked users, skips unlinked users', async () => {
    const prisma = await getTestPrisma();

    // User A (linked) and User B (not linked) both have due events at 2026-12-20T10:00:00.000Z (10m reminder)
    const userA = await prisma.user.create({
      data: {
        email: 'multi-a@example.com',
        displayName: 'Multi A',
        discordUserId: '111111111111111111',
        calendars: {
          create: {
            name: 'Cal A',
            color: '#3b82f6',
            isDefault: true,
            isVisible: true
          }
        }
      },
      include: { calendars: true }
    });

    const userB = await prisma.user.create({
      data: {
        email: 'multi-b@example.com',
        displayName: 'Multi B',
        discordUserId: null,
        calendars: {
          create: {
            name: 'Cal B',
            color: '#10b981',
            isDefault: true,
            isVisible: true
          }
        }
      },
      include: { calendars: true }
    });

    await prisma.event.create({
      data: {
        userId: userA.id,
        calendarId: userA.calendars[0].id,
        title: 'Event User A',
        startTime: '2026-12-20T10:00:00.000Z',
        endTime: '2026-12-20T11:00:00.000Z',
        isAllDay: false,
        color: '#3b82f6',
        category: 'Work',
        reminderMinutes: [10]
      }
    });

    await prisma.event.create({
      data: {
        userId: userB.id,
        calendarId: userB.calendars[0].id,
        title: 'Event User B',
        startTime: '2026-12-20T10:00:00.000Z',
        endTime: '2026-12-20T11:00:00.000Z',
        isAllDay: false,
        color: '#10b981',
        category: 'Work',
        reminderMinutes: [10]
      }
    });

    const summary = await checkAndDispatchReminders(new Date('2026-12-20T09:50:30.000Z'));

    expect(summary.matched).toBe(2);
    expect(summary.inAppCreated).toBe(2);
    expect(summary.discord).toEqual({ sent: 1, skipped: 1, failed: 0 });

    const notifsA = await prisma.notification.findMany({ where: { userId: userA.id } });
    const notifsB = await prisma.notification.findMany({ where: { userId: userB.id } });
    expect(notifsA).toHaveLength(1);
    expect(notifsB).toHaveLength(1);

    const openCalls = fetchMock.mock.calls.filter((c) => c[0] === OPEN_DM_URL);
    expect(openCalls).toHaveLength(1);
    expect(openCalls[0][1].body).toBe(JSON.stringify({ recipient_id: '111111111111111111' }));
  });

  it('isolates Discord failures so User A failing (500/403) does not stop User C from receiving DM in the same tick', async () => {
    const prisma = await getTestPrisma();

    const userA = await prisma.user.create({
      data: {
        email: 'fail-a@example.com',
        displayName: 'Fail A',
        discordUserId: '222222222222222222',
        calendars: {
          create: { name: 'Cal A', color: '#ef4444', isDefault: true, isVisible: true }
        }
      },
      include: { calendars: true }
    });

    const userC = await prisma.user.create({
      data: {
        email: 'ok-c@example.com',
        displayName: 'OK C',
        discordUserId: '333333333333333333',
        calendars: {
          create: { name: 'Cal C', color: '#10b981', isDefault: true, isVisible: true }
        }
      },
      include: { calendars: true }
    });

    await prisma.event.create({
      data: {
        userId: userA.id,
        calendarId: userA.calendars[0].id,
        title: 'Fail Event A',
        startTime: '2026-12-21T10:00:00.000Z',
        endTime: '2026-12-21T11:00:00.000Z',
        isAllDay: false,
        color: '#ef4444',
        category: 'Work',
        reminderMinutes: [10]
      }
    });

    await prisma.event.create({
      data: {
        userId: userC.id,
        calendarId: userC.calendars[0].id,
        title: 'Success Event C',
        startTime: '2026-12-21T10:00:00.000Z',
        endTime: '2026-12-21T11:00:00.000Z',
        isAllDay: false,
        color: '#10b981',
        category: 'Work',
        reminderMinutes: [10]
      }
    });

    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === OPEN_DM_URL) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { recipient_id?: string };
        return createOkResponse({ id: `dm-${parsed.recipient_id}` });
      }
      if (url.includes('dm-222222222222222222')) {
        return createErrorResponse(500, 'Discord Internal Error');
      }
      if (url.includes('dm-333333333333333333')) {
        return createOkResponse({ id: 'msg-c-ok' });
      }
      return createErrorResponse(404, 'Not Found');
    });

    const summary = await checkAndDispatchReminders(new Date('2026-12-21T09:50:15.000Z'));

    expect(summary.matched).toBe(2);
    expect(summary.inAppCreated).toBe(2);
    expect(summary.discord).toEqual({ sent: 1, skipped: 0, failed: 1 });

    const sentForC = await prisma.sentReminder.findMany({
      where: { userId: userC.id, channel: 'DISCORD' }
    });
    const sentForA = await prisma.sentReminder.findMany({
      where: { userId: userA.id, channel: 'DISCORD' }
    });
    expect(sentForC).toHaveLength(1);
    expect(sentForA).toHaveLength(0);
  });

  it('protects POST /api/reminders/check with x-cron-secret (503 missing env, 401 missing/wrong header, 200 valid)', async () => {
    delete process.env.CRON_SECRET;
    const noConfigRes = await request(app)
      .post('/api/reminders/check')
      .set('x-cron-secret', MOCK_CRON_SECRET);
    expect(noConfigRes.status).toBe(503);

    process.env.CRON_SECRET = MOCK_CRON_SECRET;
    const missingHeaderRes = await request(app).post('/api/reminders/check');
    expect(missingHeaderRes.status).toBe(401);

    const wrongHeaderRes = await request(app)
      .post('/api/reminders/check')
      .set('x-cron-secret', 'wrong-secret');
    expect(wrongHeaderRes.status).toBe(401);

    const validRes = await request(app)
      .post('/api/reminders/check')
      .set('x-cron-secret', MOCK_CRON_SECRET);
    expect(validRes.status).toBe(200);
    expect(validRes.body).toHaveProperty('checkedAt');
    expect(validRes.body).toHaveProperty('matched');
    expect(validRes.body).toHaveProperty('inAppCreated');
    expect(validRes.body).toHaveProperty('discord');
  });

  it('restricts POST /api/reminders/test to authenticated user discordUserId and ignores req.body overrides', async () => {
    const prisma = await getTestPrisma();
    const authHeader = createAuthHeader();

    // Unlinked user -> 400
    await prisma.user.update({
      where: { id: DEFAULT_USER_ID },
      data: { discordUserId: null, discordDmChannelId: null }
    });
    const unlinkedRes = await request(app)
      .post('/api/reminders/test')
      .set(authHeader)
      .send({ userId: '999999999999999999', discordUserId: '999999999999999999' });
    expect(unlinkedRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    // Linked user -> always sends to JWT user's discordUserId even when body tries to override
    await prisma.user.update({
      where: { id: DEFAULT_USER_ID },
      data: { discordUserId: DEMO_DISCORD_ID, discordDmChannelId: null }
    });
    const okRes = await request(app)
      .post('/api/reminders/test')
      .set(authHeader)
      .send({ userId: '999999999999999999', discordUserId: '999999999999999999' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.status).toBe('sent');
    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({ recipient_id: DEMO_DISCORD_ID })
    );

    // Missing bot token -> 503 skipped
    delete process.env.DISCORD_BOT_TOKEN;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const noTokenRes = await request(app).post('/api/reminders/test').set(authHeader);
    expect(noTokenRes.status).toBe(503);

    // Discord API failure -> 502
    process.env.DISCORD_BOT_TOKEN = MOCK_BOT_TOKEN;
    fetchMock.mockResolvedValueOnce(createErrorResponse(401, 'Unauthorized'));
    const failRes = await request(app).post('/api/reminders/test').set(authHeader);
    expect(failRes.status).toBe(502);
  });

  it('skips Discord gracefully when DISCORD_BOT_TOKEN is missing, loads .env safely, and formats Vietnamese times', async () => {
    delete process.env.DISCORD_BOT_TOKEN;
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await sendDiscordDm(
      { content: 'Test' },
      { userId: DEFAULT_USER_ID, discordUserId: DEMO_DISCORD_ID, discordDmChannelId: null }
    );
    expect(result.status).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();

    fs.writeFileSync(
      TEMP_ENV_PATH,
      '# Comment line\nCUSTOM_PHASE3_VAR="ok"\nCRON_SECRET=should-not-overwrite\n',
      'utf-8'
    );
    loadEnv(TEMP_ENV_PATH);
    expect(process.env.CUSTOM_PHASE3_VAR).toBe('ok');
    expect(process.env.CRON_SECRET).toBe(MOCK_CRON_SECRET);

    expect(formatReminderTime('2026-11-06', true)).toBe('Cả ngày (06/11/2026)');
    expect(formatReminderTime('2026-11-05T07:00:00.000Z', false, 'Asia/Ho_Chi_Minh')).toContain(
      '14:00'
    );
  });

  describe('Recurring Occurrence End Time (occurrenceEnd) & Day-3 Reminder Content', () => {
    const baseJlptEvent: Event = {
      id: 'evt-jlpt',
      calendarId: 'cal-study',
      title: 'Ôn JLPT',
      description: 'Luyện đề N2',
      // 2026-12-22 19:00 -> 21:00 Asia/Ho_Chi_Minh (UTC+7)
      startTime: '2026-12-22T12:00:00.000Z',
      endTime: '2026-12-22T14:00:00.000Z',
      isAllDay: false,
      location: 'Nhà riêng',
      color: '#8b5cf6',
      category: 'Study',
      recurrence: { frequency: 'DAILY', count: 5 },
      reminderMinutes: [10],
      updatedAt: '2026-12-22T00:00:00.000Z'
    };

    it('shifts both occurrenceStart and occurrenceEnd for DAILY x5 (22/12 -> 26/12, 19:00-21:00)', () => {
      const occs = generateEventOccurrences(baseJlptEvent);
      expect(occs).toHaveLength(5);

      const expectedDays = ['22', '23', '24', '25', '26'];
      expectedDays.forEach((day, idx) => {
        expect(occs[idx].occurrenceStart).toBe(`2026-12-${day}T12:00:00.000Z`);
        expect(occs[idx].occurrenceEnd).toBe(`2026-12-${day}T14:00:00.000Z`);
        expect(occs[idx].occurrenceEndMs - occs[idx].occurrenceStartMs).toBe(2 * 60 * 60 * 1000);
      });
    });

    it('preserves duration for WEEKLY and MONTHLY recurring events', () => {
      const weeklyEvent: Event = {
        ...baseJlptEvent,
        startTime: '2026-12-01T02:00:00.000Z',
        endTime: '2026-12-01T03:30:00.000Z',
        recurrence: { frequency: 'WEEKLY', count: 3 }
      };
      const weeklyOccs = generateEventOccurrences(weeklyEvent);
      expect(weeklyOccs).toHaveLength(3);
      expect(weeklyOccs[2].occurrenceStart).toBe('2026-12-15T02:00:00.000Z');
      expect(weeklyOccs[2].occurrenceEnd).toBe('2026-12-15T03:30:00.000Z');

      const monthlyEvent: Event = {
        ...baseJlptEvent,
        startTime: '2026-01-31T08:00:00.000Z',
        endTime: '2026-01-31T10:00:00.000Z',
        recurrence: { frequency: 'MONTHLY', count: 3 }
      };
      const monthlyOccs = generateEventOccurrences(monthlyEvent);
      expect(monthlyOccs).toHaveLength(3);
      expect(monthlyOccs[1].occurrenceStart).toBe('2026-02-28T08:00:00.000Z');
      expect(monthlyOccs[1].occurrenceEnd).toBe('2026-02-28T10:00:00.000Z');
      expect(monthlyOccs[2].occurrenceStart).toBe('2026-03-31T08:00:00.000Z');
      expect(monthlyOccs[2].occurrenceEnd).toBe('2026-03-31T10:00:00.000Z');
    });

    it('handles overnight events (23:00 -> 01:00 next day) and multi-day all-day events repeating DAILY', () => {
      // 23:00 -> 01:00 Asia/Ho_Chi_Minh = 16:00Z -> 18:00Z (and UTC overnight 23:00Z -> 01:00Z next day)
      const overnightUtc: Event = {
        ...baseJlptEvent,
        startTime: '2026-12-22T23:00:00.000Z',
        endTime: '2026-12-23T01:00:00.000Z',
        recurrence: { frequency: 'DAILY', count: 3 }
      };
      const overnightOccs = generateEventOccurrences(overnightUtc);
      expect(overnightOccs).toHaveLength(3);
      expect(overnightOccs[0].occurrenceStart).toBe('2026-12-22T23:00:00.000Z');
      expect(overnightOccs[0].occurrenceEnd).toBe('2026-12-23T01:00:00.000Z');
      expect(overnightOccs[2].occurrenceStart).toBe('2026-12-24T23:00:00.000Z');
      expect(overnightOccs[2].occurrenceEnd).toBe('2026-12-25T01:00:00.000Z');

      // Verify Vietnamese overnight formatting across midnight (23:00 VN -> 01:00 next day VN)
      const vnOvernight = formatReminderTimeRange(
        '2026-12-24T16:00:00.000Z',
        '2026-12-24T18:00:00.000Z',
        false,
        'Asia/Ho_Chi_Minh'
      );
      expect(vnOvernight).toBe('23:00 24/12/2026 → 01:00 25/12/2026');

      const allDayDaily: Event = {
        ...baseJlptEvent,
        startTime: '2026-12-22',
        endTime: '2026-12-23',
        isAllDay: true,
        recurrence: { frequency: 'DAILY', count: 3 }
      };
      const allDayOccs = generateEventOccurrences(allDayDaily);
      expect(allDayOccs).toHaveLength(3);
      expect(allDayOccs[0].occurrenceStart).toBe('2026-12-22');
      expect(allDayOccs[0].occurrenceEnd).toBe('2026-12-23');
      expect(allDayOccs[2].occurrenceStart).toBe('2026-12-24');
      expect(allDayOccs[2].occurrenceEnd).toBe('2026-12-25');
    });

    it('displays Day 3 occurrence time (24/12, 19:00-21:00) in both In-App notification and Discord DM (never Day 1)', async () => {
      const prisma = await getTestPrisma();
      const created = await prisma.event.create({
        data: {
          userId: DEFAULT_USER_ID,
          calendarId: 'cal-study',
          title: 'Ôn JLPT',
          description: 'Luyện đề N2',
          startTime: '2026-12-22T12:00:00.000Z',
          endTime: '2026-12-22T14:00:00.000Z',
          isAllDay: false,
          location: 'Nhà riêng',
          color: '#8b5cf6',
          category: 'Study',
          recurrence: { frequency: 'DAILY', count: 5 },
          reminderMinutes: [10]
        }
      });

      // Day 3 (2026-12-24 19:00 VN = 12:00Z) -> 10m reminder at 11:50Z
      const day3Now = new Date('2026-12-24T11:50:30.000Z');
      const summary = await checkAndDispatchReminders(day3Now);

      expect(summary.matched).toBe(1);
      expect(summary.inAppCreated).toBe(1);
      expect(summary.discord.sent).toBe(1);

      // Verify In-App notification shows Day 3 (24/12/2026) and NOT Day 1 (22/12/2026)
      const notifs = await prisma.notification.findMany({
        where: { eventId: created.id }
      });
      expect(notifs).toHaveLength(1);
      expect(notifs[0].message).toContain('19:00 – 21:00, 24/12/2026');
      expect(notifs[0].message).not.toContain('22/12/2026');

      // Verify Discord DM Embed field "Thời gian" shows Day 3 (24/12/2026) and NOT Day 1
      const msgCall = fetchMock.mock.calls.find(
        (c) => String(c[0]).endsWith('/messages')
      );
      expect(msgCall).toBeDefined();
      const payload = JSON.parse(String((msgCall![1] as RequestInit).body)) as {
        embeds: Array<{ fields: Array<{ name: string; value: string }> }>;
      };
      const timeField = payload.embeds[0].fields.find((f) => f.name === 'Thời gian');
      expect(timeField?.value).toBe('19:00 – 21:00, 24/12/2026');

      // Verify dedupeKey format is strictly preserved
      const expectedInAppKey = `IN_APP::${DEFAULT_USER_ID}::${created.id}::2026-12-24T12:00:00.000Z::10`;
      const expectedDiscordKey = `DISCORD::${DEFAULT_USER_ID}::${created.id}::2026-12-24T12:00:00.000Z::10`;
      expect(
        await prisma.sentReminder.findUnique({ where: { dedupeKey: expectedInAppKey } })
      ).not.toBeNull();
      expect(
        await prisma.sentReminder.findUnique({ where: { dedupeKey: expectedDiscordKey } })
      ).not.toBeNull();
    });

    it('dispatches reminder for materialized Day 4 (01/01/2027) created via POST /api/events with exact time and idempotent dedupeKey', async () => {
      const authHeader = createAuthHeader();
      const createRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-study',
          title: 'JLPT',
          startTime: '2026-12-29T02:00:00.000Z',
          endTime: '2026-12-29T03:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'DAILY', endDate: '2027-01-02' },
          reminderMinutes: [10]
        });
      expect(createRes.status).toBe(201);

      const prisma = await getTestPrisma();
      const day4Row = await prisma.event.findFirst({
        where: { title: 'JLPT', startTime: '2027-01-01T02:00:00.000Z' }
      });
      expect(day4Row).not.toBeNull();
      expect(day4Row?.recurrence).toBeNull();

      // Day 4: 2027-01-01 09:00-10:00 VN = 02:00Z-03:00Z -> 10m reminder at 01:50Z
      const day4Now = new Date('2027-01-01T01:50:30.000Z');
      const first = await checkAndDispatchReminders(day4Now);
      expect(first.matched).toBe(1);
      expect(first.inAppCreated).toBe(1);
      expect(first.discord.sent).toBe(1);

      const notifs = await prisma.notification.findMany({ where: { eventId: day4Row!.id } });
      expect(notifs).toHaveLength(1);
      expect(notifs[0].message).toContain('09:00 – 10:00, 01/01/2027');

      const expectedKey = `DISCORD::${DEFAULT_USER_ID}::${day4Row!.id}::2027-01-01T02:00:00.000Z::10`;
      expect(
        await prisma.sentReminder.findUnique({ where: { dedupeKey: expectedKey } })
      ).not.toBeNull();

      // Second check at same timestamp is idempotent (no duplicate)
      const second = await checkAndDispatchReminders(day4Now);
      expect(second.inAppCreated).toBe(0);
      expect(second.discord.sent).toBe(0);
    });
  });
});
