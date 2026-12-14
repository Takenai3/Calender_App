# TASK — PHASE 2: Dual Auth (Email/Mật khẩu + Discord OAuth2) & Cô lập dữ liệu

Tài liệu này là đặc tả **Phase 2** trong lộ trình nâng cấp dự án **Website Theo Dõi Lịch & Sự Kiện** (`calendar-event-tracker`) lên kiến trúc Multi-User theo `AGENT.md` (v2.0).

**Mục tiêu Phase 2:**

* Cài đặt xác thực kép (**Email/Mật khẩu** và **Discord OAuth2** qua REST API v10 bằng `fetch()`).
* Tự động khởi tạo **1 lịch mặc định** (`isDefault: true`) cho mọi tài khoản đăng ký mới.
* Bảo vệ toàn bộ REST API nghiệp vụ bằng JWT middleware `requireAuth` và **cô lập dữ liệu tuyệt đối theo `userId`**.
* Bổ sung luồng **Đăng nhập / Đăng ký / OAuth Callback / Đăng xuất** trên Frontend.

> **Quy tắc bắt buộc (theo `AGENT.md` v2.0):**
>
> * Thực hiện tiếp trên nhánh `feat/multi-user` (giữ nguyên Prisma `^6.19.3`).
> * Chỉ sử dụng **TypeScript (`strict: true`)**, **không** tạo file `.js`/`.jsx`, **không** dùng `any`.
> * Chỉ được cài thêm trong workspace `backend`: `bcryptjs`, `jsonwebtoken`, `cookie-parser` (và `@types/*` tương ứng).
> * **Cấm** cài `passport`, `discord.js`, `next-auth`, `@clerk/*`, hoặc WebSocket.
> * **Tuyệt đối không** trả về `passwordHash` trong bất kỳ API response nào; **không** log `JWT_SECRET` hay `DISCORD_CLIENT_SECRET`.
> * **CHƯA** nâng cấp `reminderScheduler.ts` gửi DM đa người dùng, **CHƯA** làm trang Cài đặt liên kết/hủy liên kết Discord, và **CHƯA** thêm `CRON_SECRET` cho `POST /api/reminders/check` (để sang **Phase 3**).

---

## 1. Phạm vi File (Scope Control)

### Backend — Tạo mới

* `backend/src/types/express.d.ts` — Mở rộng kiểu `Express.Request` thêm `user?: { id: string; email: string }`.
* `backend/src/types/auth.ts` — Kiểu `SafeUser`, `AuthResponse`, `RegisterInput`, `LoginInput`, `JwtPayload`.
* `backend/src/utils/jwt.ts` — Hàm `signAccessToken` và `verifyAccessToken`.
* `backend/src/middlewares/requireAuth.ts` — Middleware xác thực Bearer JWT.
* `backend/src/services/authService.ts` — Logic register, login, getMe, Discord OAuth2 exchange & account linking.
* `backend/src/routes/auth.ts` — Endpoints `/api/auth/*`.
* `backend/tests/auth.api.test.ts` — Suite test đầy đủ cho Dual Auth & Data Isolation.

### Backend — Chỉnh sửa

