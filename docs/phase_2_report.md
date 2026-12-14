# Phase 2 Completion Report — Dual Auth (Email/Password + Discord OAuth2) & Strict Data Isolation

- **Date:** 2026-12-13
- **Branch:** `feat/multi-user`
- **Specification:** [task_phase_2.md](./task_phase_2.md) (per [AGENT.md](../AGENT.md) v2.0)
- **Overall Status:** **Completed & Verified (100% Pass)**

---

## 1. Executive Summary

Phase 2 upgraded **Calendar & Event Tracker** (`calendar-event-tracker`) into a full **Multi-User** application supporting **Dual Authentication (Email/Password + Discord OAuth2 REST API v10)** and **strict per-user data isolation** across every calendar, event, attendee, and notification endpoint.

Every new account (whether registered via Email/Password or Discord OAuth2) automatically receives 1 default calendar inside a Prisma transaction, and all protected API routes verify a signed JWT via `requireAuth` and scope every query exclusively to `req.user.id`.

---

## 2. Dependencies Added

Installed strictly in workspace `backend` (no prohibited libraries such as `passport`, `discord.js`, `next-auth`, or WebSockets):

| Package | Type | Purpose |
| :--- | :--- | :--- |
| `bcryptjs` | `dependency` | Password hashing (`saltRounds = 10`) & constant-time hash comparison |
| `jsonwebtoken` | `dependency` | Signing & verifying Bearer JWT access tokens |
| `cookie-parser` | `dependency` | Reading `HttpOnly` OAuth2 CSRF `state` cookie during Discord callback |
| `@types/bcryptjs`, `@types/jsonwebtoken`, `@types/cookie-parser` | `devDependency` | Strict TypeScript type definitions |

---

## 3. Complete File Inventory

### Backend — New Files

| File | Description |
| :--- | :--- |
| `backend/src/types/express.d.ts` | Augments `Express.Request` with `user?: { id: string; email: string }` |
| `backend/src/types/auth.ts` | Interfaces `SafeUser`, `AuthResponse`, `RegisterInput`, `LoginInput`, `JwtPayload` |
| `backend/src/utils/jwt.ts` | `signAccessToken` & `verifyAccessToken` reading `JWT_SECRET` / `JWT_EXPIRES_IN` |
| `backend/src/middlewares/requireAuth.ts` | Bearer JWT verification middleware returning HTTP `401` when missing/invalid/expired |
| `backend/src/services/authService.ts` | `toSafeUser`, `register`, `login`, `getCurrentUser`, `buildDiscordAuthorizeUrl`, `handleDiscordCallback` (with Account Linking) |
| `backend/src/routes/auth.ts` | `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/discord`, `/api/auth/discord/callback` |
| `backend/tests/auth.api.test.ts` | 8 comprehensive API tests covering Dual Auth, CSRF state, Account Linking, and User A vs User B isolation |

### Backend — Modified Files

| File | Summary of Changes |
| :--- | :--- |
| `backend/package.json` | Added `bcryptjs`, `jsonwebtoken`, `cookie-parser` and `@types/*` |
| `backend/.env.example` | Added `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `FRONTEND_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI` |
| `backend/prisma/seed.ts` | Added bcrypt-hashed password (`demo123456`) to `user-demo` (`demo@local.test`) with cached hash for fast test seeding |
| `backend/src/middlewares/errorHandler.ts` | Added `DISCORD_CLIENT_SECRET` to log sanitizer |
| `backend/src/services/{calendar,event,attendee,notification}Service.ts` | Made `userId: string` strictly required (removed `= DEFAULT_USER_ID` default) |
| `backend/src/routes/{calendars,events,attendees,notifications}.ts` | Applied `router.use(requireAuth)` and passed `req.user!.id` to every service call |
| `backend/src/routes/reminders.ts` | Applied `requireAuth` to `POST /api/reminders/test` (kept `POST /api/reminders/check` for Phase 3) |
| `backend/src/app.ts` | Enabled `cookieParser()`, configured `cors({ origin, credentials: true })` from `CORS_ORIGIN`, mounted `/api/auth` |
| `backend/tests/testDb.ts` | Added `createAuthHeader(userId?, email?)` helper and test-only fallback `JWT_SECRET` |
| `backend/tests/{events.api,extended.api,reminders}.test.ts` | Updated protected endpoint calls to attach `Authorization: Bearer ...` |

### Frontend — New Files

| File | Description |
| :--- | :--- |
| `frontend/src/types/auth.ts` | `AuthUser`, `AuthResponse`, `RegisterPayload`, `LoginPayload` |
| `frontend/src/api/authApi.ts` | `register`, `login`, `getMe`, `getDiscordLoginUrl` |
| `frontend/src/contexts/AuthContext.tsx` | Global auth state (`user`, `token`, `loading`), startup session restore via `/api/auth/me`, global `auth:unauthorized` listener |
| `frontend/src/components/auth/ProtectedRoute.tsx` | Guards `/` with loading state (`"Đang kiểm tra phiên đăng nhập..."`) and redirect to `/login` |
| `frontend/src/pages/LoginPage.tsx` | Email/Password form, Discord login button, `?error=` banners (`invalid_state`, `email_required`, `oauth_failed`), link to `/register` |
| `frontend/src/pages/RegisterPage.tsx` | Display Name + Email + Password + Confirm Password form with inline validation, Discord button, link to `/login` |
| `frontend/src/pages/AuthCallbackPage.tsx` | Extracts `#token=` from URL hash, strips hash via `history.replaceState`, validates via `loginWithToken`, redirects to `/` |

