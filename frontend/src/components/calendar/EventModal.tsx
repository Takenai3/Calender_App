import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Clock,
  MapPin,
  Plus,
  Repeat,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { calendarApi } from '../../api/calendarApi';
import {
  AttendeeStatus,
  Calendar,
  CreateEventPayload,
  Event,
  EventAttendee,
  RecurrenceFrequency,
  RecurrenceRule,
  UpdateEventPayload
} from '../../types/models';
import {
  formatDateOnly,
  fromFormInputValue,
  toFormInputValue
} from '../../utils/dateUtils';
import { ATTENDEE_STATUS_LABELS, categoryLabel } from '../../utils/labels';
import { SelectedDateRange } from './CalendarView';

const PRESET_CATEGORIES = ['Meeting', 'Work', 'Personal', 'Health', 'Study', 'General'];
const PRESET_REMINDERS = [
  { minutes: 5, label: '5 phút' },
  { minutes: 10, label: '10 phút' },
  { minutes: 15, label: '15 phút' },
  { minutes: 30, label: '30 phút' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 1440, label: '1 ngày' }
];
const PRESET_COLORS = [
  '#B92D3B',
  '#E07A2E',
  '#E9A92B',
  '#3C9D6B',
  '#2F8FA8',
  '#4E78D8',
  '#7B5CC9',
  '#5C5570'
];

interface EventModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  event: Event | null;
  isRecurringInstance: boolean;
  selectedOccurrence?: SelectedDateRange | null;
  initialRange: SelectedDateRange | null;
  calendars: Calendar[];
  onClose: () => void;
  onCreateEvent: (payload: CreateEventPayload) => Promise<void>;
  onUpdateEvent: (id: string, payload: UpdateEventPayload) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