* `backend/package.json` — Thêm dependencies Auth (`bcryptjs`, `jsonwebtoken`, `cookie-parser` + `@types/*`).
* `backend/.env.example` — Bổ sung `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `FRONTEND_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`.
* `backend/prisma/seed.ts` — Gán mật khẩu mẫu đã băm (`demo123456`) cho `user-demo` (`demo@local.test`) để dễ đăng nhập test local.
* `backend/src/services/{calendar,event,attendee,notification}Service.ts` — Đổi tham số `userId: string` thành **bắt buộc** (bỏ giá trị mặc định `= DEFAULT_USER_ID` để tránh quên truyền `userId`).
* `backend/src/routes/{calendars,events,attendees,notifications}.ts` — Gắn `requireAuth` và truyền `req.user!.id` vào mọi lệnh gọi service.
* `backend/src/routes/reminders.ts` — Gắn `requireAuth` riêng cho `POST /api/reminders/test` (giữ nguyên `POST /api/reminders/check` sang Phase 3).
* `backend/src/app.ts` — Đăng ký `cookieParser()`, cấu hình `cors({ origin, credentials: true })` từ `CORS_ORIGIN`, và mount `app.use('/api/auth', authRouter)`.
* `backend/tests/testDb.ts` — Thêm helper `createAuthHeader(userId?: string, email?: string)` sinh JWT hợp lệ cho test.
* `backend/tests/{events.api,extended.api,reminders}.test.ts` — Gắn header `Authorization: Bearer ...` cho các request protected.

### Frontend — Tạo mới

* `frontend/src/types/auth.ts`
* `frontend/src/api/authApi.ts`
* `frontend/src/contexts/AuthContext.tsx`
* `frontend/src/components/auth/ProtectedRoute.tsx`
* `frontend/src/pages/LoginPage.tsx`
* `frontend/src/pages/RegisterPage.tsx`
* `frontend/src/pages/AuthCallbackPage.tsx`

### Frontend — Chỉnh sửa

* `frontend/src/api/calendarApi.ts` — Tự động đính kèm `Authorization: Bearer <token>` trong `requestJson<T>()`, và kích hoạt callback/event đăng xuất khi nhận HTTP `401`.
* `frontend/src/App.tsx` — Bọc `<AuthProvider>`, khai báo các route `/login`, `/register`, `/auth/callback`, và bọc `/` bằng `<ProtectedRoute>`.
* `frontend/src/components/layout/Navbar.tsx` — Hiển thị tên người dùng (`user.displayName`) và nút **"Đăng xuất"** (icon `LogOut`).

### Cấm chỉnh sửa trong Phase 2

* `backend/prisma/schema.prisma` (schema 6 bảng đã đủ từ Phase 1)
* `backend/src/data/db.json`
* `backend/src/services/notifierService.ts` & `backend/src/services/reminderScheduler.ts`
* `frontend/src/utils/dateUtils.ts` & `frontend/tests/dateUtils.test.ts`

---

## 2. Yêu cầu Cài đặt Backend (`/backend`)

### 2.1. Cài đặt Dependencies & Biến môi trường

- [x] Cài đặt trong workspace `backend`:
  ```bash
  npm install bcryptjs jsonwebtoken cookie-parser --workspace=backend
  npm install -D @types/bcryptjs @types/jsonwebtoken @types/cookie-parser --workspace=backend
  ```
- [x] Cập nhật `backend/.env.example`:
  ```env
  JWT_SECRET="change-me-to-a-long-random-secret"
  JWT_EXPIRES_IN="7d"
  CORS_ORIGIN="http://localhost:5173"
  FRONTEND_URL="http://localhost:5173"
  DISCORD_CLIENT_ID=""
  DISCORD_CLIENT_SECRET=""
  DISCORD_REDIRECT_URI="http://localhost:4000/api/auth/discord/callback"
  ```

### 2.2. JWT Helper & Middleware `requireAuth`

- [x] **`backend/src/utils/jwt.ts`:**
  * Đọc `JWT_SECRET` từ `process.env` (throw error rõ ràng nếu chưa cấu hình).
  * `signAccessToken(user: { id: string; email: string }): string` — ký payload `{ sub: user.id, email: user.email }` với `expiresIn` từ `JWT_EXPIRES_IN` (mặc định `'7d'`).
  * `verifyAccessToken(token: string): { id: string; email: string }` — kiểm tra chữ ký và trích xuất `sub`, `email` tường minh (không dùng `any`).
- [x] **`backend/src/middlewares/requireAuth.ts`:**
  * Đọc header `Authorization`. Nếu thiếu hoặc không bắt đầu bằng `Bearer ` -> trả `401` `{ error: 'Vui lòng đăng nhập để tiếp tục' }`.
  * Verify token -> gán `req.user = { id, email }` và gọi `next()`. Nếu token sai/hết hạn -> trả `401`.

### 2.3. Dịch vụ Xác thực — `backend/src/services/authService.ts`

- [x] Helper `toSafeUser(user: User): SafeUser` — trả về `{ id, email, displayName, avatarUrl, hasPassword: Boolean(user.passwordHash), discordUserId, createdAt: user.createdAt.toISOString(), updatedAt: user.updatedAt.toISOString() }`. **Không** bao gồm `passwordHash` và `discordDmChannelId`.
- [x] **`register(input: RegisterInput): Promise<AuthResponse>`:**
  * Chuẩn hóa `email = input.email.trim().toLowerCase()`, `displayName = input.displayName.trim()`.
  * Validate: `displayName` không rỗng, `email` đúng định dạng cơ bản, `password.length >= 8` (lỗi -> `AppError(400, ...)`).
  * Kiểm tra email đã tồn tại -> `AppError(409, 'Email đã được sử dụng')`.
  * Băm mật khẩu với `bcryptjs.hash(password, 10)`.
  * Trong `prisma.$transaction`: tạo `User` và tạo sẵn **1 lịch mặc định** (`name: 'Lịch mặc định'`, `description: 'Lịch cá nhân mặc định'`, `color: '#3b82f6'`, `isDefault: true`, `isVisible: true`).
  * Trả về `{ token, user: toSafeUser(user) }`.
- [x] **`login(input: LoginInput): Promise<AuthResponse>`:**
  * Tìm `User` theo `email.trim().toLowerCase()`.
  * Nếu không tìm thấy, hoặc `user.passwordHash === null` (tài khoản chỉ tạo qua Discord), hoặc `await bcryptjs.compare(password, user.passwordHash)` trả `false` -> ném cùng một lỗi `AppError(401, 'Email hoặc mật khẩu không đúng')`.
  * Trả về `{ token, user: toSafeUser(user) }`.
- [x] **`getCurrentUser(userId: string): Promise<SafeUser>`:**
  * Tìm theo `userId` (không thấy -> `AppError(401, 'Tài khoản không tồn tại')`), trả về `toSafeUser(user)`.
- [x] **Discord OAuth2 (`buildDiscordAuthorizeUrl` & `handleDiscordCallback`):**
  * Dùng `DISCORD_API_BASE = 'https://discord.com/api/v10'` và `AbortSignal.timeout(5000)`.
  * `buildDiscordAuthorizeUrl(state: string): string`: kiểm tra `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI` (thiếu -> `AppError(503, 'Discord OAuth2 chưa được cấu hình')`). Trả về URL `https://discord.com/oauth2/authorize` với params `client_id`, `redirect_uri`, `response_type=code`, `scope=identify email`, `state`.
  * `handleDiscordCallback(code: string): Promise<AuthResponse>`:
    1. Đổi `code` lấy `access_token` qua `POST ${DISCORD_API_BASE}/oauth2/token` (`Content-Type: application/x-www-form-urlencoded`).
    2. Lấy thông tin user qua `GET ${DISCORD_API_BASE}/users/@me` (`Authorization: Bearer <access_token>`).
    3. Áp dụng đúng quy tắc **Account Linking**:
       * Nếu có `User` trùng `discordUserId` -> cập nhật `avatarUrl` (nếu có) và đăng nhập.
       * Nếu chưa có, nhưng Discord trả về `email` **và** `verified === true`, và có `User` trùng `email.toLowerCase()` -> gắn `discordUserId` (và `avatarUrl` nếu chưa có) vào tài khoản đó và đăng nhập.
       * Nếu chưa tồn tại cả hai -> yêu cầu có `email` (nếu Discord không trả email -> `AppError(400, 'email_required')`); dùng `prisma.$transaction` tạo `User` mới (`passwordHash: null`, `displayName = global_name || username`, `discordUserId`, `avatarUrl`) kèm **1 lịch mặc định**.
    4. Ký JWT và trả về `{ token, user: toSafeUser(user) }`.

