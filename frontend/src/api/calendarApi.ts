import {
  AttendeeStatus,
  Calendar,
  CreateAttendeePayload,
  CreateCalendarPayload,
  CreateEventPayload,
  Event,
  EventAttendee,
  Notification,
  UpdateCalendarPayload,
  UpdateEventPayload
} from '../types/models';

const API_BASE_URL = 'http://localhost:4000/api';

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {})
    },
    ...options
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorBody.error ?? `HTTP Error ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const calendarApi = {
  // Chỉ giữ lại 2 hàm đọc dữ liệu để Xem lịch
  getCalendars: (): Promise<Calendar[]> => requestJson<Calendar[]>('/calendars'),
  getEvents: (): Promise<Event[]> => requestJson<Event[]>('/events'),

  // Các hàm chức năng khác để trống (skeleton) chờ cài đặt
  createCalendar: (_payload: CreateCalendarPayload): Promise<Calendar> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  updateCalendar: (_id: string, _payload: UpdateCalendarPayload): Promise<Calendar> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  deleteCalendar: (_id: string): Promise<void> => {
    throw new Error('Chưa cài đặt chức năng');
  },

  createEvent: (_payload: CreateEventPayload): Promise<Event> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  updateEvent: (_id: string, _payload: UpdateEventPayload): Promise<Event> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  deleteEvent: (_id: string): Promise<void> => {
    throw new Error('Chưa cài đặt chức năng');
  },

  getAttendees: (_eventId?: string): Promise<EventAttendee[]> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  addAttendee: (_payload: CreateAttendeePayload): Promise<EventAttendee> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  updateAttendeeStatus: (_id: string, _status: AttendeeStatus): Promise<EventAttendee> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  deleteAttendee: (_id: string): Promise<void> => {
    throw new Error('Chưa cài đặt chức năng');
  },

  getNotifications: (): Promise<Notification[]> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  createNotification: (_payload: {
    message: string;
    eventId: string;
  }): Promise<Notification> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  markNotificationRead: (_id: string, _isRead = true): Promise<Notification> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  markAllNotificationsRead: (): Promise<Notification[]> => {
    throw new Error('Chưa cài đặt chức năng');
  },
  deleteNotification: (_id: string): Promise<void> => {
    throw new Error('Chưa cài đặt chức năng');
  }
};
