import React, { useEffect } from 'react';
import { AlertTriangle, Repeat, Trash2, X } from 'lucide-react';
import { Event } from '../../types/models';
import { SelectedEventsSummary } from '../../utils/bulkSelectionUtils';

interface BulkDeleteConfirmModalProps {
  isOpen: boolean;
  summary: SelectedEventsSummary;
  isDeleting: boolean;
  error: string | null;
  onToggleItem: (eventId: string) => void;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

function formatPreviewTime(evt: Event): string {
  if (evt.isAllDay) {
    const fmt = (d: string) => {
      const p = d.split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : d;
    };
    return evt.startTime === evt.endTime
      ? `Cả ngày ${fmt(evt.startTime)}`
      : `Cả ngày ${fmt(evt.startTime)} → ${fmt(evt.endTime)}`;
  }

  const start = new Date(evt.startTime);
  const end = new Date(evt.endTime);
  if (Number.isNaN(start.getTime())) return evt.startTime;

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

  if (Number.isNaN(end.getTime())) {
    return `${timeFmt.format(start)}, ${dayFmt.format(start)}`;
  }

  const startDay = dayFmt.format(start);
  const endDay = dayFmt.format(end);
  if (startDay === endDay) {
    return `${timeFmt.format(start)} – ${timeFmt.format(end)}, ${startDay}`;
  }
  return `${timeFmt.format(start)} ${startDay} → ${timeFmt.format(end)} ${endDay}`;
}

export const BulkDeleteConfirmModal: React.FC<BulkDeleteConfirmModalProps> = ({
  isOpen,
  summary,
  isDeleting,
  error,
  onToggleItem,
  onConfirm,
  onClose
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-delete-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 className="h-5 w-5" />
            </span>
            <h2
              id="bulk-delete-title"
              className="font-display text-xl font-bold tabular-nums text-ink-900"
            >
              Xác nhận xóa {summary.totalCount} sự kiện?
            </h2>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="rounded-lg p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700 disabled:opacity-50"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Grouped title summary */}
          {summary.groups.length > 0 && (
            <div className="rounded-xl border border-line bg-frost p-3.5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
                Tóm tắt theo tên sự kiện
              </p>
              <ul className="space-y-1.5 text-sm text-ink-800">
                {summary.groups.map((group) => (
                  <li key={group.title} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <span className="truncate font-semibold">{group.title}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-ink-600">
                      {group.count} buổi
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Legacy recurring warning */}
          {summary.hasLegacyRecurring && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Có sự kiện thuộc <strong>chuỗi lặp kiểu cũ</strong> (chưa tách buổi). Xóa bản ghi
                này sẽ xóa toàn bộ chuỗi lặp của sự kiện đó.
              </span>
            </div>
          )}

          {/* Scrollable preview list with uncheck support */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Chi tiết các buổi sắp xóa (bỏ tích nếu muốn giữ lại)
            </p>
            <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-white p-2">
              {summary.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-400">
                  Không còn sự kiện nào được chọn.
                </p>
              ) : (
                summary.items.map((evt) => (
                  <label
                    key={evt.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 transition hover:bg-frost"
                  >
                    <input
                      type="checkbox"
                      checked={true}
                      disabled={isDeleting}
                      onChange={() => onToggleItem(evt.id)}
                      className="mt-0.5 h-4 w-4 rounded border-line accent-red-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: evt.color }}
                        />
                        <span className="truncate text-sm font-semibold text-ink-900">
                          {evt.title}
                        </span>
                        {evt.recurrence && (
                          <Repeat
                            aria-label="Chuỗi lặp kiểu cũ"
                            className="h-3.5 w-3.5 shrink-0 text-amber-600"
                          />
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-500">
                        {formatPreviewTime(evt)}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <p className="rounded-xl bg-red-50/80 px-3.5 py-2.5 text-xs text-red-700">
            Lưu ý: Toàn bộ người tham dự, thông báo và nhắc lịch Discord gắn với các sự kiện này
            cũng sẽ bị xóa theo. <strong>Hành động này không thể hoàn tác.</strong>
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-line bg-frost px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink-700 transition hover:bg-ink-100 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={summary.totalCount === 0 || isDeleting}
            onClick={() => void onConfirm()}
            className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {isDeleting ? 'Đang xóa…' : `Xóa vĩnh viễn (${summary.totalCount})`}
          </button>
        </div>
      </div>
    </div>
  );
};
