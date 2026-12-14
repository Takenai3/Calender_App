# Phase 1 Completion Report — PostgreSQL & Prisma ORM Migration

- **Date:** 2026-12-13
- **Branch:** `feat/multi-user`
- **Specification:** [task_phase_1.md](./task_phase_1.md) (per [AGENT.md](../AGENT.md) v2.0)
- **Overall Status:** **Completed & Verified (100% Pass)**

---

## 1. Executive Summary

Phase 1 successfully migrated the backend persistence layer of **Calendar & Event Tracker** (`calendar-event-tracker`) from local JSON file storage (`backend/src/data/db.json`) to **PostgreSQL 17 + Prisma ORM (`v6.19.3`)** while keeping **100% backward compatibility** with the existing Frontend REST API contract.

All database queries, services, route handlers, and the reminder scheduler are now fully asynchronous (`async/await`) with centralized error handling (`errorHandler`), multi-user schema readiness (`userId` scoped to `DEFAULT_USER_ID = 'user-demo'` for Phase 1), and an isolated PostgreSQL test database (`DATABASE_URL_TEST`).

---

## 2. Dependencies & Tooling Changes

Installed strictly within workspace `backend` (no prohibited libraries added; no Auth libraries added yet):

| Package | Type | Version | Purpose |
| :--- | :--- | :--- | :--- |
| `@prisma/client` | `dependency` | `^6.19.3` | Generated type-safe Prisma Client |
| `prisma` | `devDependency` | `^6.19.3` | Schema validation, migrations, client generation, seeding |

> **Version Note:** Prisma v6 (`^6.19.3`) was pinned intentionally so `provider = "prisma-client-js"` and `url = env("DATABASE_URL")` work natively without requiring Prisma 7+ driver adapter packages (`pg`, `@prisma/adapter-pg`).

### Added/Updated Scripts in `backend/package.json`

- `"build": "prisma generate && tsc"` (removed legacy `db.json` copy step)
- `"start": "node dist/src/server.js"`
- `"prisma:generate": "prisma generate"`
- `"prisma:migrate": "prisma migrate dev"`
- `"prisma:seed": "prisma db seed"`
- `"prisma": { "seed": "tsx prisma/seed.ts" }`

---

## 3. Complete File Inventory

### New Files Created

| File | Description |
| :--- | :--- |
| `backend/prisma/schema.prisma` | Full 6-table PostgreSQL schema + 3 enums + cascade relations + indexes |
| `backend/prisma/migrations/20261213101235_init_multi_user_schema/migration.sql` | Initial Prisma migration applied to both dev & test databases |
| `backend/prisma/seed.ts` | Idempotent `seedDatabase(client)` using `upsert` (reused by CLI seed & test harness) |
| `backend/src/db/prisma.ts` | Global-safe `PrismaClient` singleton (calls `loadEnv()` before initialization) |
| `backend/src/constants/defaultUser.ts` | Temporary Phase 1 user constants (`user-demo`, `demo@local.test`, `Demo User`) |
| `backend/src/middlewares/errorHandler.ts` | `AppError` class + centralized Express error handler (`P2025` -> `404`, `P2002` -> `409`, `P2003` -> `400`, sanitized `500`) |
| `backend/tests/testDb.ts` | Isolated test DB bootstrap enforcing `DATABASE_URL_TEST !== DATABASE_URL`, `TRUNCATE ... CASCADE`, and `seedDatabase` |

### Modified Files (Backend Only)

| File | Summary of Changes |
| :--- | :--- |
| `backend/package.json` | Added Prisma deps, `prisma.seed`, Prisma scripts, updated `build` & `start` |
| `backend/.env.example` | Added `DATABASE_URL` and `DATABASE_URL_TEST` templates |
| `backend/src/services/calendarService.ts` | Async Prisma queries scoped by `userId`; transactional `isDefault` reset; default calendar delete guard (`400`) |
| `backend/src/services/eventService.ts` | Async Prisma queries scoped by `userId`; case-insensitive `category`/`search`; `calendarId` ownership check; `Prisma.JsonNull` handling; typed `parseRecurrenceJson` |
| `backend/src/services/attendeeService.ts` | Async Prisma queries scoped via `event: { userId }`; email & status validation |
| `backend/src/services/notificationService.ts` | Async Prisma queries scoped by `userId`; sorted `createdAt desc`; mark read/unread & mark all read |
| `backend/src/services/reminderScheduler.ts` | Queries `prisma.event.findMany({ include: { calendar: true } })`; replaced JSON arrays with `sent_reminders` table (`UNIQUE(dedupeKey)`) + transactional in-app creation + `P2002` race-condition guard |
| `backend/src/routes/{calendars,events,attendees,notifications,reminders}.ts` | Converted all handlers to `async (req, res, next)` forwarding errors via `next(error)` |
| `backend/src/app.ts` | Mounted centralized `errorHandler` after all routes (kept scheduler out of `app.ts`) |
| `backend/src/server.ts` | Calls `loadEnv()`, starts scheduler on `listen`, and runs `await prisma.$disconnect()` on `SIGINT`/`SIGTERM` |
| `backend/tests/events.api.test.ts` | Migrated to `resetAndSeedTestDb()` / `disconnectTestDb()`; added PostgreSQL cascade delete assertions for `Calendar` and `Event` |
| `backend/tests/extended.api.test.ts` | Migrated to `resetAndSeedTestDb()` / `disconnectTestDb()` |
| `backend/tests/reminders.test.ts` | Migrated to `resetAndSeedTestDb()` / `disconnectTestDb()`; verified `sent_reminders` rows & `UNIQUE(dedupeKey)` constraint (`P2002`) |

