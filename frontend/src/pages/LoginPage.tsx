import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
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

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_state: 'Phiên đăng nhập Discord đã hết hạn. Bấm Đăng nhập bằng Discord để thử lại.',
  email_required:
    'Tài khoản Discord chưa có email đã xác minh. Xác minh email trên Discord hoặc tạo tài khoản bằng email.',
  oauth_failed: 'Không đăng nhập được bằng Discord. Thử lại sau ít phút.'
};

export const LoginPage: React.FC = () => {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const oauthErrorKey = searchParams.get('error');
  const oauthErrorMessage = oauthErrorKey
    ? (OAUTH_ERROR_MESSAGES[oauthErrorKey] ?? 'Không đăng nhập được bằng Discord.')
    : null;

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Nhập email và mật khẩu để đăng nhập.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa đăng nhập được. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = error ?? oauthErrorMessage;

  return (
    <AuthLayout title="Chào mừng trở lại" subtitle="Đăng nhập để xem lịch và lời nhắc của bạn.">
      {displayError && <AuthError message={displayError} />}

      <a
        href={authApi.getDiscordLoginUrl()}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#5865F2] py-3 text-[15px] font-semibold text-white transition hover:bg-[#4752C4]"
      >
        <DiscordIcon className="h-5 w-5 fill-current" />
        Đăng nhập bằng Discord
      </a>

      <AuthDivider />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <AuthField id="login-email" label="Email">
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ban@email.com"
            className={authInputClass}
          />
        </AuthField>

        <AuthField id="login-password" label="Mật khẩu">
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
          />
        </AuthField>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-ink-900 py-3 text-[15px] font-semibold text-white transition hover:bg-ink-700 disabled:opacity-50"
        >
          {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
          Tạo tài khoản
        </Link>
      </p>
    </AuthLayout>
  );
};
