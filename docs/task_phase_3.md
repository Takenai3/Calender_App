# TASK — PHASE 3: Discord Bot DM Đa Người Dùng, Trang Cài Đặt & Bảo Mật Cron

Tài liệu này là đặc tả **Phase 3** trong lộ trình nâng cấp dự án **Website Theo Dõi Lịch & Sự Kiện** (`calendar-event-tracker`) lên kiến trúc Multi-User theo `AGENT.md` (v2.0).

**Mục tiêu Phase 3:**
- Nâng cấp `notifierService.ts` và `reminderScheduler.ts` để gửi **Discord Bot DM riêng cho từng user** dựa trên `user.discordUserId` trong PostgreSQL, lưu cache `discordDmChannelId` bền vững trong database (thay cho `Map` trên RAM), và gửi tuần tự kèm delay ngắn để tránh rate limit.
- Bảo vệ endpoint `POST /api/reminders/check` bằng header **`x-cron-secret`** (`CRON_SECRET`), và giới hạn `POST /api/reminders/test` chỉ gửi DM cho **chính user đang đăng nhập**.
- Bổ sung API và trang **Cài đặt (`/settings`)** cho phép người dùng xem trạng thái, liên kết/cập nhật `discordUserId`, hủy liên kết Discord (có chặn tự khóa tài khoản nếu chưa có mật khẩu), và bấm test DM ngay trên web.

> **Quy tắc bắt buộc (theo `AGENT.md` v2.0):**
> - Thực hiện tiếp trên nhánh `feat/multi-user`.
> - Chỉ sử dụng **TypeScript (`strict: true`)**, **không** tạo file `.js`/`.jsx`, **không** dùng `any`.
> - **Không cài thêm bất kỳ npm package nào** (dùng `fetch()`, `crypto.timingSafeEqual`, `AbortSignal.timeout()` có sẵn của Node.js `>=20`).
> - **Tuyệt đối không** trả về `passwordHash` hoặc `discordDmChannelId` trong API response; **không** log `DISCORD_BOT_TOKEN` hoặc `CRON_SECRET`.

---

## 1. Phạm vi File (Scope Control)

### Backend — Tạo mới
- `backend/src/middlewares/requireCronSecret.ts` — Middleware kiểm tra header `x-cron-secret`.

### Backend — Chỉnh sửa
- `backend/.env.example` — Bổ sung `CRON_SECRET`, `REMINDER_DISCORD_DELAY_MS` (ghi chú `DISCORD_USER_ID` không còn dùng ở runtime).
- `backend/src/middlewares/errorHandler.ts` — Thêm `CRON_SECRET` vào danh sách ẩn của log sanitizer.
- `backend/src/services/notifierService.ts` — Chuyển từ `DISCORD_USER_ID` tĩnh + `Map` cache sang đọc/lưu `discordDmChannelId` theo từng user trong PostgreSQL.
- `backend/src/services/reminderScheduler.ts` — Quét sự kiện kèm thông tin `user`, gửi DM tuần tự kèm delay, bỏ qua user chưa gắn `discordUserId`, cách ly lỗi giữa các user.
- `backend/src/services/authService.ts` — Thêm `linkDiscordUserId(userId, discordUserId)` và `unlinkDiscord(userId)`.
- `backend/src/routes/auth.ts` — Thêm `PATCH /api/auth/discord` và `DELETE /api/auth/discord` (đều gắn `requireAuth`).
- `backend/src/routes/reminders.ts` — Gắn `requireCronSecret` cho `POST /api/reminders/check`; cập nhật `POST /api/reminders/test` chỉ gửi cho `req.user!.id`.
- `backend/tests/reminders.test.ts` — Cập nhật & bổ sung test cho `x-cron-secret`, persist `discordDmChannelId`, đa người dùng, và cách ly lỗi.
- `backend/tests/auth.api.test.ts` — Bổ sung test cho `PATCH /api/auth/discord` và `DELETE /api/auth/discord`.

### Frontend — Tạo mới
- `frontend/src/pages/SettingsPage.tsx` — Trang cài đặt tài khoản & kết nối Discord Bot DM.

### Frontend — Chỉnh sửa
- `frontend/.env.example` — Bổ sung `VITE_DISCORD_SERVER_INVITE_URL=""`.
- `frontend/src/api/authApi.ts` — Thêm `linkDiscordUserId`, `unlinkDiscord`, `sendTestDiscordDm`.
- `frontend/src/contexts/AuthContext.tsx` — Expose thêm `refreshUser()` (hoặc `setUser`) để đồng bộ state sau khi link/unlink Discord.
- `frontend/src/App.tsx` — Thêm route `/settings` bọc trong `<ProtectedRoute>`.
- `frontend/src/components/layout/Navbar.tsx` — Thêm nút/link icon `Settings` dẫn tới `/settings`.

