import { Prisma, PrismaClient } from '@prisma/client';
import bcryptjs from 'bcryptjs';
import { loadEnv } from '../src/utils/env';
import {
  DEFAULT_USER_EMAIL,
  DEFAULT_USER_ID,
  DEFAULT_USER_NAME
} from '../src/constants/defaultUser';

const DEMO_USER_PASSWORD = 'demo123456';
let cachedDemoPasswordHash: string | null = null;

async function getDemoPasswordHash(): Promise<string> {
  if (!cachedDemoPasswordHash) {
    cachedDemoPasswordHash = await bcryptjs.hash(DEMO_USER_PASSWORD, 10);
  }
  return cachedDemoPasswordHash;
}

const SEED_CALENDARS = [
  {
    id: 'cal-work',
    name: 'Lịch Công việc',
    description: 'Các cuộc họp, deadline và công việc hàng ngày tại công ty',
    color: '#3b82f6',
    isDefault: true,
    isVisible: true
  },
  {
    id: 'cal-personal',
    name: 'Lịch Cá nhân',
    description: 'Sinh hoạt cá nhân, thể thao, gia đình và giải trí',
    color: '#10b981',
    isDefault: false,
    isVisible: true
  },
  {
    id: 'cal-study',
    name: 'Học tập & Dự án',
    description: 'Lịch học, nghiên cứu và các mốc đồ án môn học',
    color: '#8b5cf6',
    isDefault: false,
    isVisible: true
  }
];

const SEED_EVENTS: Array<{
  id: string;
  calendarId: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
  location: string;
  color: string;
  category: string;
  recurrence: Prisma.InputJsonValue | typeof Prisma.JsonNull;
  reminderMinutes: number[];
  updatedAt: Date;
}> = [
  {
    id: 'evt-1',
    calendarId: 'cal-work',
    title: 'Họp Sprint Planning đầu tuần',
    description:
      'Thảo luận mục tiêu sprint và phân chia task cho các thành viên trong nhóm.',
    startTime: '2026-11-04T02:00:00.000Z',
    endTime: '2026-11-04T03:30:00.000Z',
    isAllDay: false,
    location: 'Phòng họp A2 / Google Meet',
    color: '#3b82f6',
    category: 'Meeting',
    recurrence: {
      frequency: 'WEEKLY',
      count: 8
    },
    reminderMinutes: [10, 30],
    updatedAt: new Date('2026-11-04T00:00:00.000Z')
  },
  {
    id: 'evt-2',
    calendarId: 'cal-work',
    title: 'Review Thiết kế Kiến trúc Fullstack',
    description: 'Kiểm tra cấu trúc API Backend và tích hợp FullCalendar ở Frontend.',
    startTime: '2026-11-05T07:00:00.000Z',
    endTime: '2026-11-05T08:30:00.000Z',
    isAllDay: false,
    location: 'Phòng Lab 302',
    color: '#2563eb',
    category: 'Work',
    recurrence: Prisma.JsonNull,
    reminderMinutes: [15, 60],
    updatedAt: new Date('2026-11-04T00:00:00.000Z')
  },
  {
    id: 'evt-3',
    calendarId: 'cal-personal',
    title: 'Ngày bảo dưỡng sức khỏe & Đọc sách',
    description:
      'Dành cả ngày nghỉ ngơi, đọc sách chuyên ngành và dọn dẹp không gian sống.',
    startTime: '2026-11-06',
    endTime: '2026-11-06',
    isAllDay: true,
    location: 'Nhà riêng',
    color: '#10b981',
    category: 'Personal',
    recurrence: Prisma.JsonNull,
    reminderMinutes: [1440],
    updatedAt: new Date('2026-11-04T00:00:00.000Z')
  },
  {
    id: 'evt-4',
    calendarId: 'cal-personal',
    title: 'Chạy bộ & Tập thể dục buổi chiều',
    description: 'Rèn luyện thể lực 45 phút mỗi ngày tại công viên.',
    startTime: '2026-11-04T10:30:00.000Z',
    endTime: '2026-11-04T11:30:00.000Z',
    isAllDay: false,
    location: 'Công viên trung tâm',
    color: '#059669',
    category: 'Health',
    recurrence: {
      frequency: 'DAILY',
      endDate: '2026-11-15'
    },
    reminderMinutes: [10],
    updatedAt: new Date('2026-11-04T00:00:00.000Z')
  },
  {
    id: 'evt-5',
    calendarId: 'cal-study',
    title: 'Nộp & Báo cáo tiến độ Đồ án Công nghệ Web',
    description:
      'Hoàn thiện bộ khung dự án Website Theo Dõi Lịch và Sự Kiện kèm Unit Test.',
    startTime: '2026-11-07T01:30:00.000Z',
    endTime: '2026-11-07T04:00:00.000Z',
    isAllDay: false,
    location: 'Giảng đường B1',
    color: '#8b5cf6',
    category: 'Study',
    recurrence: Prisma.JsonNull,
    reminderMinutes: [30, 1440],
    updatedAt: new Date('2026-11-04T00:00:00.000Z')
  }
];

