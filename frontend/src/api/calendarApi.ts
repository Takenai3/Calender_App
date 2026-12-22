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

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000/api';

export const AUTH_TOKEN_KEY = 'calendar_auth_token';
export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Ignore storage write failures in restricted environments
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage removal failures in restricted environments
  }
}

export interface EventFilterParams {
  calendarId?: string;
  category?: string;
  search?: string;
}

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options?.headers) {
    const incoming = new Headers(options.headers);
    incoming.forEach((value, key) => {
      headers[key] = value;
    });
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  if (response.status === 401) {
    clearStoredToken();
    window.dispatchEvent(new window.Event(AUTH_UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorBody.error ?? `HTTP Error ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const MAX_BULK_DELETE_CHUNK_SIZE = 200;

export class BulkDeletePartialError extends Error {
  readonly deletedCount: number;
  readonly requestedCount: number;

  constructor(message: string, deletedCount: number, requestedCount: number) {
    super(message);
    this.name = 'BulkDeletePartialError';
    this.deletedCount = deletedCount;
    this.requestedCount = requestedCount;
  }
}

export const calendarApi = {
  getCalendars: (): Promise<Calendar[]> => requestJson<Calendar[]>('/calendars'),

  getEvents: (filters?: EventFilterParams): Promise<Event[]> => {
    const params = new URLSearchParams();
    if (filters?.calendarId) params.set('calendarId', filters.calendarId);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.search) params.set('search', filters.search);
    const query = params.toString();
    return requestJson<Event[]>(query ? `/events?${query}` : '/events');
  },

  createCalendar: (payload: CreateCalendarPayload): Promise<Calendar> =>
    requestJson<Calendar>('/calendars', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateCalendar: (id: string, payload: UpdateCalendarPayload): Promise<Calendar> =>
    requestJson<Calendar>(`/calendars/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteCalendar: (id: string): Promise<void> =>
    requestJson<void>(`/calendars/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  createEvent: (payload: CreateEventPayload): Promise<Event> =>
    requestJson<Event>('/events', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateEvent: (id: string, payload: UpdateEventPayload): Promise<Event> =>
    requestJson<Event>(`/events/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteEvent: (id: string): Promise<void> =>
    requestJson<void>(`/events/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  bulkDeleteEvents: async (
    ids: string[]
  ): Promise<{ deletedCount: number; requestedCount: number }> => {
    const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { deletedCount: 0, requestedCount: 0 };
    }

    let totalDeleted = 0;
    let totalRequested = 0;

    for (let i = 0; i < uniqueIds.length; i += MAX_BULK_DELETE_CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + MAX_BULK_DELETE_CHUNK_SIZE);
      try {
        const res = await requestJson<{ deletedCount: number; requestedCount: number }>(
          '/events/bulk-delete',
          {
            method: 'POST',
            body: JSON.stringify({ ids: chunk })
          }
        );
        totalDeleted += res.deletedCount;
        totalRequested += res.requestedCount;
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Lỗi không xác định';
        if (totalDeleted > 0) {
          throw new BulkDeletePartialError(
            `Đã xóa thành công ${totalDeleted}/${uniqueIds.length} sự kiện nhưng xảy ra lỗi ở phần còn lại: ${reason}`,
            totalDeleted,
            uniqueIds.length
          );
        }
        throw err;
      }
    }

    return {
      deletedCount: totalDeleted,
      requestedCount: totalRequested
    };
  },

  getAttendees: (eventId?: string): Promise<EventAttendee[]> => {
    const query = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return requestJson<EventAttendee[]>(`/attendees${query}`);
  },

  addAttendee: (payload: CreateAttendeePayload): Promise<EventAttendee> =>
    requestJson<EventAttendee>('/attendees', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateAttendeeStatus: (id: string, status: AttendeeStatus): Promise<EventAttendee> =>
    requestJson<EventAttendee>(`/attendees/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),

  deleteAttendee: (id: string): Promise<void> =>
    requestJson<void>(`/attendees/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  getNotifications: (): Promise<Notification[]> =>
    requestJson<Notification[]>('/notifications'),

  createNotification: (payload: {
    message: string;
    eventId: string;
  }): Promise<Notification> =>
    requestJson<Notification>('/notifications', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  markNotificationRead: (id: string, isRead = true): Promise<Notification> =>
    requestJson<Notification>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ isRead })
    }),

  markAllNotificationsRead: (): Promise<Notification[]> =>
    requestJson<Notification[]>('/notifications/read-all', {
      method: 'PATCH'
    }),

  deleteNotification: (id: string): Promise<void> =>
    requestJson<void>(`/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    })
};
