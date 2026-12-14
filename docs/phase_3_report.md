# Phase 3 Completion Report — Multi-User Discord Bot DM, Settings Page & Cron Security

- **Date:** 2026-12-13
- **Branch:** `feat/multi-user`
- **Specification:** [task_phase_3.md](./task_phase_3.md) (per [AGENT.md](../AGENT.md) v2.0)
- **Overall Status:** **Completed & Verified (100% Pass)**

---

## 1. Executive Summary

Phase 3 completed the Multi-User architecture of **Calendar & Event Tracker** (`calendar-event-tracker`) by upgrading Discord reminders from a single static user ID to **per-user Discord Bot DM delivery** backed by persistent `users.discordDmChannelId` caching in PostgreSQL, securing the external cron endpoint with `x-cron-secret`, locking `POST /api/reminders/test` to the authenticated user only, and adding a full **Account & Discord Settings page (`/settings`)** on the Frontend.

**Zero new npm packages** were installed—everything uses Node.js 20 built-ins (`fetch()`, `crypto.timingSafeEqual`, `AbortSignal.timeout(5000)`).

---

## 2. Complete File Inventory

### Backend — New Files

| File | Description |
| :--- | :--- |
| `backend/src/middlewares/requireCronSecret.ts` | Validates `x-cron-secret` header against `CRON_SECRET` using `crypto.timingSafeEqual`; returns HTTP `503` if `CRON_SECRET` is unset (fail-closed) and HTTP `401` on missing/mismatched header |

### Backend — Modified Files

| File | Summary of Changes |
| :--- | :--- |
| `backend/.env.example` | Added `CRON_SECRET`, `REMINDER_DISCORD_DELAY_MS=300`, and noted `DISCORD_USER_ID` is no longer used at runtime |
| `backend/src/services/notifierService.ts` | Replaced RAM `Map` cache with persistent PostgreSQL `users.discordDmChannelId`; added `DiscordDmTarget` and `dmChannelId` on `NotifyResult`; auto-resets `discordDmChannelId` to `null` on HTTP `403`/`404`; sanitizes `DISCORD_BOT_TOKEN` from all error reasons |
| `backend/src/services/reminderScheduler.ts` | Queries `events` with `calendar` + `user` (`id`, `discordUserId`, `discordDmChannelId`); skips Discord for unlinked users while always creating In-App notifications; uses per-tick local `Map` for newly opened channels; sends sequentially with `REMINDER_DISCORD_DELAY_MS` pacing; wraps each user's delivery in isolated `try/catch` |
| `backend/src/routes/reminders.ts` | Protected `POST /api/reminders/check` with `requireCronSecret`; locked `POST /api/reminders/test` (`requireAuth`) to `req.user!.id` only (ignoring any `userId`/`discordUserId` in `req.body`) |
| `backend/src/services/authService.ts` | Added `linkDiscordUserId(userId, discordUserId)` (Snowflake regex `/^\d{17,20}$/`, `409` duplicate check, resets `discordDmChannelId: null` on change) and `unlinkDiscord(userId)` (blocks lockout with `400` if `passwordHash === null`) |
| `backend/src/routes/auth.ts` | Added `PATCH /api/auth/discord` and `DELETE /api/auth/discord` (both guarded by `requireAuth`, returning `SafeUser` without `passwordHash` or `discordDmChannelId`) |
| `backend/tests/reminders.test.ts` | Updated & expanded to test `x-cron-secret` (`503`/`401`/`200`), strict JWT-only `/test`, persistent DB `discordDmChannelId`, HTTP `403` cache reset, multi-user linked vs unlinked behavior, and per-user failure isolation |
| `backend/tests/auth.api.test.ts` | Added tests for `PATCH /api/auth/discord` (`200`/`400`/`409` + DB cache reset) and `DELETE /api/auth/discord` (`200` with password vs `400` Discord-only lockout guard) |

### Frontend — New Files

| File | Description |
| :--- | :--- |
| `frontend/src/pages/SettingsPage.tsx` | Account Info card (`displayName`, `email`, login method badge) + Discord Bot DM card (linked/unlinked status badge, optional shared-server invite CTA via `VITE_DISCORD_SERVER_INVITE_URL`, inline 17–20 digit Snowflake form with Developer Mode instructions, **"Gửi DM thử nghiệm"** button, and **"Hủy liên kết Discord"** button disabled with explanation when `!user.hasPassword`) |

### Frontend — Modified Files

