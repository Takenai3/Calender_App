import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface EventModalProps {
  isOpen: boolean;
  featureName?: string;
  onClose: () => void;
}

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  featureName,
  onClose
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2 text-amber-600">
            <AlertCircle className="h-5 w-5" />
            <h2 className="text-base font-bold text-slate-800">Thông báo hệ thống</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-6 text-center">
          <p className="text-base font-semibold text-slate-800">
            Chưa cài đặt chức năng
          </p>
          {featureName && (
            <p className="mt-1.5 text-sm text-slate-500">
              Tính năng <span className="font-medium text-slate-700">"{featureName}"</span> hiện đang ở dạng khung (skeleton) và chưa được cài đặt.
            </p>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
