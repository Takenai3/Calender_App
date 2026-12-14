import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Mail, Trash2 } from 'lucide-react';
import { Notification } from '../../types/models';

interface NotificationBellProps {
  notifications: Notification[];
  onToggleRead: (id: string, isRead: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  onToggleRead,
  onMarkAllRead,
  onDeleteNotification
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const sortedNotifications = [...notifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleToggleItem = async (item: Notification) => {
    setBusyId(item.id);
    try {
      await onToggleRead(item.id, !item.isRead);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteNotification(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative flex items-center justify-center rounded-xl bg-white p-2 text-ink-600 shadow-sm transition hover:text-ink-900"
        title="Thông báo nhắc lịch"
        aria-label="Thông báo nhắc lịch"
        aria-expanded={isOpen}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white ring-2 ring-frost">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-40 mt-2 w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-line">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-bold text-ink-900">Thông báo</h3>
              {unreadCount > 0 && (
                <span className="whitespace-nowrap rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                  {unreadCount} mới
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0 || markingAll}
              onClick={() => void handleMarkAll()}
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-ink-600 transition hover:bg-frost disabled:cursor-not-allowed disabled:text-ink-300 disabled:hover:bg-transparent"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Đánh dấu đã đọc hết
            </button>
          </div>

          <div className="max-h-96 divide-y divide-line overflow-y-auto">
            {sortedNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-ink-400">
                Chưa có lời nhắc nào. Khi tới giờ nhắc, thông báo sẽ hiện ở đây.
              </div>
            ) : (
              sortedNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 px-4 py-3 transition ${
                    item.isRead ? 'bg-white' : 'bg-frost'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!item.isRead && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500">
                          <span className="sr-only">Chưa đọc:</span>
                        </span>
                      )}
                      <p
                        className={`text-sm ${
                          item.isRead
                            ? 'font-normal text-ink-600'
                            : 'font-semibold text-ink-900'
                        }`}
                      >
                        {item.message}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-ink-400">
                      {new Date(item.createdAt).toLocaleString('vi-VN', {
                        dateStyle: 'short',
                        timeStyle: 'short'
                      })}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleToggleItem(item)}
                      className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 disabled:opacity-50"
                      title={item.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'}
                      aria-label={item.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'}
                    >
                      {item.isRead ? <Mail className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDeleteItem(item.id)}
                      className="rounded-lg p-2 text-ink-400 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                      title="Xóa thông báo"
                      aria-label="Xóa thông báo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
