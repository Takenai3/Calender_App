# TASK — PHASE 1: Chuyển tầng lưu trữ từ `db.json` sang PostgreSQL (Prisma ORM)

Tài liệu này là đặc tả **Phase 1** trong lộ trình nâng cấp dự án **Website Theo Dõi Lịch & Sự Kiện** (`calendar-event-tracker`) lên kiến trúc Multi-User theo `AGENT.md` (v2.0).

**Mục tiêu Phase 1:**
* Thay thế hoàn toàn việc đọc/ghi `backend/src/data/db.json` bằng **PostgreSQL + Prisma ORM**.
* Chuyển toàn bộ `services/`, `routes/` và `reminderScheduler.ts` sang `async/await` kèm error-handling middleware tập trung.
* Thiết kế sẵn schema đầy đủ 6 bảng (có `userId`), tạm thời gắn toàn bộ dữ liệu vào **1 tài khoản mặc định** (`DEFAULT_USER_ID = 'user-demo'`) để **giữ nguyên 100% tương thích API với Frontend hiện tại**.
* Cô lập bộ test `Vitest + Supertest` sang một PostgreSQL database test riêng (`DATABASE_URL_TEST`).

> **Quy tắc bắt buộc (theo `AGENT.md` v2.0):**
> * Thực hiện trên nhánh Git riêng (ví dụ: `git checkout -b feat/multi-user`).
> * Chỉ sử dụng **TypeScript (`strict: true`)**, **không** tạo file `.js`/`.jsx`, **không** dùng `any`.
> * Chỉ được cài thêm `prisma` (devDependency) và `@prisma/client` (dependency) trong workspace `backend`.
> * **CHƯA** cài đặt Auth (`bcryptjs`, `jsonwebtoken`, Discord OAuth2) trong Phase 1 — để sang Phase 2.
> * **CHƯA** chỉnh sửa bất kỳ file nào trong `frontend/`.
> * Không commit file `.env` chứa chuỗi kết nối database hoặc secret.

---

## 1. Phạm vi File (Scope Control)

### Được phép tạo mới
* `backend/prisma/schema.prisma`
* `backend/prisma/migrations/**` (sinh tự động bởi `prisma migrate dev`)
* `backend/prisma/seed.ts`
* `backend/src/db/prisma.ts`
* `backend/src/constants/defaultUser.ts`
* `backend/src/middlewares/errorHandler.ts`
* `backend/tests/testDb.ts`

### Được phép chỉnh sửa
* `backend/package.json` — Thêm dependencies của Prisma, cấu hình `prisma.seed`, thêm scripts Prisma và cập nhật script `build`.
* `backend/.env.example` — Bổ sung `DATABASE_URL` và `DATABASE_URL_TEST`.
* `backend/src/services/calendarService.ts`
* `backend/src/services/eventService.ts`
* `backend/src/services/attendeeService.ts`
* `backend/src/services/notificationService.ts`
* `backend/src/services/reminderScheduler.ts`
* `backend/src/routes/calendars.ts`
* `backend/src/routes/events.ts`
* `backend/src/routes/attendees.ts`
* `backend/src/routes/notifications.ts`
* `backend/src/routes/reminders.ts`
* `backend/src/app.ts` — Đăng ký `errorHandler` ở cuối chuỗi middleware.
* `backend/src/server.ts` — Gọi `await prisma.$disconnect()` khi nhận `SIGINT` / `SIGTERM`.
* `backend/tests/events.api.test.ts` — Chuyển sang dùng `DATABASE_URL_TEST`.
* `backend/tests/reminders.test.ts` — Chuyển sang dùng `DATABASE_URL_TEST`.

### Cấm chỉnh sửa trong Phase 1
* Toàn bộ thư mục `frontend/**`
* `backend/src/data/db.json` (giữ nguyên làm bản tham chiếu seed data)
* `backend/src/services/notifierService.ts` (giữ nguyên hoạt động gửi Discord Bot DM hiện tại; sẽ nâng cấp đa người dùng ở Phase 3)

---

## 2. Yêu cầu Cài đặt Chi tiết