const SEED_ATTENDEES: Array<{
  id: string;
  eventId: string;
  email: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
}> = [
  {
    id: 'att-1',
    eventId: 'evt-1',
    email: 'developer.fe@localhost.local',
    status: 'ACCEPTED'
  },
  {
    id: 'att-2',
    eventId: 'evt-1',
    email: 'developer.be@localhost.local',
    status: 'ACCEPTED'
  },
  {
    id: 'att-3',
    eventId: 'evt-2',
    email: 'techlead@localhost.local',
    status: 'PENDING'
  }
];

const SEED_NOTIFICATIONS = [
  {
    id: 'notif-1',
    type: 'REMINDER' as const,
    message: 'Nhắc lịch: Họp Sprint Planning đầu tuần sẽ diễn ra sau 10 phút',
    eventId: 'evt-1',
    isRead: false,
    createdAt: new Date('2026-11-04T01:50:00.000Z')
  },
  {
    id: 'notif-2',
    type: 'REMINDER' as const,
    message:
      'Nhắc lịch: Nộp & Báo cáo tiến độ Đồ án Công nghệ Web vào ngày 07/11/2026',
    eventId: 'evt-5',
    isRead: false,
    createdAt: new Date('2026-11-04T02:00:00.000Z')
  }
];

export async function seedDatabase(client: PrismaClient): Promise<void> {
  const demoPasswordHash = await getDemoPasswordHash();

  await client.user.upsert({
    where: { id: DEFAULT_USER_ID },
    update: {
      email: DEFAULT_USER_EMAIL,
      passwordHash: demoPasswordHash,
      displayName: DEFAULT_USER_NAME
    },
    create: {
      id: DEFAULT_USER_ID,
      email: DEFAULT_USER_EMAIL,
      passwordHash: demoPasswordHash,
      displayName: DEFAULT_USER_NAME
    }
  });

  for (const cal of SEED_CALENDARS) {
    await client.calendar.upsert({
      where: { id: cal.id },
      update: {
        userId: DEFAULT_USER_ID,
        name: cal.name,
        description: cal.description,
        color: cal.color,
        isDefault: cal.isDefault,
        isVisible: cal.isVisible
      },
      create: {
        ...cal,
        userId: DEFAULT_USER_ID
      }
    });
  }

  for (const evt of SEED_EVENTS) {
    await client.event.upsert({
      where: { id: evt.id },
      update: {
        userId: DEFAULT_USER_ID,
        calendarId: evt.calendarId,
        title: evt.title,
        description: evt.description,
        startTime: evt.startTime,
        endTime: evt.endTime,
        isAllDay: evt.isAllDay,
        location: evt.location,
        color: evt.color,
        category: evt.category,
        recurrence: evt.recurrence,
        reminderMinutes: evt.reminderMinutes,
        updatedAt: evt.updatedAt
      },
      create: {
        ...evt,
        userId: DEFAULT_USER_ID
      }
    });
  }

  for (const att of SEED_ATTENDEES) {
    await client.eventAttendee.upsert({
      where: { id: att.id },
      update: {
        eventId: att.eventId,
        email: att.email,
        status: att.status
      },
      create: att
    });
  }

  for (const notif of SEED_NOTIFICATIONS) {
    await client.notification.upsert({
      where: { id: notif.id },
      update: {
        userId: DEFAULT_USER_ID,
        eventId: notif.eventId,
        type: notif.type,
        message: notif.message,
        isRead: notif.isRead,
        createdAt: notif.createdAt
      },
      create: {
        ...notif,
        userId: DEFAULT_USER_ID
      }
    });
  }
}

if (require.main === module) {
  loadEnv();
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then(() => {
      console.log('[Seed] Seeded PostgreSQL database successfully.');
    })
    .catch((err: unknown) => {
      console.error('[Seed] Failed to seed database:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
