import { format } from 'date-fns';
import { Event } from '../types/models';
import { addDaysToDateOnly, formatDateOnly } from './dateUtils';

export interface TitleGroup {
  key: string;
  calendarId: string;
  title: string;
  color: string;
  count: number;
  ids: string[];
}

export interface SelectedTitleSummary {
  title: string;
  count: number;
  color: string;
}

export interface SelectedEventsSummary {
  totalCount: number;
  groups: SelectedTitleSummary[];
  items: Event[];
  hasLegacyRecurring: boolean;
}

const MAX_SPAN_DAYS = 366;

/**
 * Returns all local calendar dates (YYYY-MM-DD) on which an event appears.
 * Handles timed events, overnight events, and inclusive all-day events without
 * adding an extra day when timed events end cleanly at local 00:00.
 */
export function getEventLocalDateKeys(event: Event): string[] {
  if (event.isAllDay) {
    let startKey: string;
    let endKey: string;
    try {
      startKey = formatDateOnly(event.startTime);
      endKey = formatDateOnly(event.endTime);
    } catch {
      return [];
    }

    if (endKey < startKey) {
      return [startKey];
    }

    const keys: string[] = [];
    let current = startKey;
    for (let i = 0; i < MAX_SPAN_DAYS && current <= endKey; i += 1) {
      keys.push(current);
      current = addDaysToDateOnly(current, 1);
    }
    return keys;
  }

  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  if (Number.isNaN(start.getTime())) {
    return [];
  }

  const startKey = format(start, 'yyyy-MM-dd');
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return [startKey];
  }

  // If a timed event ends exactly at local midnight (00:00:00.000), keep it on the previous day
  const endsAtLocalMidnight =
    end.getHours() === 0 &&
    end.getMinutes() === 0 &&
    end.getSeconds() === 0 &&
    end.getMilliseconds() === 0;
  const effectiveEnd = endsAtLocalMidnight ? new Date(end.getTime() - 1) : end;
  const endKey = format(effectiveEnd, 'yyyy-MM-dd');

  if (endKey < startKey) {
    return [startKey];
  }

  const keys: string[] = [];
  let current = startKey;
  for (let i = 0; i < MAX_SPAN_DAYS && current <= endKey; i += 1) {
    keys.push(current);
    current = addDaysToDateOnly(current, 1);
  }
  return keys;
}

export function filterEventIdsInDateRange(
  events: Event[],
  startDate: string,
  endDate: string
): string[] {
  if (!startDate || !endDate || startDate > endDate) {
    return [];
  }

  const matched = new Set<string>();
  for (const evt of events) {
    const dateKeys = getEventLocalDateKeys(evt);
    if (dateKeys.some((key) => key >= startDate && key <= endDate)) {
      matched.add(evt.id);
    }
  }
  return Array.from(matched);
}

export function filterEventIdsBySeriesKey(
  events: Event[],
  calendarId: string,
  title: string,
  startDate?: string,
  endDate?: string
): string[] {
  const normalizedTitle = title.trim().toLowerCase();
  if (!normalizedTitle) {
    return [];
  }

  const hasRange = Boolean(startDate && endDate);
  if (hasRange && startDate! > endDate!) {
    return [];
  }

  const matched = new Set<string>();
  for (const evt of events) {
    if (evt.calendarId !== calendarId) continue;
    if (evt.title.trim().toLowerCase() !== normalizedTitle) continue;

    if (hasRange) {
      const dateKeys = getEventLocalDateKeys(evt);
      if (!dateKeys.some((key) => key >= startDate! && key <= endDate!)) {
        continue;
      }
    }

    matched.add(evt.id);
  }
  return Array.from(matched);
}

export function getDistinctTitleGroups(
  events: Event[],
  startDate: string,
  endDate: string
): TitleGroup[] {
  if (!startDate || !endDate || startDate > endDate) {
    return [];
  }

  const groupMap = new Map<string, TitleGroup>();

  for (const evt of events) {
    const dateKeys = getEventLocalDateKeys(evt);
    if (!dateKeys.some((key) => key >= startDate && key <= endDate)) {
      continue;
    }

    const normalizedTitle = evt.title.trim().toLowerCase();
    const key = `${evt.calendarId}::${normalizedTitle}`;
    const existing = groupMap.get(key);
    if (existing) {
      if (!existing.ids.includes(evt.id)) {
        existing.ids.push(evt.id);
        existing.count = existing.ids.length;
      }
    } else {
      groupMap.set(key, {
        key,
        calendarId: evt.calendarId,
        title: evt.title.trim() || evt.title,
        color: evt.color,
        count: 1,
        ids: [evt.id]
      });
    }
  }

  return Array.from(groupMap.values()).sort(
    (a, b) => b.count - a.count || a.title.localeCompare(b.title, 'vi')
  );
}

export function summarizeSelectedEvents(
  events: Event[],
  selectedIds: Set<string>
): SelectedEventsSummary {
  const items = events
    .filter((evt) => selectedIds.has(evt.id))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const groupMap = new Map<string, SelectedTitleSummary>();
  let hasLegacyRecurring = false;

  for (const evt of items) {
    if (evt.recurrence !== null) {
      hasLegacyRecurring = true;
    }
    const key = evt.title.trim().toLowerCase();
    const existing = groupMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groupMap.set(key, {
        title: evt.title.trim() || evt.title,
        count: 1,
        color: evt.color
      });
    }
  }

  return {
    totalCount: items.length,
    groups: Array.from(groupMap.values()).sort(
      (a, b) => b.count - a.count || a.title.localeCompare(b.title, 'vi')
    ),
    items,
    hasLegacyRecurring
  };
}
