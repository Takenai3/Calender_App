import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export const AuthCallbackPage: React.FC = () => {
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(rawHash);
    const token = params.get('token');

    // Immediately strip token from URL hash to avoid leaking in browser history
    window.history.replaceState(null, '', window.location.pathname);

    if (!token) {
      navigate('/login?error=oauth_failed', { replace: true });
      return;
    }

    let cancelled = false;
    loginWithToken(token)
      .then(() => {
        if (!cancelled) {
          navigate('/', { replace: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          navigate('/login?error=oauth_failed', { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loginWithToken, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-5 text-center shadow-sm">
        <p className="text-sm font-medium text-slate-600">
          Đang hoàn tất đăng nhập qua Discord...
        </p>
      </div>
    </div>
  );
};
