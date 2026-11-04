import { CalendarDisplayEvent, Event } from '../types/models';

export function formatDateOnly(_input: Date | string): string {
  throw new Error('Chưa cài đặt chức năng');
}

export function formatToIsoUtc(_input: Date | string): string {
  throw new Error('Chưa cài đặt chức năng');
}

export function toFormInputValue(_value: string, _isAllDay: boolean): string {
  throw new Error('Chưa cài đặt chức năng');
}

export function fromFormInputValue(_value: string, _isAllDay: boolean): string {
  throw new Error('Chưa cài đặt chức năng');
}

export function calculateEventDurationMinutes(
  _startTime: string,
  _endTime: string,
  _isAllDay: boolean
): number {
  throw new Error('Chưa cài đặt chức năng');
}

export function expandRecurringEvent(
  _event: Event,
  _maxOccurrences = 52
): CalendarDisplayEvent[] {
  throw new Error('Chưa cài đặt chức năng');
}

export interface EventFilterOptions {
  visibleCalendarIds?: Set<string>;
  searchQuery?: string;
  category?: string;
}

export function filterEvents(
  _events: Event[],
  _options: EventFilterOptions
): Event[] {
  throw new Error('Chưa cài đặt chức năng');
}

export interface DueReminderItem {
  event: Event;
  reminderMinute: number;
  minutesUntilStart: number;
  message: string;
}

export function getDueReminders(
  _events: Event[],
  _now: Date,
  _toleranceMinutes = 1
): DueReminderItem[] {
  throw new Error('Chưa cài đặt chức năng');
}
