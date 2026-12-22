import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin, { EventResizeDoneArg } from '@fullcalendar/interaction';
import {
  DateSelectArg,
  DatesSetArg,
  DayCellContentArg,
  DayHeaderContentArg,
  EventClickArg,
  EventContentArg,
  EventDropArg
} from '@fullcalendar/core';
import viLocale from '@fullcalendar/core/locales/vi';
import { Check, CheckSquare, ChevronLeft, ChevronRight, Repeat, X } from 'lucide-react';
import { CalendarDisplayEvent, Event } from '../../types/models';
import { addDaysToDateOnly, formatDateOnly } from '../../utils/dateUtils';

export type CalendarViewName = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay';

export interface VisibleDateRange {
  viewType: CalendarViewName;
  startDate: string;
  endDate: string;
}

const VIEW_OPTIONS: { value: CalendarViewName; label: string }[] = [
  { value: 'dayGridMonth', label: 'Tháng' },
  { value: 'timeGridWeek', label: 'Tuần' },
  { value: 'timeGridDay', label: 'Ngày' }
];

/** Screen-reader names for the prev/next arrows, matched to the active view. */
const NAV_LABELS: Record<CalendarViewName, { prev: string; next: string }> = {
  dayGridMonth: { prev: 'Tháng trước', next: 'Tháng sau' },
  timeGridWeek: { prev: 'Tuần trước', next: 'Tuần sau' },
  timeGridDay: { prev: 'Ngày trước', next: 'Ngày sau' }
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function renderEventContent(arg: EventContentArg): React.ReactNode {
  const props = arg.event.extendedProps as {
    isRecurringInstance?: boolean;
    originalEvent?: Event;
    selectionMode?: boolean;
    isSelected?: boolean;
  };
  const color = arg.event.backgroundColor || '#5C5570';
  const style = { '--lv-color': color } as React.CSSProperties;
  const isRecurring = Boolean(props.originalEvent?.recurrence);
  const inSelectionMode = Boolean(props.selectionMode);
  const isSelected = Boolean(props.isSelected);

  const selectionBox = inSelectionMode ? (
    <span
      aria-hidden="true"
      className={`mr-1 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition ${
        isSelected
          ? 'border-ink-900 bg-ink-900 text-white'
          : 'border-ink-400 bg-white/90 text-transparent'
      }`}
    >
      <Check className="h-2.5 w-2.5" strokeWidth={3} />
    </span>
  ) : null;

  const selectedRing =
    inSelectionMode && isSelected
      ? 'ring-2 ring-ink-900 ring-offset-1 bg-ink-900/10'
      : inSelectionMode
        ? 'opacity-85 hover:opacity-100'
        : '';

  if (arg.view.type.startsWith('timeGrid') && !arg.event.allDay) {
    return (
      <div className={`lv-block ${selectedRing}`} style={style}>
        <div className="flex items-center gap-1">
          {selectionBox}
          <div className="lv-block-time">{arg.timeText}</div>
        </div>
        <div className="lv-block-title">{arg.event.title}</div>
      </div>
    );
  }

  return (
    <div
      className={`lv-chip ${arg.event.allDay ? 'lv-chip-allday' : ''} ${selectedRing}`}
      style={style}
    >
      {selectionBox}
      {!arg.event.allDay && arg.timeText && <span className="lv-chip-time">{arg.timeText}</span>}
      <span className="lv-chip-title">{arg.event.title}</span>
      {isRecurring && <Repeat aria-label="Lặp lại" className="h-3 w-3 shrink-0 opacity-60" />}
    </div>
  );
}

export interface SelectedDateRange {
  startTime: string;
  endTime: string;
  isAllDay: boolean;
}

interface CalendarViewProps {
  displayEvents: CalendarDisplayEvent[];
  onDateSelect: (range: SelectedDateRange) => void;
  onEventClick: (
    event: Event,
    isRecurringInstance: boolean,
    occurrence?: SelectedDateRange
  ) => void;
  onEventTimeChange: (
    eventId: string,
    payload: { startTime: string; endTime: string; isAllDay: boolean }
  ) => Promise<void>;
  onRecurringDragNotice: (message: string) => void;
  /** When set, the calendar jumps to this date (e.g. from the mini month). */
  focusDate?: Date | null;
  /** Reports the date the current view is centred on, so the mini month can follow. */
  onViewDateChange?: (date: Date) => void;
  /** Reports the active view type and inclusive [startDate, endDate] range. */
  onVisibleRangeChange?: (range: VisibleDateRange) => void;
  /** Multi-select & bulk delete props */
  selectionMode?: boolean;
  selectedIds?: Set<string>;
  dayEventIdsMap?: Map<string, string[]>;
  onToggleSelectionMode?: () => void;
  onToggleSelectEvent?: (eventId: string) => void;
  onToggleSelectDate?: (dateKey: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  displayEvents,
  onDateSelect,
  onEventClick,
  onEventTimeChange,
  onRecurringDragNotice,
  focusDate,
  onViewDateChange,
  onVisibleRangeChange,
  selectionMode = false,
  selectedIds,
  dayEventIdsMap,
  onToggleSelectionMode,
  onToggleSelectEvent,
  onToggleSelectDate
}) => {
  const calendarRef = useRef<FullCalendar>(null);
  const [title, setTitle] = useState('');
  const [activeView, setActiveView] = useState<CalendarViewName>('dayGridMonth');
  const [isPhone] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
  );

  useEffect(() => {
    if (!focusDate) return;
    calendarRef.current?.getApi().gotoDate(focusDate);
  }, [focusDate]);

  const api = () => calendarRef.current?.getApi();

  const handleDatesSet = (arg: DatesSetArg) => {
    const viewType = arg.view.type as CalendarViewName;
    setTitle(capitalize(arg.view.title));
    setActiveView(viewType);
    onViewDateChange?.(arg.view.calendar.getDate());

    if (onVisibleRangeChange) {
      let startDate: string;
      let endDate: string;
      if (viewType === 'dayGridMonth') {
        const current = arg.view.currentStart;
        const year = current.getFullYear();
        const month = current.getMonth();
        startDate = formatDateOnly(new Date(year, month, 1));
        endDate = formatDateOnly(new Date(year, month + 1, 0));
      } else {
        startDate = formatDateOnly(arg.start);
        const rawEnd = addDaysToDateOnly(formatDateOnly(arg.end), -1);
        endDate = rawEnd < startDate ? startDate : rawEnd;
      }
      onVisibleRangeChange({ viewType, startDate, endDate });
    }
  };

  // FullCalendar uses exclusive end dates for all-day events, whereas DB stores inclusive dates.
  // Embed selectionMode & isSelected into extendedProps so FullCalendar re-renders cleanly without jumping dates.
  const fullCalendarEvents = useMemo(
    () =>
      displayEvents.map((evt) => ({
        ...evt,
        end: evt.allDay ? addDaysToDateOnly(evt.end, 1) : evt.end,
        extendedProps: {
          ...evt.extendedProps,
          selectionMode,
          isSelected: Boolean(selectedIds?.has(evt.sourceEventId))
        }
      })),
    [displayEvents, selectionMode, selectedIds]
  );

  const handleDateSelect = (selectInfo: DateSelectArg) => {
    selectInfo.view.calendar.unselect();
    if (selectionMode) return;

    if (selectInfo.allDay) {
      const startDate = formatDateOnly(selectInfo.startStr);
      const rawEnd = selectInfo.endStr
        ? addDaysToDateOnly(formatDateOnly(selectInfo.endStr), -1)
        : startDate;
      const endDate = rawEnd < startDate ? startDate : rawEnd;

      onDateSelect({
        startTime: startDate,
        endTime: endDate,
        isAllDay: true
      });
      return;
    }

    const startIso = selectInfo.start.toISOString();
    const endIso = selectInfo.end
      ? selectInfo.end.toISOString()
      : new Date(selectInfo.start.getTime() + 60 * 60 * 1000).toISOString();

    onDateSelect({
      startTime: startIso,
      endTime: endIso,
      isAllDay: false
    });
  };

  const handleEventClick = (clickInfo: EventClickArg) => {
    const props = clickInfo.event.extendedProps as {
      originalEvent?: Event;
      isRecurringInstance?: boolean;
    };
    if (!props.originalEvent) return;

    if (selectionMode && onToggleSelectEvent) {
      onToggleSelectEvent(props.originalEvent.id);
      return;
    }

    let occurrence: SelectedDateRange | undefined;
    if (clickInfo.event.start) {
      if (clickInfo.event.allDay) {
        const startDate = formatDateOnly(clickInfo.event.start);
        const rawEnd = clickInfo.event.end
          ? addDaysToDateOnly(formatDateOnly(clickInfo.event.end), -1)
          : startDate;
        occurrence = {
          startTime: startDate,
          endTime: rawEnd < startDate ? startDate : rawEnd,
          isAllDay: true
        };
      } else {
        const startIso = clickInfo.event.start.toISOString();
        const endIso = clickInfo.event.end
          ? clickInfo.event.end.toISOString()
          : startIso;
        occurrence = {
          startTime: startIso,
          endTime: endIso,
          isAllDay: false
        };
      }
    }

    onEventClick(props.originalEvent, Boolean(props.isRecurringInstance), occurrence);
  };

  const handleTimeMutation = async (info: EventDropArg | EventResizeDoneArg) => {
    const props = info.event.extendedProps as {
      originalEvent?: Event;
      isRecurringInstance?: boolean;
    };

    if (!props.originalEvent) {
      info.revert();
      return;
    }

    if (props.isRecurringInstance) {
      info.revert();
      onRecurringDragNotice(
        'Không kéo thả được từng buổi của sự kiện lặp. Mở sự kiện để đổi giờ cho cả chuỗi.'
      );
      return;
    }

    const original = props.originalEvent;
    const isAllDay = info.event.allDay;
    const nextStart = info.event.start;

    if (!nextStart) {
      info.revert();
      return;
    }

    let startTime: string;
    let endTime: string;

    if (isAllDay) {
      startTime = formatDateOnly(nextStart);
      if (info.event.end) {
        const inclusiveEnd = addDaysToDateOnly(formatDateOnly(info.event.end), -1);
        endTime = inclusiveEnd < startTime ? startTime : inclusiveEnd;
      } else {
        endTime = startTime;
      }
    } else {
      startTime = nextStart.toISOString();
      if (info.event.end) {
        endTime = info.event.end.toISOString();
      } else {
        const fallbackDuration = Math.max(
          30 * 60 * 1000,
          original.isAllDay
            ? 60 * 60 * 1000
            : new Date(original.endTime).getTime() - new Date(original.startTime).getTime()
        );
        endTime = new Date(nextStart.getTime() + fallbackDuration).toISOString();
      }
    }

    try {
      await onEventTimeChange(original.id, { startTime, endTime, isAllDay });
    } catch {
      info.revert();
    }
  };

  const renderDayCellContent = useCallback(
    (arg: DayCellContentArg) => {
      if (!selectionMode || !dayEventIdsMap || !onToggleSelectDate) {
        return <span>{arg.dayNumberText}</span>;
      }

      const dateKey = formatDateOnly(arg.date);
      const dayIds = dayEventIdsMap.get(dateKey) ?? [];
      if (dayIds.length === 0) {
        return <span>{arg.dayNumberText}</span>;
      }

      const selectedCount = dayIds.filter((id) => selectedIds?.has(id)).length;
      const allSelected = selectedCount === dayIds.length;
      const someSelected = selectedCount > 0 && !allSelected;

      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelectDate(dateKey);
            }}
            aria-label={`Chọn toàn bộ sự kiện ngày ${dateKey}`}
            title={
              allSelected
                ? `Bỏ chọn ${dayIds.length} sự kiện ngày này`
                : `Chọn cả ${dayIds.length} sự kiện ngày này`
            }
            className={`inline-flex h-4 w-4 items-center justify-center rounded border transition ${
              allSelected
                ? 'border-ink-900 bg-ink-900 text-white'
                : someSelected
                  ? 'border-ink-900 bg-ink-200 text-ink-900'
                  : 'border-ink-300 bg-white text-transparent hover:border-ink-600'
            }`}
          >
            {allSelected ? (
              <Check className="h-3 w-3" strokeWidth={3} />
            ) : someSelected ? (
              <span className="h-0.5 w-2 rounded-full bg-ink-900" />
            ) : null}
          </button>
          <span>{arg.dayNumberText}</span>
        </div>
      );
    },
    [selectionMode, dayEventIdsMap, selectedIds, onToggleSelectDate]
  );

  const renderDayHeaderContent = useCallback(
    (arg: DayHeaderContentArg) => {
      const isTimeGrid = arg.view.type === 'timeGridWeek' || arg.view.type === 'timeGridDay';
      if (!selectionMode || !isTimeGrid || !dayEventIdsMap || !onToggleSelectDate) {
        return <span>{arg.text}</span>;
      }

      const dateKey = formatDateOnly(arg.date);
      const dayIds = dayEventIdsMap.get(dateKey) ?? [];
      if (dayIds.length === 0) {
        return <span>{arg.text}</span>;
      }

      const selectedCount = dayIds.filter((id) => selectedIds?.has(id)).length;
      const allSelected = selectedCount === dayIds.length;
      const someSelected = selectedCount > 0 && !allSelected;

      return (
        <div className="inline-flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelectDate(dateKey);
            }}
            aria-label={`Chọn toàn bộ sự kiện ngày ${dateKey}`}
            title={
              allSelected
                ? `Bỏ chọn ${dayIds.length} sự kiện ngày này`
                : `Chọn cả ${dayIds.length} sự kiện ngày này`
            }
            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
              allSelected
                ? 'border-ink-900 bg-ink-900 text-white'
                : someSelected
                  ? 'border-ink-900 bg-ink-200 text-ink-900'
                  : 'border-ink-300 bg-white text-transparent hover:border-ink-600'
            }`}
          >
            {allSelected ? (
              <Check className="h-3 w-3" strokeWidth={3} />
            ) : someSelected ? (
              <span className="h-0.5 w-2 rounded-full bg-ink-900" />
            ) : null}
          </button>
          <span>{arg.text}</span>
        </div>
      );
    },
    [selectionMode, dayEventIdsMap, selectedIds, onToggleSelectDate]
  );

  return (
    <section
      aria-label="Lịch"
      className="flex h-[min(80vh,760px)] min-w-0 flex-1 flex-col rounded-2xl bg-white p-3 shadow-lift sm:p-5 lg:h-[calc(100vh-6.5rem)] lg:min-h-[600px]"
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-2 sm:mb-4 sm:gap-x-3">
        <div className="order-2 flex items-center sm:order-1 sm:gap-1">
          <button
            type="button"
            onClick={() => api()?.prev()}
            className="rounded-lg p-2 text-ink-600 transition hover:bg-frost hover:text-ink-900"
            aria-label={NAV_LABELS[activeView].prev}
            title={NAV_LABELS[activeView].prev}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => api()?.next()}
            className="rounded-lg p-2 text-ink-600 transition hover:bg-frost hover:text-ink-900"
            aria-label={NAV_LABELS[activeView].next}
            title={NAV_LABELS[activeView].next}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => api()?.today()}
          className="order-3 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink-700 transition hover:border-ink-300 hover:text-ink-900 sm:order-2"
        >
          Hôm nay
        </button>

        <h2 className="order-1 basis-[calc(100%-6rem)] font-display text-2xl font-bold leading-none text-ink-900 sm:order-3 sm:flex-1 sm:basis-auto sm:text-[1.7rem]">
          {title}
        </h2>

        <div className="order-4 ml-auto flex items-center gap-2">
          {onToggleSelectionMode && (
            <button
              type="button"
              onClick={onToggleSelectionMode}
              aria-pressed={selectionMode}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                selectionMode
                  ? 'bg-ink-900 text-white shadow-sm hover:bg-ink-700'
                  : 'border border-line bg-white text-ink-700 hover:border-ink-300 hover:text-ink-900'
              }`}
            >
              {selectionMode ? (
                <>
                  <X className="h-4 w-4" />
                  <span>Thoát chọn</span>
                </>
              ) : (
                <>
                  <CheckSquare className="h-4 w-4" />
                  <span className="hidden sm:inline">Chọn nhiều</span>
                  <span className="sm:hidden">Chọn</span>
                </>
              )}
            </button>
          )}

          <div
            role="tablist"
            aria-label="Chế độ xem"
            className="flex rounded-lg bg-frost p-1"
          >
            {VIEW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={activeView === opt.value}
                onClick={() => api()?.changeView(opt.value)}
                className={`rounded-md px-2.5 py-1 text-sm font-semibold transition sm:px-3 ${
                  activeView === opt.value
                    ? 'bg-white text-ink-900 shadow-sm'
                    : 'text-ink-500 hover:text-ink-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={viLocale}
          initialView="dayGridMonth"
          headerToolbar={false}
          firstDay={1}
          selectable={!selectionMode}
          selectMirror={!selectionMode}
          editable={!selectionMode}
          dayMaxEvents={isPhone ? 4 : 3}
          weekends={true}
          nowIndicator={true}
          slotEventOverlap={false}
          scrollTime="07:00:00"
          eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          dayHeaderFormat={isPhone ? { weekday: 'narrow' } : { weekday: 'short' }}
          allDayText="Cả ngày"
          moreLinkText={(n) => (isPhone ? `+${n}` : `+${n} sự kiện`)}
          events={fullCalendarEvents}
          eventContent={renderEventContent}
          dayCellContent={renderDayCellContent}
          dayHeaderContent={renderDayHeaderContent}
          datesSet={handleDatesSet}
          select={handleDateSelect}
          eventClick={handleEventClick}
          eventDrop={(arg) => void handleTimeMutation(arg)}
          eventResize={(arg) => void handleTimeMutation(arg)}
          height="100%"
        />
      </div>
    </section>
  );
};
