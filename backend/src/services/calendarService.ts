import { readDb } from '../data/storage';
import { Calendar, CreateCalendarInput, UpdateCalendarInput } from '../types/models';

export function getAllCalendars(): Calendar[] {
  const db = readDb();
  return db.calendars;
}

export function getCalendarById(_id: string): Calendar | undefined {
  throw new Error('Chưa cài đặt chức năng');
}

export function createCalendar(_input: CreateCalendarInput): Calendar {
  throw new Error('Chưa cài đặt chức năng');
}

export function updateCalendar(_id: string, _input: UpdateCalendarInput): Calendar | null {
  throw new Error('Chưa cài đặt chức năng');
}

export function deleteCalendar(_id: string): boolean {
  throw new Error('Chưa cài đặt chức năng');
}
