import React from 'react';
import { CalendarDays, Filter, Plus, Search } from 'lucide-react';
import { NotificationBell } from './NotificationBell';

interface NavbarProps {
  onTriggerUnimplemented: (featureName?: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onTriggerUnimplemented }) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <CalendarDays className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Lịch & Sự Kiện
            </h1>
            <p className="text-xs text-slate-500">
              Full Access Local Workspace • Không cần đăng nhập
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
          {/* Search Input (Placeholder UI) */}
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              readOnly
              onClick={() => onTriggerUnimplemented('Tìm kiếm sự kiện')}
              placeholder="Tìm sự kiện, địa điểm..."
              className="w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Category Filter (Placeholder UI) */}
          <div className="relative flex items-center">
            <Filter className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <button
              type="button"
              onClick={() => onTriggerUnimplemented('Lọc theo danh mục')}
              className="rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-700 hover:bg-slate-100"
            >
              Tất cả danh mục
            </button>
          </div>

          {/* Notification Bell */}
          <NotificationBell onTriggerUnimplemented={onTriggerUnimplemented} />

          {/* Create Event Button */}
          <button
            type="button"
            onClick={() => onTriggerUnimplemented('Tạo sự kiện mới')}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Tạo sự kiện</span>
          </button>
        </div>
      </div>
    </header>
  );
};
