import { AttendeeStatus } from '../types/models';

// Display-only Vietnamese labels. Stored values (category strings, attendee status
// enums) are unchanged so existing data and the API keep working.

const CATEGORY_LABELS: Record<string, string> = {
  meeting: 'Họp',
  work: 'Công việc',
  personal: 'Cá nhân',
  health: 'Sức khỏe',
  study: 'Học tập',
  general: 'Khác'
};

export function categoryLabel(category: string): string {
  const key = category.trim().toLowerCase();
  return CATEGORY_LABELS[key] ?? category;
}

export const ATTENDEE_STATUS_LABELS: Record<AttendeeStatus, string> = {
  PENDING: 'Chờ phản hồi',
  ACCEPTED: 'Sẽ tham gia',
  DECLINED: 'Từ chối'
};

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "Hôm nay", "Ngày mai", or e.g. "Thứ năm, 17/12" relative to `now`. */
export function relativeDayLabel(date: Date, now: Date = new Date()): string {
  const diffDays = Math.round((startOfLocalDay(date) - startOfLocalDay(now)) / 86_400_000);
  if (diffDays === 0) return 'Hôm nay';
  if (diffDays === 1) return 'Ngày mai';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${WEEKDAYS[date.getDay()]}, ${dd}/${mm}`;
}

export function formatTime24(date: Date): string {
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const last = parts[parts.length - 1] ?? '';
  return last.charAt(0).toUpperCase();
}
