import { readDb } from '../data/storage';
import { CreateEventInput, Event, UpdateEventInput } from '../types/models';

export interface EventFilterParams {
  calendarId?: string;
  category?: string;
  search?: string;
}

export function normalizeEventTime(_value: string, _isAllDay: boolean): string {
  throw new Error('Chưa cài đặt chức năng');
}

export function validateTimeRange(
  _startTime: string,
  _endTime: string,
  _isAllDay: boolean
): void {
  throw new Error('Chưa cài đặt chức năng');
}

export function getAllEvents(_filters?: EventFilterParams): Event[] {
  const db = readDb();
  return db.events;
}

export function getEventById(_id: string): Event | undefined {
  throw new Error('Chưa cài đặt chức năng');
}

export function createEvent(_input: CreateEventInput): Event {
  throw new Error('Chưa cài đặt chức năng');
}

export function updateEvent(_id: string, _input: UpdateEventInput): Event | null {
  throw new Error('Chưa cài đặt chức năng');
}

export function deleteEvent(_id: string): boolean {
  throw new Error('Chưa cài đặt chức năng');
}
