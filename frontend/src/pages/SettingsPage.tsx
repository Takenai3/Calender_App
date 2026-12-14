import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ExternalLink,
  Link2,
  Mail,
  Send,
  ShieldCheck,
  Unlink,
  User
} from 'lucide-react';
import { authApi } from '../api/authApi';
import { useAuth } from '../contexts/AuthContext';

const DISCORD_SNOWFLAKE_REGEX = /^\d{17,20}$/;

export const SettingsPage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const [discordUserIdInput, setDiscordUserIdInput] = useState(user?.discordUserId ?? '');
  const [saveLoading, setSaveLoading] = useState(false);
  const [unlinkLoading, setUnlinkLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);

  const serverInviteUrl = import.meta.env.VITE_DISCORD_SERVER_INVITE_URL?.trim() || '';

  useEffect(() => {
    setDiscordUserIdInput(user?.discordUserId ?? '');
  }, [user?.discordUserId]);

  if (!user) {
    return null;
  }

  const isLinked = Boolean(user.discordUserId);
  const loginMethodLabel =
    user.hasPassword && isLinked
      ? 'Email/Mật khẩu & Discord'
      : user.hasPassword
        ? 'Email/Mật khẩu'
        : 'Discord OAuth2';

  const handleSaveDiscordId = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmed = discordUserIdInput.trim();
    if (!DISCORD_SNOWFLAKE_REGEX.test(trimmed)) {
      setFormError('Discord User ID phải gồm 17 đến 20 chữ số.');
      return;
    }

    setSaveLoading(true);
    try {
      const updated = await authApi.linkDiscordUserId(trimmed);
      updateUser(updated);
      setFormSuccess('Đã lưu liên kết Discord User ID thành công.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể liên kết Discord User ID.'
      );
    } finally {
      setSaveLoading(false);
    }
  };

  const handleUnlinkDiscord = async () => {
    setFormError(null);
    setFormSuccess(null);
    setTestError(null);
    setTestSuccess(null);

    setUnlinkLoading(true);
    try {
      const updated = await authApi.unlinkDiscord();
      updateUser(updated);
      setDiscordUserIdInput('');
      setFormSuccess('Đã hủy liên kết tài khoản Discord.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể hủy liên kết Discord.'
      );
    } finally {
      setUnlinkLoading(false);
    }
  };

  const handleSendTestDm = async () => {
    setTestError(null);
    setTestSuccess(null);

    setTestLoading(true);
    try {
      const res = await authApi.sendTestDiscordDm();
      setTestSuccess(res.message || 'Đã gửi tin nhắn DM thử nghiệm tới Discord!');
    } catch (err) {
      setTestError(
        err instanceof Error ? err.message : 'Không thể gửi DM thử nghiệm tới Discord.'
      );
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại lịch
            </Link>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Cài đặt tài khoản
            </h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        {/* Account Info Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <User className="h-5 w-5 text-blue-600" />
              Thông tin tài khoản
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Tên hiển thị
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{user.displayName}</p>
            </div>

            <div>
              <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <Mail className="h-3.5 w-3.5" />
                Email
              </p>
              <p className="mt-1 text-sm font-medium text-slate-800">{user.email}</p>
            </div>

            <div className="sm:col-span-2">
              <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Phương thức đăng nhập
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {loginMethodLabel}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Discord Bot DM Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-5 w-5 text-blue-600" />
              Nhắc lịch qua Discord Bot DM
            </h2>

            {isLinked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã liên kết ({user.discordUserId})
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Chưa liên kết
              </span>
            )}
          </div>

          <div className="space-y-5 px-6 py-5">
            {serverInviteUrl && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                <p className="text-xs leading-relaxed text-indigo-900">
                  Để Discord cho phép Bot gửi tin nhắn riêng (DM), bạn cần ở chung ít nhất 1
                  server với Bot và bật quyền nhận <strong>Direct Messages</strong> từ thành viên
                  trong server đó.
                </p>
                <a
                  href={serverInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#5865F2] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4752C4]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Tham gia Server Discord chung
                </a>
              </div>
            )}

            {formError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveDiscordId(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="discord-user-id"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Discord User ID (17–20 chữ số)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="discord-user-id"
                    type="text"
                    value={discordUserIdInput}
                    onChange={(e) => setDiscordUserIdInput(e.target.value)}
                    placeholder="Ví dụ: 987654321098765432"
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saveLoading}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Link2 className="h-4 w-4" />
                    {saveLoading ? 'Đang lưu...' : isLinked ? 'Cập nhật ID' : 'Liên kết Discord'}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Cách lấy: Mở Discord &rarr; <strong>User Settings</strong> &rarr;{' '}
                  <strong>Advanced</strong> &rarr; bật <strong>Developer Mode</strong> &rarr; chuột
                  phải vào tên của bạn &rarr; <strong>Copy User ID</strong>.
                </p>
              </div>
            </form>

            {/* Test DM & Unlink Actions */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              {testError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{testError}</span>
                </div>
              )}

              {testSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{testSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!isLinked || testLoading}
                  onClick={() => void handleSendTestDm()}
                  className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <Send className="h-4 w-4" />
                  {testLoading ? 'Đang gửi...' : 'Gửi DM thử nghiệm'}
                </button>

                {isLinked && (
                  <button
                    type="button"
                    disabled={!user.hasPassword || unlinkLoading}
                    onClick={() => void handleUnlinkDiscord()}
                    className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <Unlink className="h-4 w-4" />
                    {unlinkLoading ? 'Đang hủy...' : 'Hủy liên kết Discord'}
                  </button>
                )}
              </div>

              {isLinked && !user.hasPassword && (
                <p className="text-xs text-amber-700">
                  Tài khoản tạo bằng Discord chưa có mật khẩu nên không thể hủy liên kết.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
