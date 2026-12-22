import { describe, expect, it } from 'vitest';
import { Event } from '../src/types/models';
import {
  filterEventIdsBySeriesKey,
  filterEventIdsInDateRange,
  getDistinctTitleGroups,
  getEventLocalDateKeys,
  summarizeSelectedEvents
} from '../src/utils/bulkSelectionUtils';

function makeEvent(overrides: Partial<Event> & { id: string; title: string }): Event {
  return {
    id: overrides.id,
    calendarId: overrides.calendarId ?? 'cal-study',
    title: overrides.title,
    description: '',
    startTime: overrides.startTime ?? '2026-12-22T09:00:00',
    endTime: overrides.endTime ?? '2026-12-22T10:00:00',
    isAllDay: overrides.isAllDay ?? false,
    location: '',
    category: 'Study',
    recurrence: overrides.recurrence ?? null,
    reminderMinutes: [10],
    color: overrides.color ?? '#3b82f6',
    updatedAt: '2026-12-01T00:00:00.000Z'
  };
}

describe('bulkSelectionUtils', () => {
  const jlptEvents: Event[] = [
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27'
  ].map((day, idx) =>
    makeEvent({
      id: `jlpt-${idx + 1}`,
      calendarId: 'cal-study',
      title: 'JLPT',
      startTime: `${day}T09:00:00`,
      endTime: `${day}T10:00:00`
    })
  );

  const hopEvents: Event[] = ['2026-12-22', '2026-12-25', '2026-12-27'].map((day, idx) =>
    makeEvent({
      id: `hop-${idx + 1}`,
      calendarId: 'cal-work',
      title: 'Họp tổng kết',
      startTime: `${day}T14:00:00`,
      endTime: `${day}T15:00:00`
    })
  );

  const outsideEvent = makeEvent({
    id: 'outside-1',
    calendarId: 'cal-study',
    title: 'JLPT',
    startTime: '2026-12-30T09:00:00',
    endTime: '2026-12-30T10:00:00'
  });

  const otherCalendarJlpt = makeEvent({
    id: 'other-cal-jlpt',
    calendarId: 'cal-personal',
    title: 'JLPT',
    startTime: '2026-12-24T09:00:00',
    endTime: '2026-12-24T10:00:00'
  });

  const allEvents = [...jlptEvents, ...hopEvents, outsideEvent, otherCalendarJlpt];

  it('filterEventIdsInDateRange selects all events in 2026-12-22 -> 2026-12-27 and excludes outside events', () => {
    const ids = filterEventIdsInDateRange(allEvents, '2026-12-22', '2026-12-27');
    expect(ids).toHaveLength(10); // 6 JLPT + 3 Họp tổng kết + 1 other-cal JLPT
    expect(ids).not.toContain('outside-1');
    expect(ids).toContain('jlpt-1');
    expect(ids).toContain('hop-1');
  });

  it('filterEventIdsBySeriesKey selects only JLPT in cal-study within 2026-12-22 -> 2026-12-27', () => {
    const ids = filterEventIdsBySeriesKey(
      allEvents,
      'cal-study',
      '  jlpt  ',
      '2026-12-22',
      '2026-12-27'
    );
    expect(ids).toEqual(['jlpt-1', 'jlpt-2', 'jlpt-3', 'jlpt-4', 'jlpt-5', 'jlpt-6']);
    expect(ids).not.toContain('hop-1');
    expect(ids).not.toContain('outside-1');
    expect(ids).not.toContain('other-cal-jlpt');
  });

  it('filterEventIdsInDateRange for a single day (2026-12-22) selects both JLPT and Họp tổng kết', () => {
    const ids = filterEventIdsInDateRange(allEvents, '2026-12-22', '2026-12-22');
    expect(ids).toEqual(['jlpt-1', 'hop-1']);
  });

  it('deduplicates multi-day all-day events and overnight events across date range', () => {
    const multiDayAllDay = makeEvent({
      id: 'allday-multi',
      title: 'Nghỉ lễ',
      startTime: '2026-12-22',
      endTime: '2026-12-24',
      isAllDay: true
    });
    const overnight = makeEvent({
      id: 'overnight-1',
      title: 'Trực đêm',
      startTime: '2026-12-23T23:00:00',
      endTime: '2026-12-24T01:00:00',
      isAllDay: false
    });

    expect(getEventLocalDateKeys(multiDayAllDay)).toEqual([
      '2026-12-22',
      '2026-12-23',
      '2026-12-24'
    ]);
    expect(getEventLocalDateKeys(overnight)).toEqual(['2026-12-23', '2026-12-24']);

    const ids = filterEventIdsInDateRange(
      [multiDayAllDay, overnight],
      '2026-12-22',
      '2026-12-25'
    );
    expect(ids).toEqual(['allday-multi', 'overnight-1']);
  });

  it('getDistinctTitleGroups groups events by (calendarId, normalized title) sorted by count desc', () => {
    const groups = getDistinctTitleGroups(
      [...jlptEvents, ...hopEvents, outsideEvent],
      '2026-12-22',
      '2026-12-27'
    );
    expect(groups).toHaveLength(2);
    expect(groups[0].title).toBe('JLPT');
    expect(groups[0].ids).toHaveLength(6);
    expect(groups[1].title).toBe('Họp tổng kết');
    expect(groups[1].ids).toHaveLength(3);
  });

  it('summarizeSelectedEvents computes grouped summary and flags legacy recurring rows', () => {
    const legacyRecurring = makeEvent({
      id: 'legacy-1',
      title: 'Legacy Weekly',
      recurrence: { frequency: 'WEEKLY' }
    });
    const summary = summarizeSelectedEvents(
      [...jlptEvents, ...hopEvents, legacyRecurring],
      new Set(['jlpt-1', 'jlpt-2', 'hop-1', 'legacy-1'])
    );

    expect(summary.totalCount).toBe(4);
    expect(summary.hasLegacyRecurring).toBe(true);
    expect(summary.groups[0].title).toBe('JLPT');
    expect(summary.groups[0].count).toBe(2);
  });
});