### 2.4. Routes & Bảo vệ CORS — `backend/src/routes/auth.ts` & `backend/src/app.ts`

- [x] `POST /api/auth/register` -> `201` `{ token, user }`.
- [x] `POST /api/auth/login` -> `200` `{ token, user }`.
- [x] `GET /api/auth/me` (gắn `requireAuth`) -> `200` `{ user }`.
- [x] `GET /api/auth/discord`:
  * Sinh `state = crypto.randomBytes(24).toString('hex')`.
  * Set cookie `discord_oauth_state` (`httpOnly: true`, `sameSite: 'lax'`, `secure: process.env.NODE_ENV === 'production'`, `maxAge: 10 * 60 * 1000`).
  * `res.redirect(buildDiscordAuthorizeUrl(state))`.
- [x] `GET /api/auth/discord/callback`:
  * So sánh `req.query.state` với `req.cookies.discord_oauth_state`, sau đó luôn xóa cookie bằng `res.clearCookie('discord_oauth_state')`.
  * Lấy `frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '')`.
  * Nếu thiếu `code` hoặc sai `state` -> redirect `${frontendUrl}/login?error=invalid_state`.
  * Thành công -> redirect **`${frontendUrl}/auth/callback#token=${encodeURIComponent(token)}`** *(dùng hash `#token=` thay vì query `?token=` để hạn chế rò rỉ token trong server logs)*.
  * Thất bại khi gọi Discord API -> redirect `${frontendUrl}/login?error=oauth_failed` (hoặc `email_required`).
