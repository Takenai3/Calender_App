import React, { useEffect, useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek
} from 'date-fns';
import { vi } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CalendarDisplayEvent } from '../../types/models';

interface MiniMonthProps {
  /** Date the main calendar is currently showing. */
  viewDate: Date;
  displayEvents: CalendarDisplayEvent[];
  onPickDate: (date: Date) => void;
}

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function dayKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export const MiniMonth: React.FC<MiniMonthProps> = ({ viewDate, displayEvents, onPickDate }) => {
  const [month, setMonth] = useState(() => startOfMonth(viewDate));

  useEffect(() => {
    setMonth(startOfMonth(viewDate));
  }, [viewDate]);

  const days = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
        end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
      }),
    [month]
  );

  // Days that have at least one event, keyed by local date.
  const busyDays = useMemo(() => {
    const set = new Set<string>();
    for (const evt of displayEvents) {
      const start = evt.allDay ? new Date(`${evt.start}T00:00:00`) : new Date(evt.start);
      if (!Number.isNaN(start.getTime())) set.add(dayKey(start));
    }
    return set;
  }, [displayEvents]);

  const today = new Date();
  const monthTitle = format(month, "'Tháng' M, yyyy", { locale: vi });

  return (
    <div className="px-1">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-display text-lg font-bold text-ink-900">{monthTitle}</p>
        <div className="flex">
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, -1))}
            className="rounded-md p-1.5 text-ink-500 hover:bg-white hover:text-ink-900"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="rounded-md p-1.5 text-ink-500 hover:bg-white hover:text-ink-900"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-ink-400">
        {WEEKDAY_SHORT.map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {days.map((day) => {
          const inMonth = isSameMonth(day, month);
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, viewDate) && !isToday;
          const busy = busyDays.has(dayKey(day));
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onPickDate(day)}
              aria-label={format(day, 'EEEE, d MMMM yyyy', { locale: vi })}
              className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition ${
                isToday
                  ? 'bg-brand-600 text-white'
                  : isSelected
                    ? 'bg-ink-900 text-white'
                    : inMonth
                      ? 'text-ink-700 hover:bg-white'
                      : 'text-ink-300 hover:bg-white'
              }`}
            >
              {format(day, 'd')}
              {busy && !isToday && !isSelected && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-brand-500" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