### 2.1. Cài đặt Prisma & Biến môi trường
- [x] Cài đặt trong workspace `backend`:
  ```bash
  npm install @prisma/client --workspace=backend
  npm install -D prisma --workspace=backend
  ```
- [x] Cập nhật `backend/.env.example`, bổ sung 2 biến ở đầu file:
  ```env
  DATABASE_URL="postgresql://postgres:postgres@localhost:5432/calendar_tracker?schema=public"
  DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/calendar_tracker_test?schema=public"
  ```
- [x] Cập nhật `backend/package.json`:
  * Thêm mục `"prisma": { "seed": "tsx prisma/seed.ts" }`.
  * Thêm các scripts tiện ích:
    * `"prisma:generate": "prisma generate"`
    * `"prisma:migrate": "prisma migrate dev"`
    * `"prisma:seed": "prisma db seed"`
  * Cập nhật script `"build"` thành `"prisma generate && tsc"` (không cần copy `db.json` vào `dist/` nữa).

### 2.2. Định nghĩa Schema — `backend/prisma/schema.prisma`
- [x] Cấu hình `generator client { provider = "prisma-client-js" }` và `datasource db { provider = "postgresql"; url = env("DATABASE_URL") }`.
- [x] Định nghĩa 3 enum:
  * `AttendeeStatus`: `PENDING`, `ACCEPTED`, `DECLINED`
  * `NotificationType`: `REMINDER`
  * `ReminderChannel`: `IN_APP`, `DISCORD`
- [x] Định nghĩa đầy đủ 6 model khớp `AGENT.md` (v2.0), map tên bảng dạng `snake_case` bằng `@@map(...)`:
  1. **`User` (`@@map("users")`)**:
     * `id String @id @default(cuid())`
     * `email String @unique`
     * `passwordHash String?`
     * `displayName String`
     * `avatarUrl String?`
     * `discordUserId String? @unique`
     * `discordDmChannelId String?`
     * `createdAt DateTime @default(now())`
     * `updatedAt DateTime @updatedAt`
     * Relations tới `calendars`, `events`, `notifications`, `sentReminders`.
  2. **`Calendar` (`@@map("calendars")`)**:
     * `id String @id @default(cuid())`
     * `userId String` -> FK tới `User.id` (`onDelete: Cascade`)
     * `name String`
     * `description String @default("")`
     * `color String`
     * `isDefault Boolean @default(false)`
     * `isVisible Boolean @default(true)`
     * `createdAt DateTime @default(now())`
     * `updatedAt DateTime @updatedAt`
     * `@@index([userId])`
  3. **`Event` (`@@map("events")`)**:
     * `id String @id @default(cuid())`
     * `userId String` -> FK tới `User.id` (`onDelete: Cascade`)
     * `calendarId String` -> FK tới `Calendar.id` (`onDelete: Cascade`)
     * `title String`
     * `description String @default("")`
     * `startTime String` *(giữ dạng chuỗi theo chuẩn ISO 8601 UTC hoặc `YYYY-MM-DD`)*
     * `endTime String`
     * `isAllDay Boolean @default(false)`
     * `location String @default("")`
     * `color String`
     * `category String @default("")`
     * `recurrence Json?`
     * `reminderMinutes Int[] @default([])`
     * `createdAt DateTime @default(now())`
     * `updatedAt DateTime @updatedAt`
     * `@@index([userId])`, `@@index([calendarId])`
  4. **`EventAttendee` (`@@map("event_attendees")`)**:
     * `id String @id @default(cuid())`
     * `eventId String` -> FK tới `Event.id` (`onDelete: Cascade`)
     * `email String`
     * `status AttendeeStatus @default(PENDING)`
     * `@@index([eventId])`
  5. **`Notification` (`@@map("notifications")`)**:
     * `id String @id @default(cuid())`
     * `userId String` -> FK tới `User.id` (`onDelete: Cascade`)
     * `eventId String` -> FK tới `Event.id` (`onDelete: Cascade`)
     * `type NotificationType @default(REMINDER)`
     * `message String`
     * `isRead Boolean @default(false)`
     * `createdAt DateTime @default(now())`
     * `@@index([userId])`, `@@index([eventId])`
  6. **`SentReminder` (`@@map("sent_reminders")`)**:
     * `id String @id @default(cuid())`
     * `userId String` -> FK tới `User.id` (`onDelete: Cascade`)
     * `eventId String` -> FK tới `Event.id` (`onDelete: Cascade`)
     * `channel ReminderChannel`
     * `dedupeKey String @unique`
     * `sentAt DateTime @default(now())`
     * `@@index([userId])`, `@@index([eventId])`
