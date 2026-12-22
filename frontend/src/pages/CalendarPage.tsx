import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Info, Plus, X } from 'lucide-react';
import { calendarApi } from '../api/calendarApi';
import { CalendarView, SelectedDateRange } from '../components/calendar/CalendarView';
import { EventModal } from '../components/calendar/EventModal';
import { MiniMonth } from '../components/calendar/MiniMonth';
import { SidebarCalendars } from '../components/calendar/SidebarCalendars';
import { UpcomingEvents } from '../components/calendar/UpcomingEvents';
import { Navbar } from '../components/layout/Navbar';
import {
  Calendar,
  CalendarDisplayEvent,
  CreateCalendarPayload,
  CreateEventPayload,
  Event,
  Notification,
  UpdateCalendarPayload,
  UpdateEventPayload
} from '../types/models';
import { expandRecurringEvent, filterEvents } from '../utils/dateUtils';

const DEFAULT_CATEGORIES = ['Meeting', 'Work', 'Personal', 'Health', 'Study'];
const REMINDER_POLL_INTERVAL_MS = 30_000;

interface EventModalState {
  isOpen: boolean;
  mode: 'create' | 'edit';
  event: Event | null;
  isRecurringInstance: boolean;
  selectedOccurrence: SelectedDateRange | null;
  initialRange: SelectedDateRange | null;
}

const CLOSED_MODAL: EventModalState = {
  isOpen: false,
  mode: 'create',
  event: null,
  isRecurringInstance: false,
  selectedOccurrence: null,
  initialRange: null
};