### Cấm chỉnh sửa trong Phase 3
- `backend/prisma/schema.prisma` (các cột `discordUserId` và `discordDmChannelId` đã có sẵn từ Phase 1).
- `backend/src/data/db.json`
- `backend/src/constants/defaultUser.ts` (giữ nguyên nếu `seed.ts` / `testDb.ts` đang import).
- `frontend/src/utils/dateUtils.ts` & `frontend/tests/dateUtils.test.ts`

---

## 2. Yêu cầu Cài đặt Backend (`/backend`)

### 2.1. Biến môi trường & Sanitizer
- [x] Cập nhật `backend/.env.example`:
  ```env
  CRON_SECRET="change-me-to-a-long-random-cron-secret"
  REMINDER_DISCORD_DELAY_MS=300
  ```
- [x] Cập nhật `backend/src/middlewares/errorHandler.ts` để che `CRON_SECRET` nếu xuất hiện trong thông điệp lỗi/log.

### 2.2. Middleware `requireCronSecret` (`backend/src/middlewares/requireCronSecret.ts`)
- [x] Đọc `expectedSecret = process.env.CRON_SECRET?.trim()`.
  - Nếu chưa cấu hình (rỗng) -> trả HTTP `503` `{ error: 'CRON_SECRET chưa được cấu hình' }` (tránh fail-open trên production).
- [x] Đọc `providedSecret = req.header('x-cron-secret')?.trim() ?? ''`.
- [x] So sánh bằng `Buffer.from(...)` và `crypto.timingSafeEqual` (kiểm tra `bufA.length === bufB.length` trước khi gọi `timingSafeEqual`).
- [x] Nếu thiếu hoặc không khớp -> trả HTTP `401` `{ error: 'Unauthorized cron request' }`.

### 2.3. Nâng cấp `notifierService.ts` (Persistent DM Channel Cache)
- [x] Định nghĩa kiểu target rõ ràng:
  ```ts
  export interface DiscordDmTarget {
    userId: string;
    discordUserId: string;
    discordDmChannelId: string | null;
  }

  export interface NotifyResult {
    status: 'sent' | 'skipped' | 'failed';
    reason?: string;
    dmChannelId?: string | null; // trả về giá trị mới nhất để caller đồng bộ trong cùng chu kỳ quét
  }
  ```
- [x] Gỡ bỏ `Map` cache trên RAM (`dmChannelCache`). Thay bằng đọc/ghi trực tiếp vào bảng `users` qua `prisma.user.update`:
  1. Nếu thiếu `DISCORD_BOT_TOKEN` -> log cảnh báo nhẹ và trả `{ status: 'skipped', reason: 'DISCORD_BOT_TOKEN is not configured' }`.
  2. Nếu `target.discordDmChannelId` đã có -> dùng luôn `channelId`.
  3. Nếu `target.discordDmChannelId === null` -> gọi `POST https://discord.com/api/v10/users/@me/channels` với `{ recipient_id: target.discordUserId }` (`AbortSignal.timeout(5000)`). Lấy `id`, lưu vào PostgreSQL:
     `await prisma.user.update({ where: { id: target.userId }, data: { discordDmChannelId: channelId } })`.
  4. Gửi `POST https://discord.com/api/v10/channels/${channelId}/messages` (`AbortSignal.timeout(5000)`).
  5. Nếu `res.ok` -> trả `{ status: 'sent', dmChannelId: channelId }`.
  6. Nếu `res.status === 403 || res.status === 404` -> reset cache trong DB (`discordDmChannelId: null`) và trả `{ status: 'failed', reason: ..., dmChannelId: null }`.
  7. Mọi lỗi HTTP khác hoặc timeout/network exception -> trả `{ status: 'failed', reason: ... }`, **không** throw, **không** log `DISCORD_BOT_TOKEN`.
- [x] Cập nhật `sendDiscordReminder(payload)` nhận `target: DiscordDmTarget` và gọi `sendDiscordDm`. Giữ nguyên định dạng Discord Embed với múi giờ `REMINDER_TIMEZONE` (`Asia/Ho_Chi_Minh`).

### 2.4. Nâng cấp `reminderScheduler.ts` (Đa người dùng & Rate Limit)
- [x] Query sự kiện kèm `calendar` và `user`:
  ```ts
  const events = await prisma.event.findMany({
    include: {
      calendar: true,
      user: {
        select: {
          id: true,
          discordUserId: true,
          discordDmChannelId: true,
        },
      },
    },
  });
  ```
