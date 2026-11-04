import { AttendeeStatus, CreateAttendeeInput, EventAttendee } from '../types/models';

export function getAttendees(_eventId?: string): EventAttendee[] {
  throw new Error('Chưa cài đặt chức năng');
}

export function createAttendee(_input: CreateAttendeeInput): EventAttendee {
  throw new Error('Chưa cài đặt chức năng');
}

export function updateAttendeeStatus(
  _id: string,
  _status: AttendeeStatus
): EventAttendee | null {
  throw new Error('Chưa cài đặt chức năng');
}

export function deleteAttendee(_id: string): boolean {
  throw new Error('Chưa cài đặt chức năng');
}
