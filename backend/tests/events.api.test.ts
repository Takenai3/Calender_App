import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createAuthHeader,
  disconnectTestDb,
  getTestPrisma,
  resetAndSeedTestDb
} from './testDb';
import request from 'supertest';
import app from '../src/app';
import { DEFAULT_USER_ID } from '../src/constants/defaultUser';
import { Calendar, Event, EventAttendee, Notification } from '../src/types/models';

describe('Backend CRUD API Tests (Events, Calendars, Attendees, Notifications)', () => {
  let authHeader: { Authorization: string };

  beforeEach(async () => {
    await resetAndSeedTestDb();
    authHeader = createAuthHeader();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  describe('GET /api/events', () => {
    it('should return all seeded events for the authenticated demo user', async () => {
      const res = await request(app).get('/api/events').set(authHeader);
      expect(res.status).toBe(200);
      const events = res.body as Event[];
      expect(Array.isArray(events)).toBe(true);
      expect(events.length).toBeGreaterThanOrEqual(5);
      expect(events[0]).toHaveProperty('id');
      expect(events[0]).toHaveProperty('title');
      expect(events[0]).toHaveProperty('calendarId');
    });

    it('should filter events by calendarId and search keyword', async () => {
      const byCalRes = await request(app)
        .get('/api/events?calendarId=cal-work')
        .set(authHeader);
      expect(byCalRes.status).toBe(200);
      const workEvents = byCalRes.body as Event[];
      expect(workEvents.length).toBeGreaterThan(0);
      expect(workEvents.every((e) => e.calendarId === 'cal-work')).toBe(true);

      const searchRes = await request(app)
        .get('/api/events?search=Sprint')
        .set(authHeader);
      expect(searchRes.status).toBe(200);
      const matched = searchRes.body as Event[];
      expect(matched.length).toBe(1);
      expect(matched[0].title).toContain('Sprint');
    });
  });

  describe('GET /api/events/:id', () => {
    it('should return a single event by ID', async () => {
      const res = await request(app).get('/api/events/evt-1').set(authHeader);
      expect(res.status).toBe(200);
      const event = res.body as Event;
      expect(event.id).toBe('evt-1');
      expect(event.title).toBe('Họp Sprint Planning đầu tuần');
    });

    it('should return 404 when event does not exist', async () => {
      const res = await request(app).get('/api/events/evt-non-existent').set(authHeader);
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/events', () => {
    it('should create a timed event with strict ISO timestamp format', async () => {
      const payload = {
        calendarId: 'cal-work',
        title: 'Demo sản phẩm cuối tuần',
        description: 'Trình bày tính năng lịch biểu với khách hàng',
        startTime: '2026-11-10T09:00:00.000Z',
        endTime: '2026-11-10T10:30:00.000Z',
        isAllDay: false,
        location: 'Phòng họp VIP',
        color: '#3b82f6',
        category: 'Meeting',
        recurrence: {
          frequency: 'WEEKLY',
          count: 4
        },
        reminderMinutes: [10, 30]
      };

      const res = await request(app).post('/api/events').set(authHeader).send(payload);
      expect(res.status).toBe(201);
      const created = res.body as Event & { createdCount?: number };
      expect(created.id).toMatch(/^evt-/);
      expect(created.title).toBe(payload.title);
      expect(created.isAllDay).toBe(false);
      expect(created.startTime).toBe('2026-11-10T09:00:00.000Z');
      expect(created.endTime).toBe('2026-11-10T10:30:00.000Z');
      expect(created.recurrence).toBeNull();
      expect(created.createdCount).toBe(4);
      expect(created.reminderMinutes).toEqual([10, 30]);

      const prisma = await getTestPrisma();
      const weeklyRows = await prisma.event.findMany({
        where: { title: payload.title },
        orderBy: { startTime: 'asc' }
      });
      expect(weeklyRows).toHaveLength(4);
      expect(weeklyRows.every((r) => r.recurrence === null)).toBe(true);
      expect(weeklyRows[3].startTime).toBe('2026-12-01T09:00:00.000Z');
      expect(weeklyRows[3].endTime).toBe('2026-12-01T10:30:00.000Z');
    });

    it('should create an all-day event and store dates as YYYY-MM-DD', async () => {
      const payload = {
        calendarId: 'cal-personal',
        title: 'Du lịch Đà Lạt',
        description: 'Chuyến đi nghỉ dưỡng cùng gia đình',
        startTime: '2026-11-20',
        endTime: '2026-11-22',
        isAllDay: true,
        location: 'Đà Lạt',
        color: '#10b981',
        category: 'Personal',
        recurrence: null,
        reminderMinutes: [1440]
      };

      const res = await request(app).post('/api/events').set(authHeader).send(payload);
      expect(res.status).toBe(201);
      const created = res.body as Event;
      expect(created.isAllDay).toBe(true);
      expect(created.startTime).toBe('2026-11-20');
      expect(created.endTime).toBe('2026-11-22');
    });

    it('should return 400 if title is missing or endTime is before startTime', async () => {
      const missingTitleRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: '   ',
          startTime: '2026-11-10T09:00:00.000Z',
          endTime: '2026-11-10T10:00:00.000Z'
        });
      expect(missingTitleRes.status).toBe(400);

      const invalidRangeRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: 'Sự kiện lỗi thời gian',
          startTime: '2026-11-10T12:00:00.000Z',
          endTime: '2026-11-10T10:00:00.000Z',
          isAllDay: false
        });
      expect(invalidRangeRes.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id', () => {
    it('should update an existing event', async () => {
      const res = await request(app).put('/api/events/evt-2').set(authHeader).send({
        title: 'Review Thiết kế Kiến trúc (Đã cập nhật)',
        location: 'Phòng họp Online Zoom',
        reminderMinutes: [5, 15, 60]
      });

      expect(res.status).toBe(200);
      const updated = res.body as Event;
      expect(updated.id).toBe('evt-2');
      expect(updated.title).toBe('Review Thiết kế Kiến trúc (Đã cập nhật)');
      expect(updated.location).toBe('Phòng họp Online Zoom');
      expect(updated.reminderMinutes).toEqual([5, 15, 60]);
    });

    it('should return 404 when updating non-existent event', async () => {
      const res = await request(app).put('/api/events/evt-unknown').set(authHeader).send({
        title: 'Không tồn tại'
      });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('should delete an event and cascade delete its attendees, notifications, and sent reminders in PostgreSQL', async () => {
      const prisma = await getTestPrisma();
      await prisma.sentReminder.create({
        data: {
          userId: DEFAULT_USER_ID,
          eventId: 'evt-1',
          channel: 'IN_APP',
          dedupeKey: 'IN_APP::user-demo::evt-1::2026-11-04T02:00:00.000Z::10'
        }
      });

      const delRes = await request(app).delete('/api/events/evt-1').set(authHeader);
      expect(delRes.status).toBe(204);

      const getRes = await request(app).get('/api/events/evt-1').set(authHeader);
      expect(getRes.status).toBe(404);

      const attendeesRes = await request(app)
        .get('/api/attendees?eventId=evt-1')
        .set(authHeader);
      const attendees = attendeesRes.body as EventAttendee[];
      expect(attendees.length).toBe(0);

      const remainingSentReminders = await prisma.sentReminder.findMany({
        where: { eventId: 'evt-1' }
      });
      expect(remainingSentReminders.length).toBe(0);
    });

    it('should return 404 when deleting non-existent event', async () => {
      const res = await request(app).delete('/api/events/evt-does-not-exist').set(authHeader);
      expect(res.status).toBe(404);
    });
  });

  describe('Calendars, Attendees & Notifications CRUD', () => {
    it('should create and toggle visibility of a calendar', async () => {
      const createRes = await request(app).post('/api/calendars').set(authHeader).send({
        name: 'Lịch Thể Thao',
        description: 'Lịch tập gym và chạy bộ',
        color: '#f59e0b'
      });
      expect(createRes.status).toBe(201);
      const calendar = createRes.body as Calendar;
      expect(calendar.name).toBe('Lịch Thể Thao');
      expect(calendar.isVisible).toBe(true);

      const updateRes = await request(app)
        .put(`/api/calendars/${calendar.id}`)
        .set(authHeader)
        .send({ isVisible: false });
      expect(updateRes.status).toBe(200);
      expect((updateRes.body as Calendar).isVisible).toBe(false);
    });

    it('should cascade delete events, attendees, notifications, and sent reminders when deleting a calendar', async () => {
      const prisma = await getTestPrisma();
      await prisma.sentReminder.create({
        data: {
          userId: DEFAULT_USER_ID,
          eventId: 'evt-5',
          channel: 'DISCORD',
          dedupeKey: 'DISCORD::user-demo::evt-5::2026-11-07T01:30:00.000Z::30'
        }
      });

      const delRes = await request(app).delete('/api/calendars/cal-study').set(authHeader);
      expect(delRes.status).toBe(204);

      const remainingEvents = await prisma.event.findMany({
        where: { calendarId: 'cal-study' }
      });
      const remainingNotifs = await prisma.notification.findMany({
        where: { eventId: 'evt-5' }
      });
      const remainingReminders = await prisma.sentReminder.findMany({
        where: { eventId: 'evt-5' }
      });

      expect(remainingEvents.length).toBe(0);
      expect(remainingNotifs.length).toBe(0);
      expect(remainingReminders.length).toBe(0);
    });

    it('should add and update status of an event attendee', async () => {
      const createRes = await request(app).post('/api/attendees').set(authHeader).send({
        eventId: 'evt-2',
        email: 'qa.engineer@localhost.local'
      });
      expect(createRes.status).toBe(201);
      const attendee = createRes.body as EventAttendee;
      expect(attendee.status).toBe('PENDING');

      const patchRes = await request(app)
        .patch(`/api/attendees/${attendee.id}`)
        .set(authHeader)
        .send({ status: 'ACCEPTED' });
      expect(patchRes.status).toBe(200);
      expect((patchRes.body as EventAttendee).status).toBe('ACCEPTED');
    });

    it('should list and mark notifications as read', async () => {
      const listRes = await request(app).get('/api/notifications').set(authHeader);
      expect(listRes.status).toBe(200);
      const notifications = listRes.body as Notification[];
      expect(notifications.length).toBeGreaterThan(0);

      const readAllRes = await request(app)
        .patch('/api/notifications/read-all')
        .set(authHeader);
      expect(readAllRes.status).toBe(200);
      const updatedList = readAllRes.body as Notification[];
      expect(updatedList.every((n) => n.isRead)).toBe(true);
    });
  });

  describe('Materialized Recurring Occurrences (Independent DB Rows)', () => {
    it('materializes DAILY 2026-12-29 -> 2027-01-02 (09:00-10:00 VN) into 5 independent rows with recurrence: null, supporting independent edit and delete', async () => {
      // 09:00-10:00 VN (UTC+7) = 02:00Z-03:00Z
      const createRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-study',
          title: 'JLPT Materialized',
          startTime: '2026-12-29T02:00:00.000Z',
          endTime: '2026-12-29T03:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'DAILY', endDate: '2027-01-02' },
          reminderMinutes: [10]
        });

      expect(createRes.status).toBe(201);
      expect((createRes.body as Event & { createdCount?: number }).createdCount).toBe(5);

      const listRes = await request(app)
        .get('/api/events?search=JLPT%20Materialized')
        .set(authHeader);
      expect(listRes.status).toBe(200);
      const rows = listRes.body as Event[];
      expect(rows).toHaveLength(5);

      const expectedDates = [
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02'
      ];
      expectedDates.forEach((day, idx) => {
        expect(rows[idx].recurrence).toBeNull();
        expect(rows[idx].startTime).toBe(`${day}T02:00:00.000Z`);
        expect(rows[idx].endTime).toBe(`${day}T03:00:00.000Z`);
      });

      // Edit ONLY 2027-01-01 endTime -> other 4 days remain untouched
      const jan1 = rows[3];
      const editRes = await request(app)
        .put(`/api/events/${jan1.id}`)
        .set(authHeader)
        .send({ endTime: '2027-01-01T04:30:00.000Z' });
      expect(editRes.status).toBe(200);

      const afterEdit = (
        await request(app).get('/api/events?search=JLPT%20Materialized').set(authHeader)
      ).body as Event[];
      expect(afterEdit[3].endTime).toBe('2027-01-01T04:30:00.000Z');
      expect(afterEdit[0].endTime).toBe('2026-12-29T03:00:00.000Z');
      expect(afterEdit[1].endTime).toBe('2026-12-30T03:00:00.000Z');
      expect(afterEdit[2].endTime).toBe('2026-12-31T03:00:00.000Z');
      expect(afterEdit[4].endTime).toBe('2027-01-02T03:00:00.000Z');

      // Delete ONLY 2027-01-01 -> 4 rows remain
      const delRes = await request(app).delete(`/api/events/${jan1.id}`).set(authHeader);
      expect(delRes.status).toBe(204);

      const afterDelete = (
        await request(app).get('/api/events?search=JLPT%20Materialized').set(authHeader)
      ).body as Event[];
      expect(afterDelete).toHaveLength(4);
      expect(afterDelete.some((e) => e.startTime.startsWith('2027-01-01'))).toBe(false);
    });

    it('materializes all-day DAILY (5 days, preserving daySpan) and overnight (23:00 -> 01:00) DAILY accurately', async () => {
      const allDayRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-personal',
          title: 'AllDay Materialized',
          startTime: '2026-12-29',
          endTime: '2026-12-30',
          isAllDay: true,
          recurrence: { frequency: 'DAILY', count: 5 }
        });
      expect(allDayRes.status).toBe(201);
      expect((allDayRes.body as Event & { createdCount?: number }).createdCount).toBe(5);

      const allDayRows = (
        await request(app).get('/api/events?search=AllDay%20Materialized').set(authHeader)
      ).body as Event[];
      expect(allDayRows).toHaveLength(5);
      expect(allDayRows[0].startTime).toBe('2026-12-29');
      expect(allDayRows[0].endTime).toBe('2026-12-30');
      expect(allDayRows[4].startTime).toBe('2027-01-02');
      expect(allDayRows[4].endTime).toBe('2027-01-03');

      const overnightRes = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: 'Overnight Materialized',
          startTime: '2026-12-29T23:00:00.000Z',
          endTime: '2026-12-30T01:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'DAILY', count: 3 }
        });
      expect(overnightRes.status).toBe(201);

      const overnightRows = (
        await request(app).get('/api/events?search=Overnight%20Materialized').set(authHeader)
      ).body as Event[];
      expect(overnightRows).toHaveLength(3);
      expect(overnightRows[0].startTime).toBe('2026-12-29T23:00:00.000Z');
      expect(overnightRows[0].endTime).toBe('2026-12-30T01:00:00.000Z');
      expect(overnightRows[2].startTime).toBe('2026-12-31T23:00:00.000Z');
      expect(overnightRows[2].endTime).toBe('2027-01-01T01:00:00.000Z');
    });

    it('enforces safety caps for unbounded DAILY (30), unbounded MONTHLY (12), and count > 90 (capped at 90)', async () => {
      const unboundedDaily = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: 'Cap Unbounded Daily',
          startTime: '2026-12-01T02:00:00.000Z',
          endTime: '2026-12-01T03:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'DAILY' }
        });
      expect(unboundedDaily.status).toBe(201);
      expect((unboundedDaily.body as Event & { createdCount?: number }).createdCount).toBe(30);

      const unboundedMonthly = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: 'Cap Unbounded Monthly',
          startTime: '2026-12-01T02:00:00.000Z',
          endTime: '2026-12-01T03:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'MONTHLY' }
        });
      expect(unboundedMonthly.status).toBe(201);
      expect((unboundedMonthly.body as Event & { createdCount?: number }).createdCount).toBe(12);

      const overCapCount = await request(app)
        .post('/api/events')
        .set(authHeader)
        .send({
          calendarId: 'cal-work',
          title: 'Cap Over 90',
          startTime: '2026-12-01T02:00:00.000Z',
          endTime: '2026-12-01T03:00:00.000Z',
          isAllDay: false,
          recurrence: { frequency: 'DAILY', count: 150 }
        });
      expect(overCapCount.status).toBe(201);
      expect((overCapCount.body as Event & { createdCount?: number }).createdCount).toBe(90);
    });
  });
});
