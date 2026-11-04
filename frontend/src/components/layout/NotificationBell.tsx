import React from 'react';
import { Bell } from 'lucide-react';

interface NotificationBellProps {
  onTriggerUnimplemented: (featureName?: string) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  onTriggerUnimplemented
}) => {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onTriggerUnimplemented('Thông báo nhắc lịch')}
        className="relative flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
        title="Thông báo nhắc lịch"
      >
        <Bell className="h-5 w-5" />
      </button>
    </div>
  );
};
