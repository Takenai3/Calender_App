import React from 'react';
import { Calendar as CalendarIcon, Eye, Plus, Repeat, Trash2 } from 'lucide-react';
import { Calendar, Event } from '../../types/models';

interface SidebarCalendarsProps {
  calendars: Calendar[];
  events: Event[];
  onTriggerUnimplemented: (featureName?: string) => void;
}

export const SidebarCalendars: React.FC<SidebarCalendarsProps> = ({
  calendars,
  events,
  onTriggerUnimplemented
}) => {
  return (
    <aside className="flex w-full flex-col gap-5 lg:w-80 lg:shrink-0">
      {/* Calendars List Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-700">
            <CalendarIcon className="h-4 w-4 shrink-0 text-blue-600" />
            Danh sách Lịch
          </h2>
          <button
            type="button"
            onClick={() => onTriggerUnimplemented('Thêm lịch mới')}
            className="flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm lịch
          </button>
        </div>

        <ul className="space-y-1.5">
          {calendars.map((cal) => (
            <li
              key={cal.id}
              className="group flex items-center justify-between gap-2 overflow-hidden rounded-lg px-2 py-2 transition hover:bg-slate-50"
            >
              <button
                type="button"
                onClick={() => onTriggerUnimplemented('Ẩn/hiện lịch')}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded"
                  style={{
                    backgroundColor: cal.color,
                    border: `2px solid ${cal.color}`
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-slate-800">
                      {cal.name}
                    </span>
                    {cal.isDefault && (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                        Mặc định
                      </span>
                    )}
                  </div>
                  {cal.description && (
                    <p className="truncate text-xs text-slate-400">{cal.description}</p>
                  )}
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onTriggerUnimplemented('Ẩn/hiện lịch')}
                  className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  title="Ẩn/hiện lịch"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                {!cal.isDefault && (
                  <button
                    type="button"
                    onClick={() => onTriggerUnimplemented('Xóa lịch')}
                    className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                    title="Xóa lịch"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Events List Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Sự kiện ({events.length})
          </h3>
        </div>
        <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
          {events.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              Chưa có sự kiện nào.
            </p>
          ) : (
            events.map((evt) => (
              <button
                key={evt.id}
                type="button"
                onClick={() => onTriggerUnimplemented('Xem chi tiết / Chỉnh sửa sự kiện')}
                className="flex w-full items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 text-left transition hover:border-blue-200 hover:bg-blue-50/40"
              >
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: evt.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {evt.title}
                    </p>
                    {evt.recurrence && (
                      <Repeat className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {evt.isAllDay
                      ? `Cả ngày (${evt.startTime})`
                      : new Date(evt.startTime).toLocaleString('vi-VN', {
                          dateStyle: 'short',
                          timeStyle: 'short'
                        })}
                  </p>
                  {evt.location && (
                    <p className="truncate text-[11px] text-slate-400">{evt.location}</p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </aside>
  );
};
