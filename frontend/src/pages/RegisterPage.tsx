import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import {
  AuthDivider,
  AuthError,
  AuthField,
  AuthLayout,
  DiscordIcon,
  PasswordInput,
  authInputClass
} from '../components/auth/AuthLayout';
import { useAuth } from '../contexts/AuthContext';

export const RegisterPage: React.FC = () => {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError('Nhập tên hiển thị để tạo tài khoản.');
      return;
    }

    if (!email.trim()) {
      setError('Nhập địa chỉ email để tạo tài khoản.');
      return;
    }

    if (password.length < 8) {
      setError('Mật khẩu cần ít nhất 8 ký tự.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Hai mật khẩu chưa khớp nhau.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        displayName: displayName.trim(),
        email: email.trim(),
        password
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Tạo tài khoản"
      subtitle="Bạn sẽ có sẵn một lịch mặc định để bắt đầu."
    >
      {error && <AuthError message={error} />}

      <a
        href={authApi.getDiscordLoginUrl()}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#5865F2] py-3 text-[15px] font-semibold text-white transition hover:bg-[#4752C4]"
      >
        <DiscordIcon className="h-5 w-5 fill-current" />
        Tiếp tục với Discord
      </a>

      <AuthDivider />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <AuthField id="register-name" label="Tên hiển thị">
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className={authInputClass}
          />
        </AuthField>

        <AuthField id="register-email" label="Email">
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ban@email.com"
            className={authInputClass}
          />
        </AuthField>

        <AuthField id="register-password" label="Mật khẩu" hint="Ít nhất 8 ký tự">
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
          />
        </AuthField>

        <AuthField id="register-confirm" label="Nhập lại mật khẩu">
          <PasswordInput
            id="register-confirm"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
        </AuthField>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-ink-900 py-3 text-[15px] font-semibold text-white transition hover:bg-ink-700 disabled:opacity-50"
        >
          {submitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
};
