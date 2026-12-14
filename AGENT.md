# AGENT.md (v2.0) - Quy tắc phát triển dự án Website Theo Dõi Lịch & Sự Kiện

Tài liệu này quy định các nguyên tắc **bắt buộc** dành cho AI Agent và Developer khi nâng cấp, phát triển, bảo trì hoặc mở rộng dự án **Website Theo Dõi Lịch & Sự Kiện** sang kiến trúc **Multi-User Fullstack TypeScript (PostgreSQL + Dual Auth)**.

> **Ghi chú chuyển đổi phiên bản:** Phiên bản v2.0 nới lỏng 2 ràng buộc so với v1.0 (**Database ngoài** và **Xác thực/Phân quyền**). Mọi nâng cấp phải được thực hiện trên nhánh Git tách biệt (ví dụ `feat/multi-user`) để bảo toàn nhánh cũ nếu cần đối chiếu.

---

## 1. Sử dụng đúng ngôn ngữ, đúng phiên bản (Strict Tech & Version Rule)

- **Ngôn ngữ bắt buộc:** Toàn bộ dự án (Frontend & Backend) bắt buộc viết bằng **TypeScript** với cấu hình `strict: true` (`noImplicitAny: true`, `strictNullChecks: true`, phiên bản `^5.6.x`).
  - **Cấm** sử dụng file `.js` hoặc `.jsx` cho mã nguồn logic (chỉ giữ lại các file cấu hình công cụ như `postcss.config.js`).
  - **Cấm** lạm dụng kiểu `any` (sử dụng `unknown`, generic, kiểu sinh từ Prisma, hoặc định nghĩa interface/type tường minh).
- **Runtime:** Node.js `>=20.0.0` (tận dụng `fetch()`, `crypto`, và `AbortSignal.timeout()` tích hợp sẵn).
- **Frontend (`/frontend`):** Giữ nguyên bộ thư viện cốt lõi đã có trong `package.json`:
  - React `^18.3.x`, React DOM `^18.3.x`, Vite `^5.4.x`, React Router DOM `^6.26.x`.
  - Tailwind CSS `^3.4.x`, Lucide React.
  - FullCalendar (`@fullcalendar/react`, `@fullcalendar/daygrid`, `@fullcalendar/timegrid`, `@fullcalendar/interaction` `^6.1.x`).
  - Date Utility: `date-fns` `^3.6.x`.
- **Backend (`/backend`):**
  - Core: Express `^4.21.x`, `cors`.
  - **Database (Được phép cài mới):** **PostgreSQL** kết hợp **Prisma ORM** (`prisma`, `@prisma/client`). *(Hỗ trợ host local qua Docker/PostgreSQL hoặc cloud miễn phí như Neon / Supabase.)*
  - **Auth (Được phép cài mới):** `bcryptjs` (và `@types/bcryptjs`) để băm mật khẩu, `jsonwebtoken` (và `@types/jsonwebtoken`) để phát hành JWT. Có thể dùng `cookie-parser` (và `@types/cookie-parser`) nếu lưu token/state bằng `HttpOnly` cookie.
  - **Discord OAuth2 & Bot DM:** Gọi trực tiếp **Discord REST API v10** bằng `fetch()` tích hợp sẵn của Node.js `>=20`.
- **Testing:** `Vitest` (FE & BE) + `Supertest` (API test BE).
- **Cấm tự ý cài thêm:**
  - **Cấm** cài đặt WebSocket / Realtime (`socket.io`, `ws`, v.v.) hoặc `discord.js` (Gateway).
  - **Cấm** cài đặt các Database/ORM khác song song (MongoDB, MySQL, SQLite, TypeORM, Mongoose, Sequelize...).
  - **Cấm** cài đặt framework Auth nặng/bên thứ ba không cần thiết (`passport`, `next-auth`, `@clerk/*`, `firebase-admin`).

---

## 2. Quy tắc Kiến trúc & Bảo toàn mã nguồn (Architecture & Non-Breaking Rule)

- **Kiến trúc phân lớp rõ ràng:**
  - **Backend:** `server.ts` -> `app.ts` -> `middlewares/` -> `routes/` -> `services/` -> `db/prisma.ts` -> PostgreSQL.
  - **Frontend:** `main.tsx` -> `App.tsx` -> `contexts/AuthContext.tsx` -> `pages/` -> `components/` + `api/` + `utils/dateUtils.ts`.
