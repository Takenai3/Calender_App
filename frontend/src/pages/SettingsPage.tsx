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
      setFormSuccess('Đã liên kết Discord. Gửi tin nhắn thử để kiểm tra.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Chưa liên kết được Discord. Kiểm tra lại User ID rồi thử lại.'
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
      setFormSuccess('Đã hủy liên kết Discord. Bạn sẽ không nhận nhắc lịch qua tin nhắn nữa.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Chưa hủy liên kết được. Thử lại sau giây lát.'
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
      setTestSuccess(res.message || 'Đã gửi tin nhắn thử. Mở Discord để xem.');
    } catch (err) {
      setTestError(
        err instanceof Error ? err.message : 'Chưa gửi được tin nhắn thử. Kiểm tra User ID và bật nhận tin nhắn riêng trong Discord.'
      );
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-frost">
      <header className="sticky top-0 z-30 bg-frost/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink-700 shadow-sm transition hover:text-ink-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại lịch
            </Link>
            <h1 className="font-display text-2xl font-bold text-ink-900">Cài đặt</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pb-10 pt-4 sm:px-6">
        {/* Account Info Card */}
        <section className="overflow-hidden rounded-3xl bg-white shadow-lift">
          <div className="px-6 pb-1 pt-5">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink-900">
              <User className="h-5 w-5 text-ink-500" />
              Thông tin tài khoản
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-ink-400">
                Tên hiển thị
              </p>
              <p className="mt-1 text-sm font-semibold text-ink-900">{user.displayName}</p>
            </div>

            <div>
              <p className="flex items-center gap-1 text-xs font-semibold text-ink-400">
                <Mail className="h-3.5 w-3.5" />
                Email
              </p>
              <p className="mt-1 text-sm font-medium text-ink-800">{user.email}</p>
            </div>

            <div className="sm:col-span-2">
              <p className="flex items-center gap-1 text-xs font-semibold text-ink-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Phương thức đăng nhập
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-frost px-3 py-1 text-xs font-semibold text-ink-700">
                  {loginMethodLabel}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Discord Bot DM Card */}
        <section className="overflow-hidden rounded-3xl bg-white shadow-lift">
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-1 pt-5">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink-900">
              <Bell className="h-5 w-5 text-ink-500" />
              Nhắc lịch qua Discord
            </h2>

            {isLinked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã liên kết ({user.discordUserId})
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-600">
                Chưa liên kết
              </span>
            )}
          </div>

          <div className="space-y-5 px-6 py-5">
            {serverInviteUrl && (
              <div className="rounded-2xl bg-frost p-4">
                <p className="text-sm leading-relaxed text-ink-700">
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
                  Vào máy chủ Discord có bot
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
                  className="mb-1 block text-sm font-semibold text-ink-700"
                >
                  Discord User ID
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="discord-user-id"
                    type="text"
                    value={discordUserIdInput}
                    onChange={(e) => setDiscordUserIdInput(e.target.value)}
                    placeholder="Ví dụ: 987654321098765432"
                    className="flex-1 rounded-xl border border-line bg-frost px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                  <button
                    type="submit"
                    disabled={saveLoading}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ink-700 disabled:opacity-50"
                  >
                    <Link2 className="h-4 w-4" />
                    {saveLoading ? 'Đang lưu…' : isLinked ? 'Cập nhật ID' : 'Liên kết'}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-ink-500">
                  Cách lấy: Mở Discord &rarr; <strong>User Settings</strong> &rarr;{' '}
                  <strong>Advanced</strong> &rarr; bật <strong>Developer Mode</strong> &rarr; chuột
                  phải vào tên của bạn &rarr; <strong>Copy User ID</strong>.
                </p>
              </div>
            </form>

            {/* Test DM & Unlink Actions */}
            <div className="space-y-3 border-t border-line pt-4">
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
                  aria-describedby={isLinked ? undefined : 'test-dm-hint'}
                  className="flex items-center gap-1.5 rounded-lg border border-line bg-frost px-4 py-2 text-sm font-semibold text-ink-700 transition hover:bg-ink-100 disabled:cursor-not-allowed disabled:border-line disabled:bg-ink-100 disabled:text-ink-400"
                >
                  <Send className="h-4 w-4" />
                  {testLoading ? 'Đang gửi…' : 'Gửi tin nhắn thử'}
                </button>

                {isLinked && (
                  <button
                    type="button"
                    disabled={!user.hasPassword || unlinkLoading}
                    onClick={() => void handleUnlinkDiscord()}
                    className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-line disabled:bg-ink-100 disabled:text-ink-400"
                  >
                    <Unlink className="h-4 w-4" />
                    {unlinkLoading ? 'Đang hủy…' : 'Hủy liên kết'}
                  </button>
                )}

                {!isLinked && (
                  <p id="test-dm-hint" className="text-xs text-ink-500">
                    Liên kết Discord User ID ở trên để gửi tin nhắn thử.
                  </p>
                )}
              </div>

              {isLinked && !user.hasPassword && (
                <p className="text-xs text-amber-700">
                  Tài khoản này đăng nhập bằng Discord và chưa có mật khẩu, nên cần giữ liên kết Discord.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
