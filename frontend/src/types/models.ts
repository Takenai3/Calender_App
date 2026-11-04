export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  endDate?: string;
  count?: number;
}

export interface Calendar {
  id: string;
  name: string;
  description: string;
  color: string;
  isDefault: boolean;
  isVisible: boolean;
}

export interface Event {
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
  recurrence: RecurrenceRule | null;
  reminderMinutes: number[];
  updatedAt: string;
}

export type AttendeeStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';

export interface EventAttendee {
  id: string;
  eventId: string;
  email: string;
  status: AttendeeStatus;
}

export type NotificationType = 'REMINDER';

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  eventId: string;
  isRead: boolean;
  createdAt: string;
}

export interface CreateCalendarPayload {
  name: string;
  description?: string;
  color?: string;
  isDefault?: boolean;
  isVisible?: boolean;
}

export type UpdateCalendarPayload = Partial<CreateCalendarPayload>;

export interface CreateEventPayload {
  calendarId: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  isAllDay?: boolean;
  location?: string;
  color?: string;
  category?: string;
  recurrence?: RecurrenceRule | null;
  reminderMinutes?: number[];
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export interface CreateAttendeePayload {
  eventId: string;
  email: string;
  status?: AttendeeStatus;
}

export interface CalendarDisplayEvent {
  id: string;
  sourceEventId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  backgroundColor: string;
  borderColor: string;
  extendedProps: {
    originalEvent: Event;
    isRecurringInstance: boolean;
  };
}