- **Bất đồng bộ (`async/await`) & Xử lý lỗi tập trung:**
  - Mọi thao tác đọc/ghi database trong `services/` phải sử dụng `async/await`.
  - Route handlers bắt buộc chuyển lỗi về **Express error-handling middleware** tập trung (không để unhandled promise rejection làm crash server).
  - **Tuyệt đối không** khởi chạy `setInterval` (scheduler) bên trong `app.ts`; chỉ gọi trong callback `app.listen(...)` tại `server.ts` và dọn dẹp khi nhận `SIGINT` / `SIGTERM`.
- **Bảo toàn logic đã ổn định:**
  - Không tự ý phá vỡ, đổi tên hoặc xóa các hàm tiện ích ngày tháng trong `frontend/src/utils/dateUtils.ts`, các UI component lịch đang hoạt động, hoặc các quy ước định dạng dữ liệu của FullCalendar nếu task hiện tại không yêu cầu.
  - Không sửa đổi cấu trúc lịch/sự kiện ngoài phạm vi các trường bổ sung cho Multi-User (`userId`).
- **Tách biệt file seed:**
  - Chuyển dữ liệu mẫu từ `backend/src/data/db.json` sang script seed của Prisma (`backend/prisma/seed.ts`), gắn vào 1 tài khoản demo cố định (chỉ dùng cho môi trường dev/demo).

---

## 3. Quy tắc Xác thực, Phân quyền & Bảo mật (Auth & Security Rules)

### 3.1. Hỗ trợ đồng thời 2 phương án đăng nhập (Dual Auth)
1. **Email & Mật khẩu:**
   - Đăng ký (`POST /api/auth/register`): Validate định dạng email, độ dài mật khẩu tối thiểu (`>= 8` ký tự), băm mật khẩu bằng `bcryptjs` (`saltRounds >= 10`). **Cấm** lưu mật khẩu dạng plain-text.
   - Đăng nhập (`POST /api/auth/login`): So sánh hash bằng `bcrypt.compare`, trả về JWT hợp lệ (trả cùng một thông báo lỗi chung `"Email hoặc mật khẩu không đúng"` để tránh lộ thông tin tài khoản).
2. **Discord OAuth2:**
   - Hỗ trợ luồng Authorization Code chuẩn (`GET /api/auth/discord` -> redirect sang Discord -> `GET /api/auth/discord/callback`).
   - Scope tối thiểu: `identify email`.
   - **Bắt buộc** dùng tham số `state` ngẫu nhiên (sinh bằng `crypto.randomBytes`) để chống tấn công CSRF trong quá trình callback.
   - **Quy tắc liên kết tài khoản (Account Linking):**
     - Nếu đã có `User` trùng `discordUserId` -> đăng nhập vào tài khoản đó.
     - Nếu chưa có `discordUserId` nhưng trùng `email` đã tồn tại (và Discord trả về `verified: true`) -> tự động gắn `discordUserId` vào tài khoản đó và đăng nhập.
     - Nếu chưa tồn tại cả hai -> tạo `User` mới với `passwordHash = null`, `discordUserId` từ Discord, và tự động tạo 1 lịch mặc định (`isDefault: true`).
   - Cho phép người dùng đã đăng nhập bằng Email/Mật khẩu **liên kết hoặc hủy liên kết** tài khoản Discord trong trang Cài đặt.
3. **Khởi tạo cho User mới:**
   - Bất kể đăng ký qua Email/Mật khẩu hay Discord OAuth2, hệ thống phải tự động tạo sẵn **1 lịch mặc định** (`isDefault: true`, `isVisible: true`) cho user mới trong cùng một transaction.

### 3.2. Cô lập dữ liệu (Strict Data Isolation)
- Mọi endpoint thuộc `/api/calendars`, `/api/events`, `/api/attendees`, `/api/notifications`, `/api/auth/me`, và `/api/reminders/test` **bắt buộc** đi qua middleware `requireAuth` (trả về HTTP `401 Unauthorized` nếu thiếu hoặc sai/hết hạn token).
- Các endpoint công khai duy nhất là: `GET /api/health`, các route đăng nhập/đăng ký (`/api/auth/register`, `/api/auth/login`, `/api/auth/discord`, `/api/auth/discord/callback`), và `POST /api/reminders/check` (được bảo vệ riêng bằng secret).
- **Kiểm tra quyền sở hữu ở mọi truy vấn:**
  - Luôn lọc `WHERE userId = req.user.id` khi đọc danh sách.
  - Khi xem chi tiết, sửa hoặc xóa một `Calendar`, `Event`, `EventAttendee` (thông qua `event.userId`), hoặc `Notification`: bắt buộc xác minh bản ghi thuộc về `req.user.id`. Nếu không thuộc quyền sở hữu, trả về HTTP `403 Forbidden` hoặc `404 Not Found`.
  - Khi tạo/sửa `Event`, xác minh `calendarId` cũng phải thuộc về `req.user.id`.
  - **Không bao giờ** tin tưởng `userId` gửi từ `req.body` hoặc `req.query` — luôn lấy từ `req.user.id` sau khi xác thực JWT.