- [x] Chạy migration đầu tiên: `npx prisma migrate dev --name init_multi_user_schema`.

### 2.3. Prisma Singleton, Default User & Error Handler
- [x] **`backend/src/db/prisma.ts`:**
  * Export singleton `prisma: PrismaClient` (tái sử dụng instance qua `globalThis` khi chạy dev hot-reload với `tsx watch` để tránh rò rỉ connection).
- [x] **`backend/src/constants/defaultUser.ts`:**
  * Định nghĩa hằng số tạm phục vụ Phase 1 (sẽ thay bằng `req.user.id` ở Phase 2):
    ```ts
    export const DEFAULT_USER_ID = 'user-demo';
    export const DEFAULT_USER_EMAIL = 'demo@local.test';
    export const DEFAULT_USER_NAME = 'Demo User';
    ```
- [x] **`backend/src/middlewares/errorHandler.ts`:**
  * Tạo class lỗi tùy biến `AppError(statusCode: number, message: string)` (hoặc helper tương đương) để các service ném lỗi nghiệp vụ rõ ràng (`400`, `404`, `403`).
  * Xử lý các mã lỗi phổ biến của `Prisma.PrismaClientKnownRequestError`:
    * `P2025` (Record not found) -> HTTP `404`.
    * `P2002` (Unique constraint violation) -> HTTP `409`.
    * `P2003` (Foreign key constraint violation) -> HTTP `400`.
  * Mọi lỗi không xác định khác -> log an toàn (không in `DATABASE_URL` hay token) và trả về HTTP `500` với `{ error: 'Lỗi hệ thống nội bộ' }`.

### 2.4. Script Seed dữ liệu mẫu — `backend/prisma/seed.ts`
- [x] Export hàm `seedDatabase(client: PrismaClient): Promise<void>` để tái sử dụng được cho cả CLI `prisma db seed` lẫn `backend/tests/testDb.ts`.
- [x] Sử dụng `upsert` (idempotent — chạy nhiều lần liên tiếp không báo lỗi và không tạo trùng bản ghi):
  * Tạo tài khoản `user-demo` (`email: 'demo@local.test'`, `passwordHash: null`, `displayName: 'Demo User'`).
  * Seed nguyên vẹn dữ liệu mẫu từ `backend/src/data/db.json` (3 calendars `cal-work`, `cal-personal`, `cal-study`; 5 events `evt-1`..`evt-5`; 3 attendees `att-1`..`att-3`; 2 notifications `notif-1`..`notif-2`), tất cả gắn `userId: DEFAULT_USER_ID`.
- [x] Chỉ tự gọi `seedDatabase(prisma)` và `await prisma.$disconnect()` khi file được chạy trực tiếp (`require.main === module`).

### 2.5. Chuyển Services sang `async/await` + Prisma
> **Thiết kế chuẩn bị cho Phase 2:** Mọi hàm service đều nhận tham số `userId: string = DEFAULT_USER_ID` ngay từ bây giờ và lọc truy vấn theo `userId`. Nhờ đó, ở Phase 2 chỉ cần truyền `req.user.id` từ route vào mà không phải đổi lại chữ ký hàm.

- [x] **Giữ nguyên response format (Backward-Compatible):**
  * Chuyển đổi các trường `Date` của Prisma (`updatedAt`, `createdAt`) sang chuỗi ISO (`.toISOString()`) và map `recurrence` từ `Prisma.JsonValue` sang `RecurrenceRule | null` bằng hàm helper tường minh (không dùng `any`).