- [x] **Cô lập dữ liệu trên tất cả routes cũ:**
  * Gắn `requireAuth` cho toàn bộ routes trong `calendars.ts`, `events.ts`, `attendees.ts`, `notifications.ts` và cho `POST /api/reminders/test`.
  * Luôn truyền `req.user.id` xuống service; bỏ mặc định `= DEFAULT_USER_ID` ở chữ ký các hàm service.
  * Xác minh không bao giờ lấy `userId` từ `req.body` hay `req.query`.
- [x] **CORS trong `backend/src/app.ts`:**
  * Parse `process.env.CORS_ORIGIN` (tách dấu phẩy, mặc định `['http://localhost:5173']`), cấu hình `cors({ origin: allowedOrigins, credentials: true })`.

---

## 3. Yêu cầu Cài đặt Frontend (`/frontend`)

- [x] **Token & API Client (`frontend/src/api/calendarApi.ts` & `authApi.ts`):**
  * Lưu JWT trong `localStorage` (ví dụ key `calendar_auth_token`).
  * Tự động gắn `Authorization: Bearer <token>` vào mọi request trong `requestJson<T>()`.
  * Khi API trả về `401`, xóa token và thông báo về `AuthContext` (qua `window.dispatchEvent(new Event('auth:unauthorized'))`) để tự động chuyển về `/login`.
  * `authApi.ts`: cài đặt `register`, `login`, `getMe`, và helper `getDiscordLoginUrl()`.
- [x] **`AuthContext.tsx` & `ProtectedRoute.tsx`:**
  * Quản lý state `user: AuthUser | null`, `token: string | null`, `loading: boolean`.
  * Khi khởi động app, nếu có `token` thì gọi `authApi.getMe()` để nạp `user`; nếu lỗi `401` thì xóa token.
  * `ProtectedRoute`: hiển thị trạng thái `"Đang kiểm tra phiên đăng nhập..."` khi `loading === true`; nếu chưa có `user` thì `<Navigate to="/login" replace />`.
- [x] **Trang giao diện Auth (Tailwind CSS đồng bộ palette `slate`/`blue` hiện tại):**
  * `LoginPage.tsx`: Form Email + Mật khẩu, nút **"Đăng nhập bằng Discord"**, link chuyển sang `/register`, và hiển thị thông báo tiếng Việt thân thiện nếu URL có `?error=` (`invalid_state`, `email_required`, `oauth_failed`).
  * `RegisterPage.tsx`: Form Tên hiển thị + Email + Mật khẩu + Xác nhận mật khẩu (validate `>= 8` ký tự và khớp nhau), nút **"Đăng ký bằng Discord"**, link chuyển sang `/login`.
  * `AuthCallbackPage.tsx`: Đọc `token` từ `window.location.hash`, xóa hash khỏi URL, gọi `loginWithToken(token)` (verify qua `/api/auth/me`) rồi chuyển hướng về `/`.
