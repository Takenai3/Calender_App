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
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-frost px-4">
      <img src="/logo.png" alt="" className="h-20 w-20 animate-pulse object-contain" />
      <p className="text-sm font-medium text-ink-500" role="status">
        Đang hoàn tất đăng nhập bằng Discord…
      </p>
    </div>
  );
};
