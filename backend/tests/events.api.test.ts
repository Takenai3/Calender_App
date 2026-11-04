import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app';
import { resetDbFilePath, setDbFilePath } from '../src/data/storage';
import { Calendar, Event, EventAttendee, Notification } from '../src/types/models';

const ORIGINAL_DB_PATH = path.join(__dirname, '../src/data/db.json');
const TEMP_DB_PATH = path.join(__dirname, '../src/data/db.test.tmp.json');

describe('Backend CRUD API Tests (Events, Calendars, Attendees, Notifications)', () => {
  beforeEach(() => {
    fs.copyFileSync(ORIGINAL_DB_PATH, TEMP_DB_PATH);
    setDbFilePath(TEMP_DB_PATH);
  });

  afterEach(() => {
    resetDbFilePath();
    if (fs.existsSync(TEMP_DB_PATH)) {
      fs.unlinkSync(TEMP_DB_PATH);
    }
  });

  describe('GET /api/events', () => {
    it('should return all seeded events with full access (no auth required)', async () => {
      const res = await request(app).get('/api/events');
      expect(res.status).toBe(200);
      const events = res.body as Event[];
      expect(Array.isArray(events)).toBe(true);
      expect(events.length).toBeGreaterThanOrEqual(5);
      expect(events[0]).toHaveProperty('id');
      expect(events[0]).toHaveProperty('title');
      expect(events[0]).toHaveProperty('calendarId');
    });

    it('should filter events by calendarId and search keyword', async () => {
      const byCalRes = await request(app).get('/api/events?calendarId=cal-work');
      expect(byCalRes.status).toBe(200);
      const workEvents = byCalRes.body as Event[];
      expect(workEvents.length).toBeGreaterThan(0);
      expect(workEvents.every((e) => e.calendarId === 'cal-work')).toBe(true);

      const searchRes = await request(app).get('/api/events?search=Sprint');
      expect(searchRes.status).toBe(200);
      const matched = searchRes.body as Event[];
      expect(matched.length).toBe(1);
      expect(matched[0].title).toContain('Sprint');
    });
  });

  describe('GET /api/events/:id', () => {
    it('should return a single event by ID', async () => {
      const res = await request(app).get('/api/events/evt-1');
      expect(res.status).toBe(200);
      const event = res.body as Event;
      expect(event.id).toBe('evt-1');
      expect(event.title).toBe('Họp Sprint Planning đầu tuần');
    });

    it('should return 404 when event does not exist', async () => {
      const res = await request(app).get('/api/events/evt-non-existent');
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

      const res = await request(app).post('/api/events').send(payload);
      expect(res.status).toBe(201);
      const created = res.body as Event;
      expect(created.id).toMatch(/^evt-/);
      expect(created.title).toBe(payload.title);
      expect(created.isAllDay).toBe(false);
      expect(created.startTime).toBe('2026-11-10T09:00:00.000Z');
      expect(created.endTime).toBe('2026-11-10T10:30:00.000Z');
      expect(created.recurrence).toEqual({ frequency: 'WEEKLY', count: 4 });
      expect(created.reminderMinutes).toEqual([10, 30]);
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

      const res = await request(app).post('/api/events').send(payload);
      expect(res.status).toBe(201);
      const created = res.body as Event;
      expect(created.isAllDay).toBe(true);
      expect(created.startTime).toBe('2026-11-20');
      expect(created.endTime).toBe('2026-11-22');
    });

    it('should return 400 if title is missing or endTime is before startTime', async () => {
      const missingTitleRes = await request(app).post('/api/events').send({
        calendarId: 'cal-work',
        title: '   ',
        startTime: '2026-11-10T09:00:00.000Z',
        endTime: '2026-11-10T10:00:00.000Z'
      });
      expect(missingTitleRes.status).toBe(400);

      const invalidRangeRes = await request(app).post('/api/events').send({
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
      const res = await request(app).put('/api/events/evt-2').send({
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
      const res = await request(app).put('/api/events/evt-unknown').send({
        title: 'Không tồn tại'
      });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('should delete an event and cascade delete its attendees and notifications', async () => {
      const delRes = await request(app).delete('/api/events/evt-1');
      expect(delRes.status).toBe(204);

      const getRes = await request(app).get('/api/events/evt-1');
      expect(getRes.status).toBe(404);

      const attendeesRes = await request(app).get('/api/attendees?eventId=evt-1');
      const attendees = attendeesRes.body as EventAttendee[];
      expect(attendees.length).toBe(0);
    });

    it('should return 404 when deleting non-existent event', async () => {
      const res = await request(app).delete('/api/events/evt-does-not-exist');
      expect(res.status).toBe(404);
    });
  });

  describe('Calendars, Attendees & Notifications CRUD', () => {
    it('should create and toggle visibility of a calendar', async () => {
      const createRes = await request(app).post('/api/calendars').send({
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
        .send({ isVisible: false });
      expect(updateRes.status).toBe(200);
      expect((updateRes.body as Calendar).isVisible).toBe(false);
    });

    it('should add and update status of an event attendee', async () => {
      const createRes = await request(app).post('/api/attendees').send({
        eventId: 'evt-2',
        email: 'qa.engineer@localhost.local'
      });
      expect(createRes.status).toBe(201);
      const attendee = createRes.body as EventAttendee;
      expect(attendee.status).toBe('PENDING');

      const patchRes = await request(app)
        .patch(`/api/attendees/${attendee.id}`)
        .send({ status: 'ACCEPTED' });
      expect(patchRes.status).toBe(200);
      expect((patchRes.body as EventAttendee).status).toBe('ACCEPTED');
    });

    it('should list and mark notifications as read', async () => {
      const listRes = await request(app).get('/api/notifications');
      expect(listRes.status).toBe(200);
      const notifications = listRes.body as Notification[];
      expect(notifications.length).toBeGreaterThan(0);

      const readAllRes = await request(app).patch('/api/notifications/read-all');
      expect(readAllRes.status).toBe(200);
      const updatedList = readAllRes.body as Notification[];
      expect(updatedList.every((n) => n.isRead)).toBe(true);
    });
  });
});