### Restricted / Untouched Files Verified

- `frontend/**` — **Zero changes** in Phase 1.
- `backend/src/data/db.json` — **Unmodified** (preserved as seed reference).
- `backend/src/services/notifierService.ts` — **Unmodified** (Discord Bot DM REST v10 stays intact until Phase 3).
- `backend/.env` — **Untracked by Git** (configured locally with dev & test PostgreSQL URLs).

---

## 4. Database Schema & Migrations

Applied migration **`20261213101235_init_multi_user_schema`** to two separate local PostgreSQL 17 databases:
- **Dev DB:** `calendar_tracker` (`prisma migrate dev`)
- **Test DB:** `calendar_tracker_test` (`prisma migrate deploy`)

### Tables Created (6 Models + 3 Enums)

| Prisma Model | PostgreSQL Table | Key Constraints & Relations |
| :--- | :--- | :--- |
| `User` | `users` | `id` PK, `email` `UNIQUE`, `discordUserId` `UNIQUE` nullable, `passwordHash` nullable, `discordDmChannelId` nullable |
| `Calendar` | `calendars` | `userId` FK -> `users.id` (`ON DELETE CASCADE`), `@@index([userId])` |
| `Event` | `events` | `userId` FK -> `users.id` (`CASCADE`), `calendarId` FK -> `calendars.id` (`CASCADE`), `recurrence` (`Json?`), `reminderMinutes` (`Int[]`), indexes on `userId` & `calendarId` |
| `EventAttendee` | `event_attendees` | `eventId` FK -> `events.id` (`CASCADE`), `status` enum (`PENDING` / `ACCEPTED` / `DECLINED`), `@@index([eventId])` |
| `Notification` | `notifications` | `userId` & `eventId` FKs (`CASCADE`), `type` enum (`REMINDER`), indexes on `userId` & `eventId` |
| `SentReminder` | `sent_reminders` | `userId` & `eventId` FKs (`CASCADE`), `channel` enum (`IN_APP` / `DISCORD`), `dedupeKey` **`UNIQUE`** |

### Deduplication Key Format

- In-App: `IN_APP::${userId}::${eventId}::${occurrenceStart}::${minutesBefore}`
- Discord: `DISCORD::${userId}::${eventId}::${occurrenceStart}::${minutesBefore}`

---

## 5. Seed Idempotency Verification

Ran `npm run prisma:seed --workspace=backend` **2 consecutive times** against `calendar_tracker`. Both runs exited `0` with zero errors and produced the exact expected row counts (no duplicate records):

| Table | Row Count After 2x Seed | Seeded Records |
| :--- | :---: | :--- |
| `users` | `1` | `user-demo` (`demo@local.test`) |
| `calendars` | `3` | `cal-work` (default), `cal-personal`, `cal-study` |
| `events` | `5` | `evt-1` .. `evt-5` (timed, all-day, `WEEKLY`, `DAILY`) |
| `event_attendees` | `3` | `att-1` .. `att-3` |
| `notifications` | `2` | `notif-1`, `notif-2` |

---

## 6. Automated Verification Results

### 6.1. Test Suite (`npm test` — 52 / 52 Passed)

Executed against isolated PostgreSQL test database `calendar_tracker_test` with `fileParallelism: false` and `globalThis.fetch` mocked for Discord API calls:

| Workspace | Test File | Tests | Result |
| :--- | :--- | :---: | :---: |
| Backend | `backend/tests/reminders.test.ts` | 12 | **PASS** |
| Backend | `backend/tests/events.api.test.ts` | 15 | **PASS** |
| Backend | `backend/tests/extended.api.test.ts` | 10 | **PASS** |
| Frontend | `frontend/tests/dateUtils.test.ts` | 15 | **PASS** |
| **Total** | **4 Test Files** | **52** | **100% PASS** |

### 6.2. Static Checks & Build

| Check | Command | Result |
| :--- | :--- | :--- |
| Prisma Schema Validation | `npx prisma validate` | **PASS** |
| Prisma Client Generation | `npx prisma generate` | **PASS** (`v6.19.3`) |
| TypeScript Strict Typecheck | `npm run typecheck` | **0 errors** (Backend + Frontend, `strict: true`, zero `any`) |
| Production Build | `npm run build` | **PASS** (`prisma generate && tsc`, `tsc --noEmit && vite build`) |
| Git Hygiene | `git status -s` | `backend/.env` untracked, `db.json` & `notifierService.ts` untouched |

---

## 7. Running Locally & Next Steps

### Run Locally

```powershell
# From D:\CNWeb Project\Calender_App
npm run dev
# (Use npm.cmd run dev if PowerShell blocks npm.ps1)
```

- **Frontend:** `http://localhost:5173` (loads the 3 seeded calendars and 5 seeded events directly from PostgreSQL `calendar_tracker`)
- **Backend API:** `http://localhost:4000/api`
- **Inspect DB visually (optional):** `npx prisma studio` inside `backend/`

### Ready for Phase 2 (Dual Auth & Data Isolation)

Because every service method already accepts `userId: string = DEFAULT_USER_ID` and filters all Prisma queries by `userId`, Phase 2 can introduce `bcryptjs`, `jsonwebtoken`, `requireAuth` middleware, Email/Password auth, Discord OAuth2, and `req.user.id` route injection with minimal refactoring.
