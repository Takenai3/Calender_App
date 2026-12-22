import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, Info, Plus, Trash2, X } from 'lucide-react';
import { BulkDeletePartialError, calendarApi } from '../api/calendarApi';
import { BulkDeleteConfirmModal } from '../components/calendar/BulkDeleteConfirmModal';
import {
  CalendarView,
  SelectedDateRange,
  VisibleDateRange
} from '../components/calendar/CalendarView';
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
import {
  filterEventIdsBySeriesKey,
  filterEventIdsInDateRange,
  getDistinctTitleGroups,
  getEventLocalDateKeys,
  summarizeSelectedEvents
} from '../utils/bulkSelectionUtils';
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

  // Multi-select & bulk delete state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [lastSelectedEventId, setLastSelectedEventId] = useState<string | null>(null);
  const [visibleRange, setVisibleRange] = useState<VisibleDateRange | null>(null);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Escape exits selection mode when confirmation modal is not open
  useEffect(() => {
    if (!selectionMode || showBulkDeleteConfirm) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectionMode(false);
        setSelectedIds(new Set());
        setLastSelectedEventId(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectionMode, showBulkDeleteConfirm]);

  // Auto-prune stale selected IDs whenever events list changes
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(events.map((evt) => evt.id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [events]);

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

  // Map YYYY-MM-DD -> filtered event IDs for day-cell / day-header checkboxes
  const dayEventIdsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const evt of filteredEvents) {
      const dateKeys = getEventLocalDateKeys(evt);
      for (const key of dateKeys) {
        const list = map.get(key);
        if (list) {
          list.push(evt.id);
        } else {
          map.set(key, [evt.id]);
        }
      }
    }
    return map;
  }, [filteredEvents]);

  const titleGroups = useMemo(() => {
    if (!selectionMode || !rangeStart || !rangeEnd) return [];
    return getDistinctTitleGroups(filteredEvents, rangeStart, rangeEnd);
  }, [selectionMode, filteredEvents, rangeStart, rangeEnd]);

  const selectedSummary = useMemo(
    () => summarizeSelectedEvents(events, selectedIds),
    [events, selectedIds]
  );

  const sameTitleTarget = useMemo(() => {
    if (!selectionMode || selectedIds.size === 0) return null;
    if (lastSelectedEventId && selectedIds.has(lastSelectedEventId)) {
      const evt = events.find((e) => e.id === lastSelectedEventId);
      if (evt) {
        return { title: evt.title.trim(), calendarId: evt.calendarId };
      }
    }
    if (selectedSummary.groups.length === 1) {
      const sole = selectedSummary.items[0];
      if (sole) {
        return { title: sole.title.trim(), calendarId: sole.calendarId };
      }
    }
    return null;
  }, [selectionMode, selectedIds, lastSelectedEventId, events, selectedSummary]);

  const handleVisibleRangeChange = useCallback((range: VisibleDateRange) => {
    setVisibleRange(range);
    setRangeStart(range.startDate);
    setRangeEnd(range.endDate);
  }, []);

  const handleToggleSelectionMode = useCallback(() => {
    setSelectionMode((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedIds(new Set());
        setLastSelectedEventId(null);
        setShowBulkDeleteConfirm(false);
        setBulkDeleteError(null);
      }
      return next;
    });
  }, []);

  const handleToggleEventSelect = useCallback((eventId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
        setLastSelectedEventId(eventId);
      }
      return next;
    });
  }, []);

  const handleToggleDaySelect = useCallback(
    (dateKey: string) => {
      const eventIds = dayEventIdsMap.get(dateKey) ?? [];
      if (eventIds.length === 0) return;
      setSelectedIds((prev) => {
        const allSelected = eventIds.every((id) => prev.has(id));
        const next = new Set(prev);
        if (allSelected) {
          for (const id of eventIds) next.delete(id);
        } else {
          for (const id of eventIds) next.add(id);
          setLastSelectedEventId(eventIds[eventIds.length - 1]);
        }
        return next;
      });
    },
    [dayEventIdsMap]
  );

  const handleSelectVisibleRange = useCallback(() => {
    if (!visibleRange) return;
    const ids = filterEventIdsInDateRange(
      filteredEvents,
      visibleRange.startDate,
      visibleRange.endDate
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, [filteredEvents, visibleRange]);

  const handleSelectDateRange = useCallback(() => {
    if (!rangeStart || !rangeEnd) return;
    const ids = filterEventIdsInDateRange(filteredEvents, rangeStart, rangeEnd);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, [filteredEvents, rangeStart, rangeEnd]);

  const handleSelectSameTitle = useCallback(() => {
    if (!sameTitleTarget) return;
    const ids = filterEventIdsBySeriesKey(
      filteredEvents,
      sameTitleTarget.calendarId,
      sameTitleTarget.title,
      rangeStart || undefined,
      rangeEnd || undefined
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, [filteredEvents, sameTitleTarget, rangeStart, rangeEnd]);

  const handleToggleTitleGroupChip = useCallback((groupEventIds: string[]) => {
    if (groupEventIds.length === 0) return;
    setSelectedIds((prev) => {
      const allSelected = groupEventIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of groupEventIds) next.delete(id);
      } else {
        for (const id of groupEventIds) next.add(id);
        setLastSelectedEventId(groupEventIds[groupEventIds.length - 1]);
      }
      return next;
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setLastSelectedEventId(null);
  }, []);

  const handleConfirmBulkDelete = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsBulkDeleting(true);
    setBulkDeleteError(null);
    try {
      const result = await calendarApi.bulkDeleteEvents(ids);
      const [freshEvents, freshNotifs] = await Promise.all([
        calendarApi.getEvents(),
        calendarApi.getNotifications()
      ]);
      setEvents(freshEvents);
      setNotifications(freshNotifs);
      setShowBulkDeleteConfirm(false);
      setSelectionMode(false);
      setSelectedIds(new Set());
      setLastSelectedEventId(null);
      setNotice(`Đã xóa thành công ${result.deletedCount} sự kiện`);
    } catch (err) {
      if (err instanceof BulkDeletePartialError && err.deletedCount > 0) {
        try {
          const [freshEvents, freshNotifs] = await Promise.all([
            calendarApi.getEvents(),
            calendarApi.getNotifications()
          ]);
          setEvents(freshEvents);
          setNotifications(freshNotifs);
        } catch {
          // Keep original partial-delete error visible even if refetch fails
        }
      }
      setBulkDeleteError(
        err instanceof Error
          ? err.message
          : 'Không thể xóa hàng loạt sự kiện. Vui lòng thử lại.'
      );
    } finally {
      setIsBulkDeleting(false);
    }
  }, [selectedIds]);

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

      <main
        className={`mx-auto max-w-[1600px] px-3 pt-2 sm:px-6 ${
          selectionMode ? 'pb-44 sm:pb-36' : 'pb-24 lg:pb-6'
        }`}
      >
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
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              dayEventIdsMap={dayEventIdsMap}
              onToggleSelectionMode={handleToggleSelectionMode}
              onToggleSelectEvent={handleToggleEventSelect}
              onToggleSelectDate={handleToggleDaySelect}
              onVisibleRangeChange={handleVisibleRangeChange}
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

      {/* Floating Selection Action Bar (shown when selectionMode is active) */}
      {selectionMode && (
        <div
          role="region"
          aria-label="Thanh công cụ chọn nhiều sự kiện"
          className="fixed inset-x-2 bottom-3 z-40 mx-auto max-w-5xl rounded-2xl border border-line bg-white p-3 shadow-lift sm:inset-x-4 sm:bottom-4 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700 sm:text-sm">
                <CheckSquare className="h-4 w-4 shrink-0" />
                Đã chọn {selectedIds.size} sự kiện
              </span>

              {visibleRange && (
                <button
                  type="button"
                  onClick={handleSelectVisibleRange}
                  className="rounded-lg bg-frost px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-ink-100"
                >
                  {visibleRange.viewType === 'timeGridDay'
                    ? 'Chọn cả ngày'
                    : visibleRange.viewType === 'timeGridWeek'
                      ? 'Chọn cả tuần'
                      : 'Chọn cả tháng'}
                </button>
              )}

              {sameTitleTarget && (
                <button
                  type="button"
                  onClick={handleSelectSameTitle}
                  className="max-w-[220px] truncate rounded-lg bg-frost px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-ink-100"
                  title={`Chọn tất cả sự kiện cùng tên "${sameTitleTarget.title}" trong khoảng ngày`}
                >
                  Chọn cùng tên (&ldquo;{sameTitleTarget.title}&rdquo;)
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={selectedIds.size === 0}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-500 transition hover:bg-frost hover:text-ink-900 disabled:opacity-40"
              >
                Bỏ chọn
              </button>
              <button
                type="button"
                onClick={handleToggleSelectionMode}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-500 transition hover:bg-frost hover:text-ink-900"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkDeleteError(null);
                  setShowBulkDeleteConfirm(true);
                }}
                disabled={selectedIds.size === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Xóa ({selectedIds.size})
              </button>
            </div>
          </div>

          {/* Date range picker & distinct title chips */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
              <label className="flex items-center gap-1">
                <span className="font-medium text-ink-500">Từ ngày</span>
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="rounded-lg border border-line bg-frost px-2 py-1 text-xs font-medium tabular-nums text-ink-800 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-400/30"
                />
              </label>
              <label className="flex items-center gap-1">
                <span className="font-medium text-ink-500">Đến ngày</span>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="rounded-lg border border-line bg-frost px-2 py-1 text-xs font-medium tabular-nums text-ink-800 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-400/30"
                />
              </label>
              <button
                type="button"
                onClick={handleSelectDateRange}
                disabled={!rangeStart || !rangeEnd}
                className="rounded-lg bg-ink-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-ink-700 disabled:opacity-40"
              >
                Chọn tất cả trong khoảng
              </button>
            </div>

            {titleGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-ink-400">Theo tên:</span>
                {titleGroups.map((group) => {
                  const allGroupSelected = group.ids.every((id) => selectedIds.has(id));
                  return (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => handleToggleTitleGroupChip(group.ids)}
                      className={`max-w-[180px] truncate rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                        allGroupSelected
                          ? 'bg-brand-600 text-white'
                          : 'bg-frost text-ink-700 hover:bg-ink-100'
                      }`}
                      title={`${group.title} (${group.count} sự kiện)`}
                    >
                      {group.title} ({group.count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phone: floating create button (hidden while selection bar is active) */}
      {!selectionMode && (
        <button
          type="button"
          onClick={() => openCreateModal(null)}
          className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-ink-900 text-white shadow-lift transition hover:bg-ink-700 sm:hidden"
          aria-label="Tạo sự kiện"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      <BulkDeleteConfirmModal
        isOpen={showBulkDeleteConfirm}
        summary={selectedSummary}
        isDeleting={isBulkDeleting}
        error={bulkDeleteError}
        onToggleItem={handleToggleEventSelect}
        onClose={() => {
          if (!isBulkDeleting) {
            setShowBulkDeleteConfirm(false);
            setBulkDeleteError(null);
          }
        }}
        onConfirm={handleConfirmBulkDelete}
      />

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