- [x] Giữ nguyên logic tạo **In-App notification** cho mọi sự kiện đến hạn (không phụ thuộc vào việc user có gắn Discord hay không).
- [x] Với **Discord Bot DM**:
  - Nếu `!event.user.discordUserId` -> tăng `discord.skipped`, **không** gọi Discord API, **không** ghi `sent_reminders`.
  - Dùng một `Map<string, string | null>` **cục bộ bên trong hàm `checkAndDispatchReminders`** để giữ `discordDmChannelId` vừa mở được trong chính chu kỳ quét đó (tránh gọi `users/@me/channels` 2 lần nếu 1 user có 2 sự kiện đến hạn cùng phút).
  - Gửi tuần tự trong vòng `for...of`. Nếu vừa thực hiện một lần gọi Discord API (không phải `skipped`), chờ `delayMs` đọc từ `process.env.REMINDER_DISCORD_DELAY_MS` (mặc định `300` ms; nếu `<= 0` thì bỏ qua delay) trước lần gửi kế tiếp.
  - **Chỉ** ghi bản ghi `sent_reminders` (`channel: 'DISCORD'`) khi `result.status === 'sent'`.
  - Bọc xử lý từng mốc nhắc bằng `try ... catch` an toàn để lỗi ở 1 user **không** làm gián đoạn việc gửi cho các user khác.

### 2.5. Routes `reminders.ts`
- [x] `POST /api/reminders/check`: Gắn middleware `requireCronSecret`. Trả `200` kèm `ReminderCheckSummary`.
- [x] `POST /api/reminders/test`: Giữ middleware `requireAuth`.
  - **Bỏ qua** mọi `userId` / `discordUserId` gửi từ `req.body` (chỉ được phép gửi cho chính `req.user!.id` để chống spam người khác).
  - Truy vấn `user` hiện tại từ DB. Nếu `!user.discordUserId` -> trả HTTP `400` `{ error: 'Tài khoản chưa liên kết Discord User ID' }`.
  - Gọi `sendDiscordDm` với tin nhắn kiểm tra kết nối -> trả `200` (`sent`), `400`/`503` (`skipped` do thiếu bot token), hoặc `502` (`failed` kèm mô tả ngắn không lộ token).

### 2.6. API Liên kết / Hủy liên kết Discord (`authService.ts` & `routes/auth.ts`)
- [x] **`PATCH /api/auth/discord`** (gắn `requireAuth`):
  - Body: `{ discordUserId: string }`.
  - Trim và kiểm tra khớp Discord Snowflake regex `/^\d{17,20}$/`. Sai -> `AppError(400, 'Discord User ID phải gồm 17 đến 20 chữ số')`.
  - Nếu `discordUserId` đã thuộc về một tài khoản **khác** -> `AppError(409, 'Discord User ID này đã được liên kết với tài khoản khác')`.
  - Cập nhật `discordUserId` và đặt `discordDmChannelId: null` (nếu giá trị thay đổi) để mở lại kênh DM mới đúng người.
  - Trả về `200` `{ user: toSafeUser(updatedUser) }`.
- [x] **`DELETE /api/auth/discord`** (gắn `requireAuth`):
  - Tìm `user` hiện tại. Nếu `!user.passwordHash` -> **chặn tự khóa tài khoản**, ném `AppError(400, 'Không thể hủy liên kết Discord khi tài khoản chưa có mật khẩu')`.
  - Cập nhật `discordUserId: null` và `discordDmChannelId: null`.
  - Trả về `200` `{ user: toSafeUser(updatedUser) }`.

---

## 3. Yêu cầu Cài đặt Frontend (`/frontend`)

- [x] **`frontend/.env.example`:** Thêm `VITE_DISCORD_SERVER_INVITE_URL=""`.
- [x] **`frontend/src/api/authApi.ts`:**
  - `linkDiscordUserId(discordUserId: string): Promise<AuthUser>` (`PATCH /api/auth/discord`)
  - `unlinkDiscord(): Promise<AuthUser>` (`DELETE /api/auth/discord`)
  - `sendTestDiscordDm(): Promise<{ message: string }>` (`POST /api/reminders/test`)
