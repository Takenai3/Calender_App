import React, { useState } from 'react';
import { Check, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Calendar, CreateCalendarPayload, UpdateCalendarPayload } from '../../types/models';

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

interface SidebarCalendarsProps {
  calendars: Calendar[];
  onCreateCalendar: (payload: CreateCalendarPayload) => Promise<void>;
  onUpdateCalendar: (id: string, payload: UpdateCalendarPayload) => Promise<void>;
  onDeleteCalendar: (id: string) => Promise<void>;
}

interface CalendarFormState {
  name: string;
  description: string;
  color: string;
  isDefault: boolean;
}

const DEFAULT_FORM_STATE: CalendarFormState = {
  name: '',
  description: '',
  color: '#4E78D8',
  isDefault: false
};

export const SidebarCalendars: React.FC<SidebarCalendarsProps> = ({
  calendars,
  onCreateCalendar,
  onUpdateCalendar,
  onDeleteCalendar
}) => {
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingCalendarId, setEditingCalendarId] = useState<string | null>(null);
  const [formState, setFormState] = useState<CalendarFormState>(DEFAULT_FORM_STATE);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyCalendarId, setBusyCalendarId] = useState<string | null>(null);

  const openCreateForm = () => {
    setFormMode('create');
    setEditingCalendarId(null);
    setFormState(DEFAULT_FORM_STATE);
    setFormError(null);
    setConfirmDeleteId(null);
  };

  const openEditForm = (cal: Calendar) => {
    setFormMode('edit');
    setEditingCalendarId(cal.id);
    setFormState({
      name: cal.name,
      description: cal.description,
      color: cal.color,
      isDefault: cal.isDefault
    });
    setFormError(null);
    setConfirmDeleteId(null);
  };

  const closeForm = () => {
    setFormMode('closed');
    setEditingCalendarId(null);
    setFormError(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formState.name.trim() === '') {
      setFormError('Nhập tên lịch để tiếp tục.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (formMode === 'create') {
        await onCreateCalendar({
          name: formState.name.trim(),
          description: formState.description.trim(),
          color: formState.color,
          isDefault: formState.isDefault,
          isVisible: true
        });
      } else if (formMode === 'edit' && editingCalendarId) {
        await onUpdateCalendar(editingCalendarId, {
          name: formState.name.trim(),
          description: formState.description.trim(),
          color: formState.color,
          isDefault: formState.isDefault
        });
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được lịch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVisibility = async (cal: Calendar) => {
    setBusyCalendarId(cal.id);
    try {
      await onUpdateCalendar(cal.id, { isVisible: !cal.isVisible });
    } finally {
      setBusyCalendarId(null);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setBusyCalendarId(id);
    try {
      await onDeleteCalendar(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyCalendarId(null);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100';

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h3 className="font-display text-lg font-bold text-ink-900">Lịch của tôi</h3>
        {formMode === 'closed' && (
          <button
            type="button"
            onClick={openCreateForm}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-ink-600 transition hover:bg-white hover:text-ink-900"
          >
            <Plus className="h-4 w-4" />
            Thêm lịch
          </button>
        )}
      </div>

      {formMode !== 'closed' && (
        <form
          onSubmit={(e) => void handleFormSubmit(e)}
          className="mb-3 space-y-3 rounded-xl bg-white p-3 shadow-lift"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink-900">
              {formMode === 'create' ? 'Lịch mới' : 'Sửa lịch'}
            </span>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-md p-1 text-ink-400 hover:bg-frost hover:text-ink-900"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-700">{formError}</p>
          )}

          <input
            type="text"
            value={formState.name}
            onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Tên lịch, ví dụ: Câu lạc bộ"
            aria-label="Tên lịch"
            className={inputClass}
          />

          <input
            type="text"
            value={formState.description}
            onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Mô tả ngắn (không bắt buộc)"
            aria-label="Mô tả"
            className={inputClass}
          />

          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setFormState((prev) => ({ ...prev, color: hex }))}
                className="flex h-6 w-6 items-center justify-center rounded-full transition hover:scale-110"
                style={{ backgroundColor: hex }}
                aria-label={`Màu ${hex}`}
                aria-pressed={formState.color === hex}
              >
                {formState.color === hex && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
            <input
              type="color"
              value={formState.color}
              onChange={(e) => setFormState((prev) => ({ ...prev, color: e.target.value }))}
              className="h-6 w-7 cursor-pointer rounded border border-line bg-white p-0"
              title="Chọn màu khác"
              aria-label="Chọn màu khác"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
            <input
              type="checkbox"
              checked={formState.isDefault}
              onChange={(e) => setFormState((prev) => ({ ...prev, isDefault: e.target.checked }))}
              className="h-4 w-4 rounded border-line accent-[#262230]"
            />
            Dùng làm lịch mặc định
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-600 hover:bg-frost"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-ink-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-50"
            >
              {submitting ? 'Đang lưu…' : formMode === 'create' ? 'Tạo lịch' : 'Lưu lịch'}
            </button>
          </div>
        </form>
      )}

      <ul className="space-y-0.5">
        {calendars.map((cal) => (
          <li key={cal.id}>
            <div className="group flex items-center gap-1 rounded-xl px-1 transition hover:bg-white">
              <button
                type="button"
                disabled={busyCalendarId === cal.id}
                onClick={() => void handleToggleVisibility(cal)}
                aria-pressed={cal.isVisible}
                title={cal.isVisible ? 'Ẩn lịch này' : 'Hiện lịch này'}
                className="flex min-w-0 flex-1 items-center gap-3 px-1 py-2 text-left"
              >
                <span
                  className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md transition"
                  style={{
                    backgroundColor: cal.isVisible ? cal.color : 'transparent',
                    boxShadow: `inset 0 0 0 2px ${cal.color}`
                  }}
                >
                  {cal.isVisible && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                </span>
                <span
                  className={`truncate text-sm font-medium ${
                    cal.isVisible ? 'text-ink-900' : 'text-ink-400 line-through decoration-ink-300'
                  }`}
                >
                  {cal.name}
                </span>
                {cal.isDefault && (
                  <span className="shrink-0 rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-500">
                    Mặc định
                  </span>
                )}
                {!cal.isVisible && <EyeOff className="h-3.5 w-3.5 shrink-0 text-ink-300" />}
              </button>

              <div className="flex shrink-0 items-center opacity-100 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                <button
                  type="button"
                  onClick={() => openEditForm(cal)}
                  className="rounded-md p-1.5 text-ink-400 hover:bg-frost hover:text-ink-900"
                  title="Sửa lịch"
                  aria-label={`Sửa lịch ${cal.name}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {!cal.isDefault && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId((prev) => (prev === cal.id ? null : cal.id))}
                    className="rounded-md p-1.5 text-ink-400 hover:bg-brand-50 hover:text-brand-600"
                    title="Xóa lịch"
                    aria-label={`Xóa lịch ${cal.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {confirmDeleteId === cal.id && (
              <div className="mx-1 mb-2 mt-1 rounded-xl bg-white p-3 text-sm shadow-lift">
                <p className="text-ink-700">
                  Xóa lịch <strong>{cal.name}</strong> cùng toàn bộ sự kiện trong lịch này?
                </p>
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-lg px-3 py-1.5 font-medium text-ink-600 hover:bg-frost"
                  >
                    Giữ lại
                  </button>
                  <button
                    type="button"
                    disabled={busyCalendarId === cal.id}
                    onClick={() => void handleConfirmDelete(cal.id)}
                    className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {busyCalendarId === cal.id ? 'Đang xóa…' : 'Xóa lịch'}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
