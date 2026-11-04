import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { calendarApi } from '../api/calendarApi';
import { CalendarView } from '../components/calendar/CalendarView';
import { EventModal } from '../components/calendar/EventModal';
import { SidebarCalendars } from '../components/calendar/SidebarCalendars';
import { Navbar } from '../components/layout/Navbar';
import { Calendar, CalendarDisplayEvent, Event } from '../types/models';

export const CalendarPage: React.FC = () => {
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [unimplementedModal, setUnimplementedModal] = useState<{
    isOpen: boolean;
    featureName?: string;
  }>({ isOpen: false });

  const fetchCalendarData = useCallback(async () => {
    try {
      setError(null);
      const [calData, evtData] = await Promise.all([
        calendarApi.getCalendars(),
        calendarApi.getEvents()
      ]);
      setCalendars(calData);
      setEvents(evtData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối tới Backend API (http://localhost:4000)'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCalendarData();
  }, [fetchCalendarData]);

  const displayEvents: CalendarDisplayEvent[] = useMemo(
    () =>
      events.map((event) => ({
        id: event.id,
        sourceEventId: event.id,
        title: event.title,
        start: event.startTime,
        end: event.endTime,
        allDay: event.isAllDay,
        backgroundColor: event.color,
        borderColor: event.color,
        extendedProps: {
          originalEvent: event,
          isRecurringInstance: false
        }
      })),
    [events]
  );

  const handleTriggerUnimplemented = (featureName?: string) => {
    setUnimplementedModal({
      isOpen: true,
      featureName
    });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar onTriggerUnimplemented={handleTriggerUnimplemented} />

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchCalendarData()}
              className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Thử lại
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex h-96 items-center justify-center rounded-xl border border-slate-200 bg-white">
            <p className="text-sm font-medium text-slate-500">
              Đang tải dữ liệu lịch và sự kiện...
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 lg:flex-row">
            <SidebarCalendars
              calendars={calendars}
              events={events}
              onTriggerUnimplemented={handleTriggerUnimplemented}
            />

            <CalendarView
              displayEvents={displayEvents}
              onTriggerUnimplemented={handleTriggerUnimplemented}
            />
          </div>
        )}
      </main>

      <EventModal
        isOpen={unimplementedModal.isOpen}
        featureName={unimplementedModal.featureName}
        onClose={() => setUnimplementedModal({ isOpen: false })}
      />
    </div>
  );
};
