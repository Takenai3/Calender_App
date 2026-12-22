import React, { useMemo } from 'react';
import { MapPin, Repeat } from 'lucide-react';
import { CalendarDisplayEvent, Event } from '../../types/models';
import { formatTime24, relativeDayLabel } from '../../utils/labels';
import { SelectedDateRange } from './CalendarView';

interface UpcomingEventsProps {
  displayEvents: CalendarDisplayEvent[];
  onSelectEvent: (
    event: Event,
    isRecurringInstance: boolean,
    occurrence?: SelectedDateRange
  ) => void;
  limit?: number;
}

interface UpcomingItem {
  key: string;
  start: Date;
  end: Date;
  rawStart: string;
  rawEnd: string;
  allDay: boolean;
  title: string;
  color: string;
  location: string;
  original: Event;
  isRecurringInstance: boolean;
}

function parseStart(evt: CalendarDisplayEvent): Date {
  return evt.allDay ? new Date(`${evt.start}T00:00:00`) : new Date(evt.start);
}

function parseEnd(evt: CalendarDisplayEvent): Date {
  return evt.allDay ? new Date(`${evt.end}T23:59:59`) : new Date(evt.end);
}

export const UpcomingEvents: React.FC<UpcomingEventsProps> = ({
  displayEvents,
  onSelectEvent,
  limit = 8
}) => {
  const groups = useMemo(() => {
    const now = new Date();
    const items: UpcomingItem[] = displayEvents
      .map((evt) => ({
        key: evt.id,
        start: parseStart(evt),
        end: parseEnd(evt),
        rawStart: evt.start,
        rawEnd: evt.end,
        allDay: evt.allDay,
        title: evt.title,
        color: evt.backgroundColor,
        location: evt.extendedProps.originalEvent.location,
        original: evt.extendedProps.originalEvent,
        isRecurringInstance: evt.extendedProps.isRecurringInstance
      }))
      .filter((item) => !Number.isNaN(item.start.getTime()) && item.end >= now)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, limit);

    const byDay = new Map<string, UpcomingItem[]>();
    for (const item of items) {
      const label = relativeDayLabel(item.start < now ? now : item.start, now);
      const list = byDay.get(label) ?? [];
      list.push(item);
      byDay.set(label, list);
    }
    return Array.from(byDay.entries());
  }, [displayEvents, limit]);

  return (
    <div>
      <h3 className="mb-2 px-1 font-display text-lg font-bold text-ink-900">Sắp diễn ra</h3>

      {groups.length === 0 ? (
        <p className="rounded-xl bg-white/70 px-3 py-4 text-sm text-ink-500">
          Không còn sự kiện nào sắp tới. Chọn một ngày trên lịch để thêm mới.
        </p>
      ) : (
        <div className="space-y-3">
          {groups.map(([label, items]) => (
            <div key={label}>
              <p
                className={`mb-1 px-1 text-xs font-semibold ${
                  label === 'Hôm nay' ? 'text-brand-600' : 'text-ink-400'
                }`}
              >
                {label}
              </p>
              <ul className="space-y-1">
                {items.map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectEvent(item.original, item.isRecurringInstance, {
                          startTime: item.rawStart,
                          endTime: item.rawEnd,
                          isAllDay: item.allDay
                        })
                      }
                      className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-white"
                    >
                      <span
                        className="mt-0.5 w-1 self-stretch rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="w-14 shrink-0 whitespace-nowrap pt-px text-xs font-semibold tabular-nums text-ink-500">
                        {item.allDay ? 'Cả ngày' : formatTime24(item.start)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-ink-900">
                            {item.title}
                          </span>
                          {item.original.recurrence && (
                            <Repeat
                              aria-label="Lặp lại"
                              className="h-3.5 w-3.5 shrink-0 text-gold-600"
                            />
                          )}
                        </span>
                        {item.location && (
                          <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-400">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{item.location}</span>
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