### 3.3. Bảo mật vận hành
- **Endpoint Cron (`POST /api/reminders/check`):** Bắt buộc kiểm tra header `x-cron-secret` khớp với biến môi trường `CRON_SECRET` (dùng `crypto.timingSafeEqual` hoặc so sánh an toàn; trả về HTTP `401` nếu sai/thiếu).
- **CORS:** Cấu hình `cors({ origin })` đọc danh sách domain được phép từ biến môi trường `CORS_ORIGIN` (phân tách bằng dấu phẩy, ví dụ `http://localhost:5173,https://your-app.vercel.app`). Không mở `*` kèm credentials trên production.
- **Bảo vệ bí mật (Secrets Hygiene):**
  - Không commit file `.env` (luôn khai báo trong `.gitignore` và chỉ commit `.env.example`).
  - **Tuyệt đối không** trả về `passwordHash` trong bất kỳ API response nào.
  - **Tuyệt đối không** in `JWT_SECRET`, `DATABASE_URL`, `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_SECRET`, hoặc `CRON_SECRET` ra console/log.

---

## 4. Mô hình dữ liệu chuẩn (PostgreSQL / Prisma Schema)

Toàn bộ các bảng sử dụng khóa chính dạng chuỗi (`id: String`) hoặc UUID/CUID nhất quán:

1. **`User` (`users`):**
   - `id`, `email` (`UNIQUE`), `passwordHash` (nullable — dành cho user chỉ dùng Discord OAuth2), `displayName`, `avatarUrl` (nullable), `discordUserId` (`UNIQUE`, nullable), `discordDmChannelId` (nullable — cache ID phòng DM bền vững qua các lần restart server), `createdAt`, `updatedAt`.
2. **`Calendar` (`calendars`):**
   - `id`, `userId` (FK -> `users.id`, `ON DELETE CASCADE`), `name`, `description`, `color`, `isDefault` (`boolean`), `isVisible` (`boolean`), `createdAt`, `updatedAt`.
   - Quy tắc: Mỗi user có tối đa 1 lịch mặc định (`isDefault: true`). Khi bật `isDefault: true` cho một lịch, chỉ reset các lịch khác **của cùng `userId` đó**. Chặn xóa lịch mặc định (`HTTP 400`).
3. **`Event` (`events`):**
   - `id`, `userId` (FK -> `users.id`, `ON DELETE CASCADE`), `calendarId` (FK -> `calendars.id`, `ON DELETE CASCADE`), `title`, `description`, `startTime` (`String`), `endTime` (`String`), `isAllDay` (`boolean`), `location`, `color`, `category`, `recurrence` (`Json`, nullable — `{ frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY', endDate?: string, count?: number }`), `reminderMinutes` (`Int[]`), `createdAt`, `updatedAt`.
4. **`EventAttendee` (`event_attendees`):**
   - `id`, `eventId` (FK -> `events.id`, `ON DELETE CASCADE`), `email`, `status` (`'PENDING' | 'ACCEPTED' | 'DECLINED'`).
5. **`Notification` (`notifications`):**
   - `id`, `userId` (FK -> `users.id`, `ON DELETE CASCADE`), `eventId` (FK -> `events.id`, `ON DELETE CASCADE`), `type` (`'REMINDER'`), `message`, `isRead` (`boolean`), `createdAt`.
6. **`SentReminder` (`sent_reminders`):**
   - `id`, `userId` (FK -> `users.id`, `ON DELETE CASCADE`), `eventId` (FK -> `events.id`, `ON DELETE CASCADE`), `channel` (`'IN_APP' | 'DISCORD'`), `dedupeKey` (`String`, `UNIQUE`), `sentAt`.
   - Ràng buộc `UNIQUE(dedupeKey)` ở tầng database là cơ chế chống gửi trùng bắt buộc (format gợi ý: `${channel}::${userId}::${eventId}::${occurrenceStart}::${minutesBefore}`).