export const CalendarPage: React.FC = () => {
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [modalState, setModalState] = useState<EventModalState>(CLOSED_MODAL);
  const [viewDate, setViewDate] = useState<Date>(() => new Date());
  const [focusDate, setFocusDate] = useState<Date | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  const fetchCalendarData = useCallback(async () => {
    try {
      setError(null);
      const [calData, evtData, notifData] = await Promise.all([
        calendarApi.getCalendars(),
        calendarApi.getEvents(),
        calendarApi.getNotifications()
      ]);
      setCalendars(calData);
      setEvents(evtData);
      setNotifications(notifData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không kết nối được máy chủ. Kiểm tra mạng rồi bấm Thử lại.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCalendarData();
  }, [fetchCalendarData]);

  // Poll backend notifications periodically to sync badge and dropdown with backend scheduler
  useEffect(() => {
    const syncNotifications = async () => {
      try {
        const latestNotifications = await calendarApi.getNotifications();
        setNotifications(latestNotifications);
      } catch (err) {
        console.error('[CalendarPage] Failed to sync notifications:', err);
      }
    };

    const timer = window.setInterval(() => {
      void syncNotifications();
    }, REMINDER_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const evt of events) {
      if (evt.category && evt.category.trim() !== '') {
        set.add(evt.category.trim());
      }
    }
    return Array.from(set);
  }, [events]);

  const visibleCalendarIds = useMemo(
    () => new Set(calendars.filter((cal) => cal.isVisible).map((cal) => cal.id)),
    [calendars]
  );

  const filteredEvents = useMemo(
    () =>
      filterEvents(events, {
        visibleCalendarIds,
        searchQuery,
        category: selectedCategory
      }),
    [events, visibleCalendarIds, searchQuery, selectedCategory]
  );

  const displayEvents: CalendarDisplayEvent[] = useMemo(
    () => filteredEvents.flatMap((event) => expandRecurringEvent(event)),
    [filteredEvents]
  );

  // Calendar CRUD handlers
  const handleCreateCalendar = async (payload: CreateCalendarPayload) => {
    await calendarApi.createCalendar(payload);
    const freshCalendars = await calendarApi.getCalendars();
    setCalendars(freshCalendars);
  };

  const handleUpdateCalendar = async (id: string, payload: UpdateCalendarPayload) => {
    await calendarApi.updateCalendar(id, payload);
    const freshCalendars = await calendarApi.getCalendars();
    setCalendars(freshCalendars);
  };

  const handleDeleteCalendar = async (id: string) => {
    try {
      setError(null);
      await calendarApi.deleteCalendar(id);
      const [calData, evtData, notifData] = await Promise.all([
        calendarApi.getCalendars(),
        calendarApi.getEvents(),
        calendarApi.getNotifications()
      ]);
      setCalendars(calData);
      setEvents(evtData);
      setNotifications(notifData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa xóa được lịch. Kiểm tra kết nối mạng rồi thử lại.');
    }
  };

  // Event CRUD handlers
  const handleCreateEvent = async (payload: CreateEventPayload) => {
    await calendarApi.createEvent(payload);
    // Refetch so all materialized recurring occurrences appear immediately without F5
    const freshEvents = await calendarApi.getEvents();
    setEvents(freshEvents);
  };

  const handleUpdateEvent = async (id: string, payload: UpdateEventPayload) => {
    const updated = await calendarApi.updateEvent(id, payload);
    setEvents((prev) => prev.map((evt) => (evt.id === id ? updated : evt)));
  };

  const handleDeleteEvent = async (id: string) => {
    await calendarApi.deleteEvent(id);
    setEvents((prev) => prev.filter((evt) => evt.id !== id));
    setNotifications((prev) => prev.filter((n) => n.eventId !== id));
  };

  const handleEventTimeChange = async (
    eventId: string,
    payload: { startTime: string; endTime: string; isAllDay: boolean }
  ) => {
    try {
      setError(null);
      await handleUpdateEvent(eventId, payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa đổi được giờ, sự kiện đã về chỗ cũ. Thử kéo lại.');
      throw err;
    }
  };

  // Notification handlers
  const handleToggleNotificationRead = async (id: string, isRead: boolean) => {
    const updated = await calendarApi.markNotificationRead(id, isRead);
    setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
  };

  const handleMarkAllNotificationsRead = async () => {
    const updatedList = await calendarApi.markAllNotificationsRead();
    setNotifications(updatedList);
  };

  const handleDeleteNotification = async (id: string) => {
    await calendarApi.deleteNotification(id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  // Modal openers
  const openCreateModal = (initialRange: SelectedDateRange | null = null) => {
    setModalState({
      isOpen: true,
      mode: 'create',
      event: null,
      isRecurringInstance: false,
      selectedOccurrence: null,
      initialRange
    });
  };

  const openEditModal = (
    event: Event,
    isRecurringInstance = false,
    selectedOccurrence: SelectedDateRange | null = null
  ) => {
    setModalState({
      isOpen: true,
      mode: 'edit',
      event,
      isRecurringInstance,
      selectedOccurrence,
      initialRange: null
    });
  };

  const sidebarContent = (
    <div className="space-y-7">
      <MiniMonth
        viewDate={viewDate}
        displayEvents={displayEvents}
        onPickDate={(date) => {
          setFocusDate(date);
          setSidebarOpen(false);
        }}
      />
      <SidebarCalendars
        calendars={calendars}
        onCreateCalendar={handleCreateCalendar}
        onUpdateCalendar={handleUpdateCalendar}
        onDeleteCalendar={handleDeleteCalendar}
      />
      <UpcomingEvents
        displayEvents={displayEvents}
        onSelectEvent={(evt, isRecurring, occurrence) => {
          setSidebarOpen(false);
          openEditModal(evt, isRecurring, occurrence ?? null);
        }}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-frost">
      <Navbar
        onToggleSidebar={() => setSidebarOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        categories={categories}
        onCategoryChange={setSelectedCategory}
        notifications={notifications}
        onToggleNotificationRead={handleToggleNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onDeleteNotification={handleDeleteNotification}
        onCreateEvent={() => openCreateModal(null)}
      />

      <main className="mx-auto max-w-[1600px] px-3 pb-24 pt-2 sm:px-6 lg:pb-6">
        {error && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm text-ink-700 shadow-lift"
          >
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => void fetchCalendarData()}
              className="shrink-0 rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-700"
            >
              Thử lại
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm text-ink-700 shadow-lift"
          >
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-ink-400" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded-md p-1 text-ink-400 hover:bg-frost hover:text-ink-900"
              aria-label="Đóng thông báo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex gap-6">
            <div className="hidden w-72 shrink-0 space-y-3 lg:block">
              <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
              <div className="h-32 animate-pulse rounded-2xl bg-white/70" />
            </div>
            <div className="flex h-[70vh] flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-white shadow-lift">
              <img src="/logo.png" alt="" className="h-20 w-20 animate-pulse object-contain" />
              <p className="text-sm font-medium text-ink-400">Đang mở lịch của bạn…</p>
            </div>
          </div>
        ) : (
          <div className="flex gap-6">
            <aside className="hidden w-72 shrink-0 lg:block">
              <div className="sticky top-[4.75rem] max-h-[calc(100vh-5.5rem)] overflow-y-auto pb-4 pr-1">
                {sidebarContent}
              </div>
            </aside>

            <CalendarView
              displayEvents={displayEvents}
              onDateSelect={(range) => openCreateModal(range)}
              onEventClick={(evt, isRecurring, occurrence) =>
                openEditModal(evt, isRecurring, occurrence ?? null)
              }
              onEventTimeChange={handleEventTimeChange}
              onRecurringDragNotice={(msg) => setNotice(msg)}
              focusDate={focusDate}
              onViewDateChange={setViewDate}
            />
          </div>
        )}

        {!loading && (
          <div className="mt-6 lg:hidden">
            <UpcomingEvents
              displayEvents={displayEvents}
              onSelectEvent={(evt, isRecurring, occurrence) =>
                openEditModal(evt, isRecurring, occurrence ?? null)
              }
            />
          </div>
        )}
      </main>

      {/* Phone: side panel as a drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Lịch">
          <button
            type="button"
            className="absolute inset-0 bg-ink-900/40"
            aria-label="Đóng"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-sm overflow-y-auto bg-frost p-4 shadow-lift">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-xl font-bold text-ink-900">Lịch</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-2 text-ink-500 hover:bg-white"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Phone: floating create button */}
      <button
        type="button"
        onClick={() => openCreateModal(null)}
        className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-ink-900 text-white shadow-lift transition hover:bg-ink-700 sm:hidden"
        aria-label="Tạo sự kiện"
      >
        <Plus className="h-6 w-6" />
      </button>

      <EventModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        event={modalState.event}
        isRecurringInstance={modalState.isRecurringInstance}
        selectedOccurrence={modalState.selectedOccurrence}
        initialRange={modalState.initialRange}
        calendars={calendars}
        onClose={() => setModalState(CLOSED_MODAL)}
        onCreateEvent={handleCreateEvent}
        onUpdateEvent={handleUpdateEvent}
        onDeleteEvent={handleDeleteEvent}
      />
    </div>
  );
};