### Frontend — Modified Files

| File | Summary of Changes |
| :--- | :--- |
| `frontend/src/api/calendarApi.ts` | Added `localStorage` token helpers (`calendar_auth_token`), automatic `Authorization: Bearer` header, and `401` auto-logout event dispatch |
| `frontend/src/App.tsx` | Wrapped app in `<AuthProvider>`, added `/login`, `/register`, `/auth/callback`, protected `/` with `<ProtectedRoute>` |
| `frontend/src/components/layout/Navbar.tsx` | Displayed `user.displayName` badge and `"Đăng xuất"` (`LogOut`) button |

### Restricted / Untouched Files Verified

- `backend/prisma/schema.prisma` — **Untouched**
- `backend/src/data/db.json` — **Untouched**
- `backend/src/services/notifierService.ts` — **Untouched**
- `backend/src/services/reminderScheduler.ts` — **Untouched**
- `frontend/src/utils/dateUtils.ts` & `frontend/tests/dateUtils.test.ts` — **Untouched**
- `backend/.env` — **Untracked by Git**

---

## 4. Security & Auth Behavior Summary

1. **Password Security:** Passwords require `>= 8` characters, hashed via `bcryptjs` (`saltRounds = 10`). API responses pass through `toSafeUser()` and **never** expose `passwordHash` or `discordDmChannelId`.
2. **Account Enumeration Protection:** Invalid email, wrong password, and password login against a Discord-only account (`passwordHash === null`) all return the exact same HTTP `401` message (`"Email hoặc mật khẩu không đúng"`).
3. **Discord OAuth2 CSRF & Token Hygiene:**
   - Generates a 24-byte random hex `state` stored in an `HttpOnly`, `SameSite=Lax` cookie (`discord_oauth_state`, 10-minute expiry) and verified with `crypto.timingSafeEqual`.
   - Always clears the cookie on callback and delivers JWT via URL fragment (`#token=...`) rather than query parameters, then immediately clears the fragment in `AuthCallbackPage`.
   - Implements full **Account Linking** (match `discordUserId` -> match `verified: true` email -> create new user + 1 default calendar).
4. **Strict Data Isolation:** All business endpoints require `requireAuth` and scope every read/create/update/delete by `req.user.id`, rejecting cross-user access with `404` or `400` and ignoring any `userId` supplied in request bodies/queries.
5. **CORS:** Configured with explicit allowed origins parsed from `CORS_ORIGIN` (default `http://localhost:5173`) and `credentials: true`.

---

## 5. Automated Verification Results

### 5.1. Test Suite (`npm test` — 60 / 60 Passed)

Executed against isolated PostgreSQL test database `calendar_tracker_test` (`fileParallelism: false`) with `globalThis.fetch` mocked for all Discord API requests:

| Workspace | Test File | Tests | Result |
| :--- | :--- | :---: | :---: |
| Backend | `backend/tests/auth.api.test.ts` | 8 | **PASS** |
| Backend | `backend/tests/reminders.test.ts` | 12 | **PASS** |
| Backend | `backend/tests/events.api.test.ts` | 15 | **PASS** |
| Backend | `backend/tests/extended.api.test.ts` | 10 | **PASS** |
| Frontend | `frontend/tests/dateUtils.test.ts` | 15 | **PASS** |
| **Total** | **5 Test Files** | **60** | **100% PASS** |

### 5.2. Static Checks & Build

| Check | Command | Result |
| :--- | :--- | :--- |
| Dev DB Re-Seed | `npm run prisma:seed --workspace=backend` | **PASS** (`demo@local.test` / `demo123456`) |
| TypeScript Strict Typecheck | `npm run typecheck` | **0 errors** (`strict: true`, zero `any`) |
| Production Build | `npm run build` | **PASS** (Backend `prisma generate && tsc`, Frontend `tsc --noEmit && vite build`) |
| Secrets & Scope Hygiene | `git status -s` | `backend/.env` untracked; all restricted files untouched |

---

## 6. Manual Testing Guide & Next Steps

### Local Test Walkthrough (`npm run dev`)

1. Open `http://localhost:5173` -> automatically redirects to `/login`.
2. Click **"Đăng ký ngay"** (`/register`), create a brand new account -> logs straight in with 1 empty default calendar (`Lịch mặc định`).
3. Create an event -> click **"Đăng xuất"** in the top navbar -> redirects to `/login`.
4. Log in with seeded demo credentials: **`demo@local.test`** / **`demo123456`** -> sees the 3 seeded calendars and 5 seeded events, completely isolated from the newly registered user.

### Ready for Phase 3

Phase 3 can now build cleanly on top of Phase 2 to add:
- Multi-user Discord Bot DM delivery in `reminderScheduler.ts` & `notifierService.ts` using each user's `discordUserId` and persisted `discordDmChannelId`.
- User Settings page for linking/unlinking Discord accounts.
- `x-cron-secret` (`CRON_SECRET`) protection on `POST /api/reminders/check`.