- [x] **`backend/src/services/calendarService.ts`:**
  * `getAllCalendars(userId = DEFAULT_USER_ID)`
  * `getCalendarById(id, userId = DEFAULT_USER_ID)`
  * `createCalendar(input, userId = DEFAULT_USER_ID)`: Validate `name` không rỗng (`400`). Nếu `isDefault === true`, dùng `prisma.$transaction` để reset các lịch khác **của cùng `userId`** về `isDefault: false` trước khi tạo.
  * `updateCalendar(id, input, userId = DEFAULT_USER_ID)`: Không tìm thấy hoặc khác `userId` -> trả `null` (`404`). Validate `name` nếu được gửi lên. Dùng `prisma.$transaction` khi bật `isDefault: true`.
  * `deleteCalendar(id, userId = DEFAULT_USER_ID)`: Không tìm thấy -> `false` (`404`). Nếu `isDefault === true` -> throw `AppError(400, ...)`. Xóa bằng `prisma.calendar.delete` (PostgreSQL tự cascade `events`, `attendees`, `notifications`, `sent_reminders`).
- [x] **`backend/src/services/eventService.ts`:**
  * Giữ nguyên logic `normalizeEventTime` và `validateTimeRange`.
  * `getAllEvents(filters?, userId = DEFAULT_USER_ID)`: Lọc theo `userId`, `calendarId`, `category` (`equals: ..., mode: 'insensitive'`), và `search` (`OR` trên `title`, `description`, `location` với `contains: ..., mode: 'insensitive'`).
  * `getEventById(id, userId = DEFAULT_USER_ID)`
  * `createEvent(input, userId = DEFAULT_USER_ID)`: Validate bắt buộc, kiểm tra `calendarId` tồn tại **và thuộc `userId`** (`400`), chuẩn hóa & kiểm tra khoảng thời gian, lưu vào PostgreSQL. Lưu `recurrence: input.recurrence ?? Prisma.JsonNull`.
  * `updateEvent(id, input, userId = DEFAULT_USER_ID)`: Tìm sự kiện theo `id` & `userId` (`null` -> `404`), kiểm tra `calendarId` mới nếu thay đổi, merge `isAllDay` / `startTime` / `endTime` với bản ghi cũ trước khi normalize & validate, lưu cập nhật.
  * `deleteEvent(id, userId = DEFAULT_USER_ID)`: Xóa bản ghi (cascade tự động tới `attendees`, `notifications`, `sent_reminders`).
- [x] **`backend/src/services/attendeeService.ts`:**
  * `getAttendees(eventId?, userId = DEFAULT_USER_ID)`: Lọc thông qua `event: { userId }` (và `eventId` nếu có).
  * `createAttendee(input, userId = DEFAULT_USER_ID)`: Kiểm tra `eventId` tồn tại và thuộc `userId` (`400`), validate định dạng email (`400`), tạo mới với `status: 'PENDING'`.
  * `updateAttendeeStatus(id, status, userId = DEFAULT_USER_ID)`: Validate `status` (`400`), xác minh attendee thuộc event của `userId` (`null` -> `404`), cập nhật.
  * `deleteAttendee(id, userId = DEFAULT_USER_ID)`: Xác minh thuộc event của `userId` rồi xóa.
- [x] **`backend/src/services/notificationService.ts`:**
  * `getAllNotifications(userId = DEFAULT_USER_ID)`: `orderBy: { createdAt: 'desc' }`.
  * `createNotification(input, userId = DEFAULT_USER_ID)`: Kiểm tra `message` không rỗng và `eventId` tồn tại thuộc `userId` (`400`).
  * `markNotificationRead(id, isRead = true, userId = DEFAULT_USER_ID)`
  * `markAllNotificationsRead(userId = DEFAULT_USER_ID)`
  * `deleteNotification(id, userId = DEFAULT_USER_ID)`