function formatOccurrenceRangeVi(range: SelectedDateRange): string {
  if (range.isAllDay) {
    const fmtDate = (isoDate: string) => {
      const parts = isoDate.split('-');
      return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate;
    };
    return range.startTime === range.endTime
      ? `Cả ngày ${fmtDate(range.startTime)}`
      : `Cả ngày ${fmtDate(range.startTime)} → ${fmtDate(range.endTime)}`;
  }

  const start = new Date(range.startTime);
  const end = new Date(range.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${range.startTime} → ${range.endTime}`;
  }

  const dayFmt = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timeFmt = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  const startDay = dayFmt.format(start);
  const endDay = dayFmt.format(end);
  if (startDay === endDay) {
    return `${timeFmt.format(start)} – ${timeFmt.format(end)}, ${startDay}`;
  }
  return `${timeFmt.format(start)} ${startDay} → ${timeFmt.format(end)} ${endDay}`;
}

type RecurrenceOption = 'NONE' | RecurrenceFrequency;
type RecurrenceEndMode = 'count' | 'endDate' | 'never';

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  mode,
  event,
  isRecurringInstance,
  selectedOccurrence,
  initialRange,
  calendars,
  onClose,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent
}) => {
  const [title, setTitle] = useState('');
  const [calendarId, setCalendarId] = useState('');
  const [category, setCategory] = useState('Work');
  const [color, setColor] = useState('#3b82f6');
  const [isAllDay, setIsAllDay] = useState(false);
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceOption>('NONE');
  const [recurrenceEndMode, setRecurrenceEndMode] = useState<RecurrenceEndMode>('count');
  const [recurrenceCount, setRecurrenceCount] = useState<string>('5');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState<string>('');

  const [reminderMinutes, setReminderMinutes] = useState<number[]>([15]);
  const [customReminderInput, setCustomReminderInput] = useState('');

  const [attendees, setAttendees] = useState<EventAttendee[]>([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [newAttendeeEmail, setNewAttendeeEmail] = useState('');
  const [attendeeError, setAttendeeError] = useState<string | null>(null);
  const [attendeeBusy, setAttendeeBusy] = useState(false);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setValidationError(null);
    setAttendeeError(null);
    setConfirmingDelete(false);
    setCustomReminderInput('');
    setNewAttendeeEmail('');

    if (mode === 'edit' && event) {
      setTitle(event.title);
      setCalendarId(event.calendarId);
      setCategory(event.category || 'General');
      setColor(event.color || '#3b82f6');
      setIsAllDay(event.isAllDay);
      setStartInput(toFormInputValue(event.startTime, event.isAllDay));
      setEndInput(toFormInputValue(event.endTime, event.isAllDay));
      setLocation(event.location);
      setDescription(event.description);

      if (event.recurrence) {
        setRecurrenceFreq(event.recurrence.frequency);
        if (event.recurrence.endDate) {
          setRecurrenceEndMode('endDate');
          setRecurrenceEndDate(formatDateOnly(event.recurrence.endDate));
          setRecurrenceCount(String(event.recurrence.count ?? 5));
        } else if (event.recurrence.count !== undefined) {
          setRecurrenceEndMode('count');
          setRecurrenceCount(String(event.recurrence.count));
          setRecurrenceEndDate('');
        } else {
          setRecurrenceEndMode('never');
          setRecurrenceCount('5');
          setRecurrenceEndDate('');
        }
      } else {
        setRecurrenceFreq('NONE');
        setRecurrenceEndMode('count');
        setRecurrenceCount('5');
        setRecurrenceEndDate('');
      }

      setReminderMinutes([...event.reminderMinutes]);
      return;
    }

    // Create mode defaults
    const defaultCal = calendars.find((c) => c.isDefault) ?? calendars[0];
    setTitle('');
    setCalendarId(defaultCal?.id ?? '');
    setCategory('Work');
    setColor(defaultCal?.color ?? '#3b82f6');
    setLocation('');
    setDescription('');
    setRecurrenceFreq('NONE');
    setRecurrenceEndMode('count');
    setRecurrenceCount('5');
    setRecurrenceEndDate('');
    setReminderMinutes([15]);
    setAttendees([]);

    if (initialRange) {
      setIsAllDay(initialRange.isAllDay);
      setStartInput(toFormInputValue(initialRange.startTime, initialRange.isAllDay));
      setEndInput(toFormInputValue(initialRange.endTime, initialRange.isAllDay));
    } else {
      const now = new Date();
      now.setMinutes(0, 0, 0);
      const startDefault = new Date(now.getTime() + 60 * 60 * 1000);
      const endDefault = new Date(startDefault.getTime() + 60 * 60 * 1000);
      setIsAllDay(false);
      setStartInput(toFormInputValue(startDefault.toISOString(), false));
      setEndInput(toFormInputValue(endDefault.toISOString(), false));
    }
  }, [isOpen, mode, event, initialRange, calendars]);

  // Load attendees when editing an existing event
  useEffect(() => {
    if (!isOpen || mode !== 'edit' || !event) {
      setAttendees([]);
      return;
    }

    let cancelled = false;
    setAttendeesLoading(true);
    calendarApi
      .getAttendees(event.id)
      .then((list) => {
        if (!cancelled) {
          setAttendees(list);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAttendeeError(
            err instanceof Error ? err.message : 'Chưa tải được danh sách người tham dự. Đóng rồi mở lại sự kiện để thử lại.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAttendeesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, event]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const startDateKey = startInput ? startInput.slice(0, 10) : '';
  const startDateUtcMs = startDateKey ? Date.parse(`${startDateKey}T00:00:00Z`) : NaN;
  const maxRecurrenceEndDateKey = Number.isFinite(startDateUtcMs)
    ? new Date(startDateUtcMs + 30 * 86_400_000).toISOString().slice(0, 10)
    : '';
  const maxRecurrenceEndDateLabel = maxRecurrenceEndDateKey
    ? `${maxRecurrenceEndDateKey.slice(8, 10)}/${maxRecurrenceEndDateKey.slice(5, 7)}/${maxRecurrenceEndDateKey.slice(0, 4)}`
    : '';
  const isRecurrenceEndDateOverLimit =
    recurrenceFreq !== 'NONE' &&
    recurrenceEndMode === 'endDate' &&
    Boolean(recurrenceEndDate) &&
    Boolean(maxRecurrenceEndDateKey) &&
    recurrenceEndDate > maxRecurrenceEndDateKey;
  const isRecurrenceCountOverLimit =
    recurrenceFreq !== 'NONE' &&
    recurrenceEndMode === 'count' &&
    Number(recurrenceCount) > 31;

  const handleCalendarChange = (nextCalendarId: string) => {
    setCalendarId(nextCalendarId);
    if (mode === 'create') {
      const selected = calendars.find((c) => c.id === nextCalendarId);
      if (selected) {
        setColor(selected.color);
      }
    }
  };

  const handleToggleAllDay = (nextAllDay: boolean) => {
    setIsAllDay(nextAllDay);
    if (nextAllDay) {
      const startDate = startInput ? startInput.slice(0, 10) : formatDateOnly(new Date());
      const endDate = endInput ? endInput.slice(0, 10) : startDate;
      setStartInput(startDate);
      setEndInput(endDate < startDate ? startDate : endDate);
    } else {
      const startBase = startInput ? startInput.slice(0, 10) : formatDateOnly(new Date());
      const endBase = endInput ? endInput.slice(0, 10) : startBase;
      setStartInput(`${startBase}T09:00`);
      setEndInput(`${endBase}T10:00`);
    }
  };

  const togglePresetReminder = (minutes: number) => {
    setReminderMinutes((prev) =>
      prev.includes(minutes)
        ? prev.filter((item) => item !== minutes)
        : [...prev, minutes].sort((a, b) => a - b)
    );
  };

  const handleAddCustomReminder = () => {
    const parsed = Number(customReminderInput);
    if (!Number.isFinite(parsed) || parsed < 0 || customReminderInput.trim() === '') {
      return;
    }
    const rounded = Math.round(parsed);
    if (!reminderMinutes.includes(rounded)) {
      setReminderMinutes((prev) => [...prev, rounded].sort((a, b) => a - b));
    }
    setCustomReminderInput('');
  };

  const handleAddAttendee = async () => {
    if (!event) return;
    const trimmed = newAttendeeEmail.trim();
    if (!trimmed) {
      setAttendeeError('Nhập email người tham dự để thêm.');
      return;
    }

    setAttendeeBusy(true);
    setAttendeeError(null);
    try {
      const created = await calendarApi.addAttendee({
        eventId: event.id,
        email: trimmed
      });
      setAttendees((prev) => [...prev, created]);
      setNewAttendeeEmail('');
    } catch (err) {
      setAttendeeError(err instanceof Error ? err.message : 'Chưa thêm được người tham dự. Kiểm tra email rồi thử lại.');
    } finally {
      setAttendeeBusy(false);
    }
  };

  const handleAttendeeStatusChange = async (id: string, status: AttendeeStatus) => {
    setAttendeeBusy(true);
    setAttendeeError(null);
    try {
      const updated = await calendarApi.updateAttendeeStatus(id, status);
      setAttendees((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setAttendeeError(err instanceof Error ? err.message : 'Chưa đổi được trạng thái. Thử lại sau giây lát.');
    } finally {
      setAttendeeBusy(false);
    }
  };

  const handleDeleteAttendee = async (id: string) => {
    setAttendeeBusy(true);
    setAttendeeError(null);
    try {
      await calendarApi.deleteAttendee(id);
      setAttendees((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setAttendeeError(err instanceof Error ? err.message : 'Chưa xóa được người tham dự. Thử lại sau giây lát.');
    } finally {
      setAttendeeBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (title.trim() === '') {
      setValidationError('Tiêu đề sự kiện không được để trống.');
      return;
    }

    if (!calendarId) {
      setValidationError('Chọn lịch cho sự kiện.');
      return;
    }

    if (!startInput || !endInput) {
      setValidationError('Chọn cả thời gian bắt đầu và kết thúc.');
      return;
    }

    let normalizedStart: string;
    let normalizedEnd: string;
    try {
      normalizedStart = fromFormInputValue(startInput, isAllDay);
      normalizedEnd = fromFormInputValue(endInput, isAllDay);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Thời gian không hợp lệ.');
      return;
    }

    if (isAllDay) {
      if (normalizedEnd < normalizedStart) {
        setValidationError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
        return;
      }
    } else if (new Date(normalizedEnd).getTime() < new Date(normalizedStart).getTime()) {
      setValidationError('Thời gian kết thúc phải lớn hơn hoặc bằng thời gian bắt đầu.');
      return;
    }

    let recurrence: RecurrenceRule | null = null;
    const allowRecurrenceInput = mode === 'create' || Boolean(event?.recurrence);
    if (allowRecurrenceInput && recurrenceFreq !== 'NONE') {
      if (recurrenceEndMode === 'count') {
        const parsedCount = Number(recurrenceCount);
        if (!Number.isInteger(parsedCount) || parsedCount < 1) {
          setValidationError('Số lần lặp lại phải là số nguyên dương.');
          return;
        }
        if (parsedCount > 31) {
          setValidationError('Số ngày lặp lại tối đa là 31 ngày (tối đa 1 tháng).');
          return;
        }
        recurrence = { frequency: recurrenceFreq, count: parsedCount };
      } else if (recurrenceEndMode === 'endDate') {
        if (!recurrenceEndDate) {
          setValidationError('Chọn ngày kết thúc cho chuỗi lặp lại.');
          return;
        }
        const normalizedEndDate = formatDateOnly(recurrenceEndDate);
        const startDateKey = startInput.slice(0, 10);
        const startMs = Date.parse(`${startDateKey}T00:00:00Z`);
        const endMs = Date.parse(`${normalizedEndDate}T00:00:00Z`);
        if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
          const inclusiveDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
          if (inclusiveDays < 1) {
            setValidationError('Ngày kết thúc lặp lại phải lớn hơn hoặc bằng ngày bắt đầu.');
            return;
          }
          if (inclusiveDays > 31) {
            setValidationError('Chuỗi lặp lại tối đa 31 ngày (tối đa 1 tháng) tính từ ngày bắt đầu.');
            return;
          }
        }
        recurrence = {
          frequency: recurrenceFreq,
          endDate: normalizedEndDate
        };
      } else {
        recurrence = { frequency: recurrenceFreq };
      }
    }

    const payload: CreateEventPayload = {
      calendarId,
      title: title.trim(),
      description: description.trim(),
      startTime: normalizedStart,
      endTime: normalizedEnd,
      isAllDay,
      location: location.trim(),
      color,
      category: category.trim() || 'General',
      recurrence,
      reminderMinutes
    };

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await onCreateEvent(payload);
      } else if (event) {
        await onUpdateEvent(event.id, payload as UpdateEventPayload);
      }
      onClose();
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Chưa lưu được sự kiện. Kiểm tra kết nối mạng rồi bấm lưu lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!event) return;
    setSubmitting(true);
    setValidationError(null);
    try {
      await onDeleteEvent(event.id);
      onClose();
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Chưa xóa được sự kiện. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:max-h-[90vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pb-2 pt-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span
              className="h-4 w-4 rounded-full ring-4 ring-frost"
              style={{ backgroundColor: color }}
            />
            <h2 id="event-modal-title" className="font-display text-2xl font-bold text-ink-900">
              {mode === 'create' ? 'Sự kiện mới' : 'Sửa sự kiện'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form
          id="event-modal-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-4 overflow-y-auto px-6 py-5"
        >
          {isRecurringInstance && mode === 'edit' && Boolean(event?.recurrence) && (
            <div className="flex items-start gap-2 rounded-xl border border-line bg-frost px-3.5 py-2.5 text-xs text-ink-800">
              <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
              <div className="space-y-1">
                {selectedOccurrence && (
                  <p className="font-semibold text-ink-900">
                    Buổi đang chọn: {formatOccurrenceRangeVi(selectedOccurrence)}
                  </p>
                )}
                <p>
                  Bạn đang chỉnh sửa <strong>chuỗi sự kiện lặp gốc</strong>. Các ô thời gian bên
                  dưới là lịch của buổi đầu tiên; mọi thay đổi sẽ áp dụng cho cả chuỗi mà không làm
                  mất các buổi trước đó.
                </p>
              </div>
            </div>
          )}

          {validationError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="mb-1 block text-sm font-semibold text-ink-700">
              Tiêu đề
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Họp nhóm bài tập lớn"
              className="w-full rounded-xl border border-line px-3 py-2 text-sm text-ink-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {/* Calendar & Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-ink-700">
                Lịch
              </label>
              <select
                value={calendarId}
                onChange={(e) => handleCalendarChange(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {calendars.map((cal) => (
                  <option key={cal.id} value={cal.id}>
                    {cal.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-ink-700">
                Danh mục
              </label>
              <select
                value={PRESET_CATEGORIES.includes(category) ? category : 'General'}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {PRESET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {categoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* All-day toggle & Date/Time */}
          <div className="rounded-xl border border-line bg-frost p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                <Clock className="h-3.5 w-3.5 text-ink-500" />
                Thời gian
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-700">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => handleToggleAllDay(e.target.checked)}
                  className="rounded border-ink-300 text-ink-500 focus:ring-brand-300"
                />
                Cả ngày
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-ink-500">
                  {recurrenceFreq !== 'NONE' ? 'Bắt đầu (mỗi buổi)' : 'Bắt đầu'}
                </label>
                <input
                  type={isAllDay ? 'date' : 'datetime-local'}
                  value={startInput}
                  onChange={(e) => setStartInput(e.target.value)}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-500">
                  {recurrenceFreq !== 'NONE' ? 'Kết thúc (mỗi buổi)' : 'Kết thúc'}
                </label>
                <input
                  type={isAllDay ? 'date' : 'datetime-local'}
                  value={endInput}
                  onChange={(e) => setEndInput(e.target.value)}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>
            {recurrenceFreq !== 'NONE' && (
              <p className="mt-2 text-[11px] text-ink-500">
                Đây là giờ bắt đầu và kết thúc của <strong>từng buổi riêng lẻ</strong>; ngày dừng
                chuỗi lặp cấu hình ở mục <strong>Kết thúc lặp lại</strong> bên dưới.
              </p>
            )}
          </div>

          {/* Location & Color */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-sm font-semibold text-ink-700">
                <MapPin className="h-3.5 w-3.5 text-ink-400" />
                Địa điểm
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Phòng học, link Meet"
                className="w-full rounded-xl border border-line px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-ink-700">
                Màu
              </label>
              <div className="flex flex-wrap items-center gap-2 py-1.5">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      color === hex ? 'scale-110 border-ink-900' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Chọn màu ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border border-line bg-white p-0"
                />
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="mb-1 block text-sm font-semibold text-ink-700">
              Ghi chú
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nội dung, tài liệu cần chuẩn bị"
              className="w-full rounded-xl border border-line px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {/* Recurrence (shown when creating, or when editing a legacy master recurring event) */}
          {(mode === 'create' || Boolean(event?.recurrence)) && (
            <div className="rounded-xl border border-line bg-frost p-3.5">
              <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                <Repeat className="h-3.5 w-3.5 text-ink-500" />
                Lặp lại
              </label>
              <div
                className={`grid grid-cols-1 gap-2.5 ${
                  recurrenceFreq === 'NONE'
                    ? 'sm:grid-cols-1'
                    : recurrenceEndMode === 'never'
                      ? 'sm:grid-cols-2'
                      : 'sm:grid-cols-3'
                }`}
              >
                <select
                  value={recurrenceFreq}
                  onChange={(e) => setRecurrenceFreq(e.target.value as RecurrenceOption)}
                  className="w-full min-w-0 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                >
                  <option value="NONE">Không lặp lại</option>
                  <option value="DAILY">Mỗi ngày</option>
                  <option value="WEEKLY">Mỗi tuần</option>
                  <option value="MONTHLY">Mỗi tháng</option>
                  <option value="YEARLY">Mỗi năm</option>
                </select>

                {recurrenceFreq !== 'NONE' && (
                  <select
                    aria-label="Kết thúc lặp lại"
                    value={recurrenceEndMode}
                    onChange={(e) =>
                      setRecurrenceEndMode(e.target.value as RecurrenceEndMode)
                    }
                    className="w-full min-w-0 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  >
                    <option value="count">Kết thúc lặp sau số lần</option>
                    <option value="endDate">Kết thúc lặp đến ngày</option>
                    <option value="never">Không kết thúc</option>
                  </select>
                )}

                {recurrenceFreq !== 'NONE' && recurrenceEndMode === 'count' && (
                  <div className="group relative min-w-0">
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={recurrenceCount}
                      onChange={(e) => setRecurrenceCount(e.target.value)}
                      title="Tối đa 31 ngày (1 tháng) cho mỗi chuỗi lặp lại"
                      className={`w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-sm tabular-nums text-ink-800 focus:outline-none focus:ring-2 ${
                        isRecurrenceCountOverLimit
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                          : 'border-line focus:border-brand-400 focus:ring-brand-100'
                      }`}
                    />
                    <div
                      role="tooltip"
                      className={`pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 w-52 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lift transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 ${
                        isRecurrenceCountOverLimit ? 'bg-red-600' : 'bg-ink-900'
                      }`}
                    >
                      {isRecurrenceCountOverLimit
                        ? 'Vượt quá giới hạn! Tối đa 31 ngày (1 tháng).'
                        : 'Giới hạn tối đa 31 ngày (1 tháng) cho mỗi chuỗi lặp.'}
                    </div>
                  </div>
                )}

                {recurrenceFreq !== 'NONE' && recurrenceEndMode === 'endDate' && (
                  <div className="group relative min-w-0">
                    <input
                      type="date"
                      min={startDateKey || undefined}
                      max={maxRecurrenceEndDateKey || undefined}
                      value={recurrenceEndDate}
                      onChange={(e) => setRecurrenceEndDate(e.target.value)}
                      title={
                        maxRecurrenceEndDateLabel
                          ? `Các ngày sau ${maxRecurrenceEndDateLabel} vượt quá giới hạn 31 ngày (1 tháng)`
                          : 'Giới hạn tối đa 31 ngày (1 tháng)'
                      }
                      className={`w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-sm tabular-nums text-ink-800 focus:outline-none focus:ring-2 ${
                        isRecurrenceEndDateOverLimit
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                          : 'border-line focus:border-brand-400 focus:ring-brand-100'
                      }`}
                    />
                    {maxRecurrenceEndDateLabel && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 w-64 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lift transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 ${
                          isRecurrenceEndDateOverLimit ? 'bg-red-600' : 'bg-ink-900'
                        }`}
                      >
                        {isRecurrenceEndDateOverLimit
                          ? `Ngày đã chọn vượt quá giới hạn 31 ngày! Chỉ hỗ trợ tối đa đến ${maxRecurrenceEndDateLabel}.`
                          : `Giới hạn tối đa 31 ngày (1 tháng): chỉ chọn được đến ${maxRecurrenceEndDateLabel}.`}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {(isRecurrenceEndDateOverLimit || isRecurrenceCountOverLimit) && (
                <div
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isRecurrenceEndDateOverLimit && maxRecurrenceEndDateLabel
                      ? `Ngày kết thúc vượt quá giới hạn 31 ngày (tối đa đến ${maxRecurrenceEndDateLabel}).`
                      : 'Số lần lặp lại vượt quá giới hạn tối đa 31 ngày (1 tháng).'}
                  </span>
                </div>
              )}
              {recurrenceFreq !== 'NONE' && (
                <p className="mt-2 text-[11px] text-ink-500">
                  Mỗi chuỗi lặp lại hỗ trợ tối đa <strong>31 ngày (1 tháng)</strong>
                  {maxRecurrenceEndDateLabel ? (
                    <>
                      {' '}
                      (tối đa đến <strong className="tabular-nums">{maxRecurrenceEndDateLabel}</strong>)
                    </>
                  ) : null}
                  , tính theo số ngày lặp của chuỗi đó để bạn chỉnh sửa hoặc xóa riêng từng ngày.
                </p>
              )}
            </div>
          )}

          {/* Reminders */}
          <div className="rounded-xl border border-line bg-frost p-3.5">
            <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-700">
              <Bell className="h-3.5 w-3.5 text-ink-500" />
              Nhắc trước
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_REMINDERS.map((preset) => {
                const active = reminderMinutes.includes(preset.minutes);
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => togglePresetReminder(preset.minutes)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      active
                        ? 'bg-ink-900 text-white shadow-sm'
                        : 'border border-line bg-white text-ink-600 hover:bg-ink-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom reminders chips + input */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {reminderMinutes
                .filter((m) => !PRESET_REMINDERS.some((p) => p.minutes === m))
                .map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-medium text-ink-800"
                  >
                    {m} phút
                    <button
                      type="button"
                      onClick={() => togglePresetReminder(m)}
                      className="hover:text-ink-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={customReminderInput}
                  onChange={(e) => setCustomReminderInput(e.target.value)}
                  placeholder="Số phút khác"
                  className="w-36 rounded-xl border border-line bg-white px-2.5 py-1 text-xs text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <button
                  type="button"
                  onClick={handleAddCustomReminder}
                  className="flex items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-100"
                >
                  <Plus className="h-3 w-3" />
                  Thêm
                </button>
              </div>
            </div>
          </div>

          {/* Attendees section (Edit mode only) */}
          {mode === 'edit' && event && (
            <div className="rounded-xl border border-line bg-frost p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                  <Users className="h-3.5 w-3.5 text-ink-500" />
                  Người tham dự ({attendees.length})
                </span>
              </div>

              {attendeeError && (
                <p className="mb-2 rounded bg-red-50 px-2.5 py-1.5 text-xs text-red-600">
                  {attendeeError}
                </p>
              )}

              <div className="mb-3 flex gap-2">
                <input
                  type="email"
                  value={newAttendeeEmail}
                  onChange={(e) => setNewAttendeeEmail(e.target.value)}
                  placeholder="Email người tham dự"
                  className="flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-xs text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <button
                  type="button"
                  disabled={attendeeBusy}
                  onClick={() => void handleAddAttendee()}
                  className="flex items-center gap-1 rounded-lg bg-ink-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-900 disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Mời
                </button>
              </div>

              {attendeesLoading ? (
                <p className="text-xs text-ink-400">Đang tải người tham dự…</p>
              ) : attendees.length === 0 ? (
                <p className="text-xs text-ink-400">Chưa mời ai. Nhập email rồi bấm Mời.</p>
              ) : (
                <ul className="space-y-1.5">
                  {attendees.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-ink-700">{att.email}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <select
                          value={att.status}
                          disabled={attendeeBusy}
                          onChange={(e) =>
                            void handleAttendeeStatusChange(
                              att.id,
                              e.target.value as AttendeeStatus
                            )
                          }
                          className="rounded border border-line bg-frost px-2 py-0.5 text-xs font-medium text-ink-700 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                        >
                          <option value="PENDING">{ATTENDEE_STATUS_LABELS.PENDING}</option>
                          <option value="ACCEPTED">{ATTENDEE_STATUS_LABELS.ACCEPTED}</option>
                          <option value="DECLINED">{ATTENDEE_STATUS_LABELS.DECLINED}</option>
                        </select>
                        <button
                          type="button"
                          disabled={attendeeBusy}
                          onClick={() => void handleDeleteAttendee(att.id)}
                          className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600"
                          title="Xóa người tham dự"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Delete confirmation box */}
          {mode === 'edit' && confirmingDelete && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
              <p className="font-semibold">
                Bạn có chắc chắn muốn xóa sự kiện &quot;{event?.title}&quot;? Hành động này sẽ xóa
                kèm người tham dự và thông báo liên quan.
              </p>
              <div className="mt-2.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-lg bg-white px-3 py-1.5 font-medium text-ink-600 hover:bg-ink-100"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmDelete()}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {submitting ? 'Đang xóa…' : 'Xóa sự kiện'}
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-line bg-frost px-6 py-3.5">
          <div>
            {mode === 'edit' && !confirmingDelete && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmingDelete(true)}
                className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Xóa sự kiện
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="event-modal-form"
              disabled={submitting}
              className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-ink-700 disabled:opacity-50"
            >
              {submitting
                ? 'Đang lưu…'
                : mode === 'create'
                  ? 'Tạo sự kiện'
                  : 'Lưu thay đổi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
