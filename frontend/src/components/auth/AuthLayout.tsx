import React, { useState } from 'react';
import { AlertCircle, Bell, Eye, EyeOff, Layers, Repeat } from 'lucide-react';

const HIGHLIGHTS = [
  { icon: Bell, text: 'Nhắc lịch gửi thẳng vào tin nhắn Discord của bạn' },
  { icon: Layers, text: 'Tách lịch học, lịch nhóm, việc riêng theo màu' },
  { icon: Repeat, text: 'Buổi học hằng tuần chỉ cần tạo một lần' }
];

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/** Split screen used by the login and register pages. */
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-frost lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
    <aside className="relative hidden overflow-hidden bg-ink-900 text-white lg:flex lg:flex-col lg:p-12">
      <div className="flex items-center gap-2.5">
        <span className="rounded-xl bg-white p-0.5">
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg object-contain" />
        </span>
        <span className="font-display text-2xl font-extrabold">Lindverne</span>
      </div>

      <div className="relative z-10 mt-16 max-w-md xl:mt-24">
        <p className="font-display text-[2.75rem] font-bold leading-[1.05]">
          Lịch của bạn, nhắc đúng giờ, ngay trong Discord.
        </p>
        <ul className="mt-8 space-y-4">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-[15px] text-ink-100">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <Icon className="h-4 w-4 text-gold-400" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      {/* The mascot artwork has a white background, so it sits in a light disc on purpose. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -right-16 flex h-[23rem] w-[23rem] items-center justify-center overflow-hidden rounded-full bg-white ring-[14px] ring-white/10 xl:h-[26rem] xl:w-[26rem]"
      >
        <img
          src="/logo.png"
          alt=""
          className="h-[84%] w-[84%] -translate-x-5 -translate-y-5 select-none object-contain"
        />
      </div>
    </aside>

    <main className="flex min-h-screen items-center justify-center px-5 py-10 lg:min-h-0">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3 lg:hidden">
          {/* White tile: the logo artwork has a non-transparent white background. */}
          <span className="rounded-2xl bg-white p-1 shadow-lift ring-1 ring-line">
            <img src="/logo.png" alt="" className="h-12 w-12 rounded-xl object-contain" />
          </span>
          <span className="font-display text-3xl font-extrabold text-ink-900">Lindverne</span>
        </div>
        <h1 className="font-display text-[2rem] font-bold leading-tight text-ink-900">{title}</h1>
        <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
        <div className="mt-7">{children}</div>
      </div>
    </main>
  </div>
);

export const authInputClass =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink-900 placeholder:text-ink-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100';

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}

export const AuthField: React.FC<FieldProps> = ({ id, label, hint, children }) => (
  <div>
    <div className="mb-1.5 flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-semibold text-ink-700">
        {label}
      </label>
      {hint && <span className="text-xs text-ink-400">{hint}</span>}
    </div>
    {children}
  </div>
);

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder?: string;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  id,
  value,
  onChange,
  autoComplete,
  placeholder
}) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${authInputClass} pr-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-400 hover:text-ink-900"
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
};

export const AuthError: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="alert"
    className="mb-5 flex items-start gap-2 rounded-xl bg-brand-50 px-3.5 py-3 text-sm text-brand-800"
  >
    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
    <span>{message}</span>
  </div>
);

export const DiscordIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028z" />
  </svg>
);

export const AuthDivider: React.FC = () => (
  <div className="my-5 flex items-center gap-3 text-xs font-medium text-ink-400">
    <span className="h-px flex-1 bg-line" />
    hoặc
    <span className="h-px flex-1 bg-line" />
  </div>
);