- [x] **Cập nhật `App.tsx` & `Navbar.tsx`:**
  * `App.tsx`: Bọc app trong `<AuthProvider>`; thêm routes `/login`, `/register`, `/auth/callback`; bảo vệ `/` bằng `<ProtectedRoute>`.
  * `Navbar.tsx`: Hiển thị tên `user.displayName` gọn gàng cạnh cụm nút phải và nút **"Đăng xuất"** (gọi `logout()` và chuyển về `/login`).

---

## 4. Kiểm thử Bắt buộc (`backend/tests/auth.api.test.ts`)

Chạy trên `DATABASE_URL_TEST` với `fileParallelism: false` và mock `globalThis.fetch` cho mọi request tới Discord API:

- [x] **Register:** `201` tạo user + tự động tạo đúng 1 lịch mặc định (`isDefault: true`), mật khẩu trong DB là bcrypt hash, response **không** chứa `passwordHash`.
- [x] **Register validation:** Trùng email -> `409`; mật khẩu `< 8` ký tự -> `400`; email sai định dạng -> `400`.
- [x] **Login:** Đúng thông tin -> `200` + JWT; sai mật khẩu -> `401`; email không tồn tại -> `401`; tài khoản Discord-only (`passwordHash: null`) -> `401` (cùng thông báo lỗi chung).
- [x] **`GET /api/auth/me`:** Có token hợp lệ -> `200`; thiếu/sai/hết hạn token -> `401`.
- [x] **Discord OAuth2:**
  * `GET /api/auth/discord` -> `302` redirect sang Discord kèm `state` và set cookie `HttpOnly`.
  * Callback sai/thiếu `state` -> redirect về `/login?error=invalid_state`.
  * Callback user mới -> tạo `User` (`passwordHash: null`) + 1 lịch mặc định, redirect `/auth/callback#token=...`.
  * Callback trùng `email` đã `verified: true` -> liên kết `discordUserId` vào tài khoản cũ, không tạo user trùng.
  * Callback trùng `discordUserId` -> đăng nhập đúng tài khoản đó.
- [x] **Cô lập dữ liệu (Strict Data Isolation — User A vs User B):**
  * Đăng ký User A và User B (mỗi người có token riêng).
  * User B gọi `GET /api/calendars`, `GET /api/events`, `GET /api/notifications` -> **không** thấy dữ liệu của User A.
  * User B cố đọc/sửa/xóa `Calendar`, `Event`, `EventAttendee`, `Notification` của User A -> trả về `403` hoặc `404`.
  * User B cố `POST /api/events` vào `calendarId` của User A -> trả về `400`, `403` hoặc `404`.
  * Gọi các endpoint protected không kèm token -> trả về `401`.
- [x] **Cập nhật test cũ:** `events.api.test.ts`, `extended.api.test.ts` và `reminders.test.ts` đều pass với Bearer token của `user-demo`.

---

## 5. Checklist Nghiệm thu (Definition of Done)

- [x] `npm test` tại thư mục gốc -> **PASS 100%** (tất cả test cũ + `auth.api.test.ts` + `dateUtils.test.ts`).
- [x] `npm run typecheck` -> **0 lỗi** (`strict: true`, không dùng `any`).
- [x] `npm run build` -> Build thành công cả `backend` và `frontend`.
- [x] `git status` -> Không có file `.env` bị track; `schema.prisma`, `db.json`, `notifierService.ts`, `reminderScheduler.ts`, `dateUtils.ts` không bị chỉnh sửa.
- [x] Test tay qua `npm run dev`: đăng ký tài khoản mới -> vào thẳng lịch với 1 lịch mặc định -> tạo sự kiện -> đăng xuất -> đăng nhập tài khoản `demo@local.test` / `demo123456` -> dữ liệu hoàn toàn tách biệt.