- [x] **`backend/src/services/reminderScheduler.ts`:**
  * Đọc danh sách `events` kèm `calendar` từ Prisma (`prisma.event.findMany({ include: { calendar: true } })`).
  * Thay thế cơ chế đọc/ghi mảng `sentInAppReminders` / `sentDiscordReminders` bằng bảng `sent_reminders`:
    * `inAppKey = "IN_APP::${event.userId}::${event.id}::${occurrenceStart}::${minutesBefore}"`
    * `discordKey = "DISCORD::${event.userId}::${event.id}::${occurrenceStart}::${minutesBefore}"`
    * **In-App:** Kiểm tra `sentReminder.findUnique({ where: { dedupeKey: inAppKey } })`. Nếu chưa có, tạo đồng thời `notification` và `sentReminder` trong `prisma.$transaction` (nếu gặp lỗi unique `P2002` do race condition thì bỏ qua an toàn).
    * **Discord:** Kiểm tra `sentReminder.findUnique({ where: { dedupeKey: discordKey } })`. Nếu chưa có, gọi `sendDiscordReminder(...)`. **Chỉ** tạo bản ghi `sentReminder` (`channel: 'DISCORD'`) khi `result.status === 'sent'`.

### 2.6. Cập nhật Routes, `app.ts` & `server.ts`
- [x] Cập nhật toàn bộ route handlers trong `backend/src/routes/{calendars,events,attendees,notifications,reminders}.ts` sang `async (req, res, next)` và bọc `try { ... } catch (err) { next(err); }`.
- [x] `backend/src/app.ts`: Mount `app.use(errorHandler)` sau cùng (sau mọi route). Giữ nguyên nguyên tắc **không** chạy `startReminderScheduler()` trong `app.ts`.
- [x] `backend/src/server.ts`: Trong handler `SIGINT` và `SIGTERM`, gọi `stopReminderScheduler()`, đóng HTTP server và chạy `await prisma.$disconnect()`.

---

## 3. Cô lập Database Kiểm thử (`backend/tests/`)

- [x] Tạo `backend/tests/testDb.ts`:
  * Gọi `loadEnv()` để đọc `backend/.env` nếu chạy local.
  * Kiểm tra bắt buộc:
    1. `process.env.DATABASE_URL_TEST` phải được khai báo.
    2. `process.env.DATABASE_URL_TEST !== process.env.DATABASE_URL` (chặn tuyệt đối nguy cơ xóa nhầm database dev/production).
  * Gán `process.env.DATABASE_URL = process.env.DATABASE_URL_TEST` trước khi khởi tạo/import `prisma`.
  * Export `resetAndSeedTestDb()`: xóa sạch các bảng bằng `prisma.$executeRawUnsafe('TRUNCATE TABLE "sent_reminders", "notifications", "event_attendees", "events", "calendars", "users" CASCADE;')`, sau đó gọi `await seedDatabase(prisma)`.
- [x] Cập nhật `backend/tests/events.api.test.ts` và `backend/tests/reminders.test.ts`:
  * Gọi `await resetAndSeedTestDb()` trong `beforeEach`.
  * Gọi `await prisma.$disconnect()` trong `afterAll`.
  * Bổ sung kiểm tra:
    * Cascade delete khi xóa `Calendar` hoặc `Event` trong PostgreSQL.
    * Chống gửi trùng bằng ràng buộc `UNIQUE(dedupeKey)` của bảng `sent_reminders`.
- [x] Xác nhận `backend/vitest.config.ts` vẫn giữ `fileParallelism: false`.

---

## 4. Checklist Nghiệm thu (Definition of Done)

- [x] `npx prisma validate` và `npx prisma generate` chạy không lỗi trong `backend/`.
- [x] Migration áp dụng sạch lên cả `DATABASE_URL` (dev) và `DATABASE_URL_TEST` (test).
- [x] Chạy `npm run prisma:seed --workspace=backend` **2 lần liên tiếp** không lỗi và số lượng bản ghi không bị nhân đôi.
- [x] `npm test` tại thư mục gốc -> **PASS 100%** (bao gồm toàn bộ Backend API tests, Reminder tests và Frontend unit tests).
- [x] `npm run typecheck` -> **0 lỗi** (`strict: true`, không dùng `any`).
- [x] `npm run build` -> Build thành công cả `backend` và `frontend`.
- [x] Chạy `npm run dev`: Frontend mở bình thường, hiển thị đủ 3 lịch và 5 sự kiện mẫu từ PostgreSQL, thêm/sửa/xóa lưu bền vững vào database.
- [x] `git status` xác nhận `frontend/**` và `backend/src/data/db.json` không bị sửa đổi, và không có file `.env` nào bị track.