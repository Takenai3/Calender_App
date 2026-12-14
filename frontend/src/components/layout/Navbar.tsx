import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, Plus, Search, Settings, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Notification } from '../../types/models';
import { categoryLabel, initialsOf } from '../../utils/labels';
import { NotificationBell } from './NotificationBell';

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  categories: string[];
  onCategoryChange: (value: string) => void;
  notifications: Notification[];
  onToggleNotificationRead: (id: string, isRead: boolean) => Promise<void>;
  onMarkAllNotificationsRead: () => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onCreateEvent: () => void;
  /** Opens the calendar side panel on small screens. */
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  onSearchChange,
  selectedCategory,
  categories,
  onCategoryChange,
  notifications,
  onToggleNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onCreateEvent,
  onToggleSidebar
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 bg-frost/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:px-6">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="rounded-lg p-2 text-ink-600 hover:bg-white lg:hidden"
            aria-label="Mở danh sách lịch"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg pr-2">
          <span className="rounded-xl bg-white p-0.5 shadow-sm">
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg object-contain" />
          </span>
          <span className="font-display text-[1.6rem] font-extrabold leading-none text-ink-900">
            Lindverne
          </span>
        </Link>

        <div className="order-last flex w-full items-center gap-2 md:order-none md:ml-6 md:w-auto md:flex-1">
          <div className="relative min-w-0 flex-1 md:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm sự kiện"
              aria-label="Tìm sự kiện"
              className="w-full rounded-xl border border-transparent bg-white py-2 pl-9 pr-8 text-sm text-ink-900 shadow-sm placeholder:text-ink-400 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-900"
                aria-label="Xóa từ khóa"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative shrink-0">
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="Lọc theo danh mục"
              className="cursor-pointer appearance-none rounded-xl border border-transparent bg-white py-2 pl-3 pr-8 text-sm font-medium text-ink-700 shadow-sm focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              <option value="ALL">Mọi danh mục</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {categoryLabel(cat)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <NotificationBell
            notifications={notifications}
            onToggleRead={onToggleNotificationRead}
            onMarkAllRead={onMarkAllNotificationsRead}
            onDeleteNotification={onDeleteNotification}
          />

          <button
            type="button"
            onClick={onCreateEvent}
            className="hidden items-center gap-1.5 rounded-xl bg-ink-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-ink-700 sm:flex"
          >
            <Plus className="h-4 w-4" />
            Tạo sự kiện
          </button>

          {user && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Tài khoản"
                className="flex items-center gap-1 rounded-full p-0.5 pr-1.5 transition hover:bg-white"
              >
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 font-display text-base font-bold text-white">
                    {initialsOf(user.displayName)}
                  </span>
                )}
                <ChevronDown className="hidden h-4 w-4 text-ink-400 sm:block" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl bg-white py-1 shadow-lift ring-1 ring-line"
                >
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate text-sm font-semibold text-ink-900">{user.displayName}</p>
                    <p className="truncate text-xs text-ink-400">{user.email}</p>
                  </div>
                  <Link
                    to="/settings"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-700 hover:bg-frost"
                  >
                    <Settings className="h-4 w-4 text-ink-400" />
                    Cài đặt và Discord
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-ink-700 hover:bg-frost"
                  >
                    <LogOut className="h-4 w-4 text-ink-400" />
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