---

## 5. Quy tắc nghiệp vụ Lịch & Nhắc lịch Discord Bot DM

- **Chuẩn lưu trữ thời gian (Time Format Standard):**
  - Sự kiện có giờ cụ thể (`isAllDay: false`): `startTime` và `endTime` bắt buộc lưu chuẩn ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
  - Sự kiện cả ngày (`isAllDay: true`): `startTime` và `endTime` lưu dạng chuỗi ngày `YYYY-MM-DD`. Mốc nhắc lịch mặc định quy ước theo giờ Việt Nam là **`08:00:00+07:00`** (`01:00:00.000Z`).
  - Khi format thời gian hiển thị trong nội dung tin nhắn Discord, luôn ép múi giờ `REMINDER_TIMEZONE` (mặc định `Asia/Ho_Chi_Minh`).
- **Nhắc lịch Discord Bot DM đa người dùng:**
  - Backend scheduler là nơi duy nhất tạo bản ghi `Notification` và gửi Discord DM (Frontend chỉ poll `GET /api/notifications` định kỳ khi user đã đăng nhập).
  - Chỉ gửi Discord DM cho những sự kiện mà chủ sở hữu (`user`) đã có `discordUserId`.
  - Tái sử dụng `user.discordDmChannelId` từ PostgreSQL trước khi gọi `POST /users/@me/channels`. Nếu Discord trả về `403` hoặc `404`, xóa giá trị `discordDmChannelId` trong DB về `null` để lần sau mở lại kênh mới.
  - Chỉ ghi bản ghi `channel: 'DISCORD'` vào `sent_reminders` **sau khi** Discord API trả về `res.ok`.
  - Gửi tin nhắn tuần tự (hoặc chia batch nhỏ kèm delay ngắn) và luôn đặt `AbortSignal.timeout(5000)` để tránh chạm rate limit hoặc treo server.
  - Nếu thiếu `DISCORD_BOT_TOKEN` hoặc một user tắt quyền nhận DM (`403`), chỉ log cảnh báo (không log token) và tiếp tục xử lý cho các user khác — **không** được làm gián đoạn toàn bộ chu kỳ quét.

---

## 6. Kiểm thử bắt buộc & Nghiệm thu (Mandatory Testing Rule)
//Mọi task sau khi hoàn thành đều phải có 1 file report đầy đủ trong docs dưới dạng .md 
- Mọi tính năng mới ở Backend (Auth, Data Isolation, CRUD với PostgreSQL, Discord OAuth2/DM, Scheduler) và logic tiện ích ở Frontend bắt buộc phải có **Unit Test / API Test** đi kèm (`Vitest` + `Supertest`).
- **Cô lập Database kiểm thử:**
  - Test Backend **bắt buộc** chạy trên một PostgreSQL database riêng qua biến môi trường `DATABASE_URL_TEST` (tuyệt đối không truncate/xóa dữ liệu trên database dev hoặc production).
  - Giữ cấu hình `fileParallelism: false` trong Vitest của backend để dọn sạch các bảng an toàn giữa các test case.
- **Test case bảo mật bắt buộc phải có:**
  - Gọi API protected không có token / token sai / token hết hạn -> trả về `401`.
  - **Cô lập dữ liệu:** User A không thể xem, sửa, xóa `Calendar`, `Event`, `EventAttendee`, `Notification` của User B (`403` hoặc `404`).
  - Đăng nhập sai mật khẩu -> trả về `401`; response không bao giờ chứa `passwordHash`.
  - Gọi `POST /api/reminders/check` thiếu hoặc sai `x-cron-secret` -> trả về `401`.
- **Mock mạng ngoài:** Mọi request gọi tới `https://discord.com/api/...` (cả OAuth2 và Bot DM) trong test bắt buộc phải mock `globalThis.fetch`.
- **Checklist trước khi hoàn thành bất kỳ task nào:**
  1. `npm test` tại thư mục gốc -> **PASS 100%** (cả test cũ và test mới).
  2. `npm run typecheck` -> **0 lỗi** (`strict: true`, không dùng `any`).
  3. `npm run build` -> Build thành công cả `backend` và `frontend`.
  4. Không có file `.env` hay secret nào bị staged/commit trong `git status`.