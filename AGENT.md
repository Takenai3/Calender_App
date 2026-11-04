# AGENT.md - Quy tắc phát triển dự án Website Theo Dõi Lịch & Sự Kiện

Tài liệu này quy định các nguyên tắc **bắt buộc** dành cho AI Agent và Developer khi tham gia phát triển, bảo trì hoặc mở rộng dự án **Website Theo Dõi Lịch & Sự Kiện (Simple Fullstack TypeScript - No Auth)**.

---

## 1. Sử dụng đúng ngôn ngữ, đúng phiên bản (Strict Tech & Version Rule)

- **Ngôn ngữ bắt buộc:** Toàn bộ dự án (Frontend & Backend) bắt buộc viết bằng **TypeScript** với cấu hình `strict: true` (`^5.6.x`).
  - **Cấm** sử dụng file `.js` hoặc `.jsx` cho mã nguồn logic.
  - **Cấm** lạm dụng kiểu `any` (sử dụng `unknown`, generic hoặc định nghĩa interface/type tường minh).
- **Phiên bản cố định (Tech Stack):** Giữ nguyên phiên bản các thư viện đã định nghĩa trong `package.json`:
  - **Runtime:** Node.js `>=20.x`
  - **Frontend (`/frontend`):**
    - React `^18.3.x`, React DOM `^18.3.x`, Vite `^5.4.x`, React Router DOM `^6.26.x`
    - Tailwind CSS `^3.4.x`, Lucide React (icons)
    - FullCalendar (`@fullcalendar/react`, `@fullcalendar/daygrid`, `@fullcalendar/timegrid`, `@fullcalendar/interaction` `^6.1.x`)
    - Date Utility: `date-fns` `^3.6.x`
  - **Backend (`/backend`):**
    - Express `^4.21.x`, `cors`, lưu trữ trực tiếp qua JSON File Storage (`src/data/db.json`).
  - **Testing:** `Vitest` (cho cả FE và BE) + `Supertest` (test API Backend).
- **Cấm tự ý cài thêm:**
  - **Cấm** cài đặt Database ngoài (PostgreSQL, MySQL, MongoDB, SQLite, Prisma, TypeORM, Mongoose...).
  - **Cấm** cài đặt WebSocket / Realtime (Socket.io, ws...).
  - **Cấm** cài đặt bất kỳ thư viện Xác thực / Phân quyền (Auth) nào (JWT, Passport, Bcrypt, NextAuth, Clerk, Firebase Auth...).

---

## 2. Không được động/sửa đến những phần đã hoạt động từ trước (Non-Breaking Rule)

- **TUYỆT ĐỐI KHÔNG** tự ý sửa đổi, xóa, đổi tên hoặc refactor các hàm, REST API endpoints, React components, kiểu dữ liệu (`Calendar`, `Event`, `EventAttendee`, `Notification`) hoặc luồng logic đã hoạt động ổn định từ trước nếu yêu cầu hiện tại không nhắc tới.
- Khi thêm tính năng mới, chỉ viết thêm module, hàm, route hoặc component mới, hoặc mở rộng một cách an toàn (backward-compatible) mà không phá vỡ cấu trúc cũ.
- **Bảo toàn dữ liệu:** Không làm mất hoặc làm hỏng cấu trúc dữ liệu mẫu (Seed Data) trong `backend/src/data/db.json`.

---

## 3. Code phải có Test (Mandatory Testing Rule)

- Mọi chức năng mới ở Backend (API routes, Services, Storage helpers) và logic xử lý ở Frontend (utils tính toán ngày tháng, lặp sự kiện, lọc tìm kiếm, bộ đếm nhắc lịch...) bắt buộc phải có **Unit Test / API Test** đi kèm (sử dụng `Vitest` và `Supertest`).
- Các bài test ở Backend không được làm hỏng dữ liệu gốc trong `db.json` (cần cơ chế khôi phục hoặc cô lập dữ liệu khi chạy test).
- Trước khi hoàn thành bất kỳ task nào, **bắt buộc** phải chạy toàn bộ test (`npm test`) tại thư mục gốc (hoặc từng workspace) và đảm bảo cả test cũ lẫn test mới đều **PASS 100%**.

---

## 4. Quy tắc nghiệp vụ ứng dụng Lịch (Domain Rules)

- **Quyền truy cập (Full Access Local - No Auth):**
  - Ứng dụng chạy trên môi trường local và mặc định cấp **toàn quyền (Full Access)** cho người dùng ngay khi mở ứng dụng.
  - Tất cả dữ liệu lịch (`Calendar`) và sự kiện (`Event`) đều công khai trên máy local. Người dùng có toàn quyền xem, thêm, sửa, xóa mọi lịch và sự kiện.
  - Không sử dụng middleware chặn quyền, không yêu cầu đăng nhập/đăng ký, và bỏ qua mọi logic ẩn/hiện sự kiện theo quyền riêng tư.
- **Chuẩn thời gian (Time Format Standard):**
  - Sự kiện có giờ cụ thể (`isAllDay: false`): Thời gian bắt đầu (`startTime`) và kết thúc (`endTime`) bắt buộc lưu chuẩn ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
  - Sự kiện cả ngày (`isAllDay: true`): Thời gian bắt đầu (`startTime`) và kết thúc (`endTime`) lưu dạng chuỗi ngày `YYYY-MM-DD`.
- **Cấu trúc thực thể chuẩn (`db.json` & TypeScript Interfaces):**
  1. `Calendar`: `id`, `name`, `description`, `color`, `isDefault` (`boolean`), `isVisible` (`boolean`).
  2. `Event`: `id`, `calendarId`, `title`, `description`, `startTime`, `endTime`, `isAllDay` (`boolean`), `location`, `color`, `category`, `recurrence` (`null` | `{ frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY', endDate?: string, count?: number }`), `reminderMinutes` (`number[]`), `updatedAt`.
  3. `EventAttendee`: `id`, `eventId`, `email`, `status` (`'PENDING' | 'ACCEPTED' | 'DECLINED'`).
  4. `Notification`: `id`, `type` (`'REMINDER'`), `message`, `eventId`, `isRead` (`boolean`), `createdAt`.