| File | Summary of Changes |
| :--- | :--- |
| `frontend/.env.example` | Added `VITE_DISCORD_SERVER_INVITE_URL=""` |
| `frontend/src/api/authApi.ts` | Added `linkDiscordUserId`, `unlinkDiscord`, and `sendTestDiscordDm` (with `401` unauthorized event handling) |
| `frontend/src/contexts/AuthContext.tsx` | Exposed `updateUser(nextUser)` and `refreshUser()` |
| `frontend/src/App.tsx` | Added `<Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />` |
| `frontend/src/components/layout/Navbar.tsx` | Added `Settings` gear icon link (`/settings`) next to user display name |

### Restricted / Untouched Files Verified

- `backend/prisma/schema.prisma` — **Untouched**
- `backend/src/data/db.json` — **Untouched**
- `backend/src/constants/defaultUser.ts` — **Untouched**
- `frontend/src/utils/dateUtils.ts` & `frontend/tests/dateUtils.test.ts` — **Untouched**
- `backend/package.json` & `frontend/package.json` — **Zero new packages added**
- `backend/.env` — **Untracked by Git** (updated locally with random `CRON_SECRET` & `REMINDER_DISCORD_DELAY_MS=300`)

---

## 3. Key Security & Operational Highlights

1. **Fail-Closed Cron Protection:** `POST /api/reminders/check` rejects requests with HTTP `503` if `CRON_SECRET` is not configured, and HTTP `401` if `x-cron-secret` is missing or mismatched (using constant-time `crypto.timingSafeEqual`).
2. **Anti-Spam Test Endpoint:** `POST /api/reminders/test` strictly reads `req.user!.id` from the verified JWT and ignores any `userId`/`discordUserId` passed in `req.body`.
3. **Persistent DM Channel Cache & Auto-Healing:** Opened Discord DM channel IDs are persisted to `users.discordDmChannelId` in PostgreSQL across restarts. On HTTP `403`/`404` from Discord, the cached ID is reset to `null` and `sent_reminders` (`DISCORD`) is not recorded so a retry can reopen cleanly.
4. **Multi-User Rate-Limit Pacing & Fault Isolation:** Due Discord DMs are dispatched sequentially with `REMINDER_DISCORD_DELAY_MS` spacing (default `300ms`; `0` in tests). A failure on one user (`403`/`500`/timeout) never blocks other users in the same polling tick.
5. **Account Lockout Protection:** Users created exclusively via Discord OAuth2 (`passwordHash === null`) cannot unlink their Discord account (`400` in backend + disabled button with explanation in `SettingsPage`).

---

## 4. Automated Verification Results

### 4.1. Test Suite (`npm test` — 60 / 60 Passed)

Executed on isolated PostgreSQL test database `calendar_tracker_test` (`fileParallelism: false`, `REMINDER_DISCORD_DELAY_MS=0`, mocked `globalThis.fetch`):

| Workspace | Test File | Tests | Result |
| :--- | :--- | :---: | :---: |
| Backend | `backend/tests/auth.api.test.ts` | 10 | **PASS** |
| Backend | `backend/tests/reminders.test.ts` | 10 | **PASS** |
| Backend | `backend/tests/events.api.test.ts` | 15 | **PASS** |
| Backend | `backend/tests/extended.api.test.ts` | 10 | **PASS** |
| Frontend | `frontend/tests/dateUtils.test.ts` | 15 | **PASS** |
| **Total** | **5 Test Files** | **60** | **100% PASS** |

### 4.2. Static Checks & Build

| Check | Command | Result |
| :--- | :--- | :--- |
| TypeScript Strict Typecheck | `npm run typecheck` | **0 errors** (Backend + Frontend, `strict: true`, zero `any`) |
| Production Build | `npm run build` | **PASS** (`prisma generate && tsc`, `tsc --noEmit && vite build`) |
| Secrets & Scope Hygiene | `git status -s` | `backend/.env` untracked; zero new packages; restricted files untouched |

---

## 5. Manual Testing & Cron Configuration Notes

### Test Locally (`npm run dev`)

1. Sign in at `http://localhost:5173` (e.g., `demo@local.test` / `demo123456` or a newly registered account).
2. Click the **Settings (`⚙`)** icon in the top navbar to open `/settings`.
3. Enter your 17–20 digit **Discord User ID** and click **"Liên kết Discord"**.
4. Click **"Gửi DM thử nghiệm"** — verify you receive the test DM from your bot in Discord.

### External Cron Header (for Render / Cloud Deploy)

When configuring `cron-job.org` or GitHub Actions to invoke `POST https://<your-backend-domain>/api/reminders/check`, include the required secret header:

```http
POST /api/reminders/check
x-cron-secret: <YOUR_CRON_SECRET>
```