- [x] **`frontend/src/contexts/AuthContext.tsx`:** Bổ sung `updateUser(user: AuthUser): void` (hoặc `refreshUser(): Promise<void>`) để cập nhật state ngay khi người dùng thay đổi cấu hình Discord.
- [x] **`frontend/src/pages/SettingsPage.tsx`** (Tailwind CSS đồng bộ giao diện `slate`/`blue` hiện tại):
  - Header có nút **"Quay lại lịch"** (`<Link to="/">`).
  - **Thẻ Thông tin tài khoản:** Hiển thị `displayName`, `email`, và nhãn trạng thái đăng nhập (Email/Mật khẩu, Discord, hoặc cả hai dựa trên `hasPassword` và `discordUserId`).
  - **Thẻ Nhắc lịch qua Discord Bot DM:**
    - Badge trạng thái: **Đã liên kết** (xanh lá, hiện `discordUserId`) hoặc **Chưa liên kết** (xám).
    - Nếu `import.meta.env.VITE_DISCORD_SERVER_INVITE_URL` có giá trị: hiển thị nút/link mở tab mới **"Tham gia Server Discord chung"** kèm lưu ý ngắn (bot cần ở chung ít nhất 1 server và bạn cần bật quyền nhận Direct Messages từ thành viên server đó).
    - Form nhập/cập nhật `Discord User ID` (kèm hướng dẫn bật *Developer Mode -> Copy User ID*), validate 17–20 chữ số inline trước khi gửi.
    - Nút **"Gửi DM thử nghiệm"** (disable khi chưa liên kết hoặc đang loading; hiện banner thành công hoặc lỗi rõ ràng).
    - Nút **"Hủy liên kết Discord"** (chỉ hiện khi đã liên kết; nếu `!user.hasPassword` thì `disabled` kèm dòng giải thích *"Tài khoản tạo bằng Discord chưa có mật khẩu nên không thể hủy liên kết"*).
- [x] **`frontend/src/App.tsx`:** Thêm `<Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />`.
- [x] **`frontend/src/components/layout/Navbar.tsx`:** Thêm nút/link icon `Settings` (`title="Cài đặt"`) dẫn tới `/settings` bên cạnh tên người dùng.

---

## 4. Kiểm thử Bắt buộc (`backend/tests/`)

Chạy trên `DATABASE_URL_TEST` với `fileParallelism: false`, set `REMINDER_DISCORD_DELAY_MS=0` trong test, và mock `globalThis.fetch`:

- [x] **`backend/tests/reminders.test.ts`:**
  - `POST /api/reminders/check`: thiếu `CRON_SECRET` trong env -> `503`; thiếu hoặc sai header `x-cron-secret` -> `401`; đúng `x-cron-secret` -> `200` với `ReminderCheckSummary`.
  - `POST /api/reminders/test`:
    - User chưa có `discordUserId` -> `400`.
    - User đã có `discordUserId` -> gửi DM đúng tới `discordUserId` của user trong JWT (kể cả khi `req.body` truyền `userId` khác).
  - **Persistent `discordDmChannelId`:** Lần gửi đầu gọi `POST /users/@me/channels` và lưu `dmChannelId` vào cột `users.discordDmChannelId` trong PostgreSQL; lần gửi sau đọc trực tiếp từ DB, **không** gọi lại `POST /users/@me/channels`.
  - **Reset cache khi `403` / `404`:** Khi gửi tin nhắn trả `403`, cột `users.discordDmChannelId` trong DB được cập nhật về `null` và `sent_reminders` (`DISCORD`) không được ghi.
  - **Đa người dùng:** User A (có `discordUserId`) và User B (chưa có `discordUserId`) cùng có sự kiện đến hạn -> cả 2 đều có `Notification` trong DB, chỉ User A gọi Discord API (`sent: 1`), User B được tính `skipped: 1`.
  - **Cách ly lỗi:** User A gặp lỗi Discord `500`/`403`, User C vẫn nhận được DM bình thường trong cùng lần chạy `checkAndDispatchReminders`.
- [x] **`backend/tests/auth.api.test.ts`:**
  - `PATCH /api/auth/discord`: Snowflake hợp lệ -> `200`, cập nhật `discordUserId` và reset `discordDmChannelId` về `null`; sai định dạng -> `400`; trùng `discordUserId` của user khác -> `409`; response không chứa `discordDmChannelId`.
  - `DELETE /api/auth/discord`: user có mật khẩu -> `200` (clear `discordUserId` & `discordDmChannelId`); user Discord-only (`passwordHash: null`) -> `400`.

---

## 5. Checklist Nghiệm thu (Definition of Done)

- [x] `npm test` tại thư mục gốc -> **PASS 100%** (tất cả test Backend & Frontend).
- [x] `npm run typecheck` -> **0 lỗi** (`strict: true`, zero `any`).
- [x] `npm run build` -> Build thành công cả `backend` và `frontend`.
- [x] `git status` -> Không có file `.env` bị track; không có package mới nào trong `package.json`; các file cấm sửa giữ nguyên.
- [x] Cập nhật `backend/.env` local thêm `CRON_SECRET` và kiểm tra tay trên `npm run dev`: vào `/settings`, nhập `Discord User ID`, bấm **"Gửi DM thử nghiệm"** và nhận được tin nhắn trên Discord.