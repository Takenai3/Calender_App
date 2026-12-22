# Báo cáo Triển khai Materialized Recurring Occurrences (`recurrence_materialize_report.md`)

- **Ngày thực hiện:** 2026-12-22
- **Yêu cầu gốc:** `task_update_logic_2.md` (tuân thủ `docs/AGENT.md` v2.0 — TypeScript `strict: true`, không `any`, không cài thêm package, **không thay đổi Prisma schema**)
- **Trạng thái:** **Hoàn tất & Kiểm thử PASS 100% (69 / 69 tests)**

---

## 1. Tóm tắt Kiến trúc Mới

Khi người dùng tạo sự kiện lặp lại qua `POST /api/events`, backend tự động sinh (materialize) từng buổi lặp thành **các bản ghi `Event` độc lập thật trong PostgreSQL** (trong cùng 1 `prisma.$transaction`) với `recurrence: null` và cặp `(startTime, endTime)` đã tịnh tiến đúng theo `durationMs` (hoặc `daySpan` với sự kiện cả ngày).

- **Chỉnh sửa / Xóa / Kéo-thả độc lập:** Click vào buổi ngày `01/01/2027` sẽ mở trực tiếp `01/01/2027 09:00 → 10:00` trong form **Sửa sự kiện**; sửa hoặc xóa chỉ ảnh hưởng riêng ngày `01/01/2027` mà không tác động các ngày khác.
- **Tương thích ngược `reminderScheduler.ts`:** Các bản ghi mới (`recurrence: null`) được quét như sự kiện độc lập, gửi In-App Notification và Discord DM với đúng giờ của từng ngày và khóa `dedupeKey` giữ nguyên (`CHANNEL::userId::eventId::occurrenceStart::minutesBefore`). Dữ liệu cũ còn `recurrence !== null` trong DB vẫn có nhánh fallback xử lý bình thường.

---

## 2. Danh sách File đã Chỉnh sửa

| File | Tóm tắt thay đổi |
| :--- | :--- |
| `backend/src/services/eventService.ts` | Thêm `materializeEventOccurrences()` hỗ trợ `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` (kể cả sự kiện qua nửa đêm `23:00 → 01:00` và `isAllDay: true` bảo toàn `daySpan`); cập nhật `createEvent()` tạo hàng loạt bản ghi độc lập với `recurrence: Prisma.JsonNull` trong `prisma.$transaction`, trả về bản ghi đầu tiên kèm `createdCount`. |
| `frontend/src/pages/CalendarPage.tsx` | Cập nhật `handleCreateEvent()` refetch `calendarApi.getEvents()` ngay sau khi `POST /api/events` thành công để toàn bộ các ngày lặp xuất hiện tức thì trên lịch mà không cần F5. |
| `frontend/src/components/calendar/EventModal.tsx` | Ẩn mục **Lặp lại** ở chế độ **Sửa sự kiện** đối với sự kiện độc lập (`recurrence === null`); chỉ hiển thị banner chuỗi lặp cũ khi `Boolean(event?.recurrence)`; bổ sung tùy chọn **"Không kết thúc"** ở chế độ **Tạo sự kiện mới** kèm ghi chú giới hạn sinh tối đa (30 hoặc 12 buổi) và giới hạn input `count` tối đa `90`. |
| `backend/tests/events.api.test.ts` | Cập nhật assertion `POST /api/events` (khớp `recurrence: null`, `createdCount: 4`); bổ sung 3 test suite cho `DAILY` 29/12→02/01 + sửa/xóa độc lập ngày 01/01, all-day 5 ngày + qua nửa đêm `23:00 → 01:00`, và kiểm tra giới hạn cap (`30`, `12`, `90`). |
| `backend/tests/reminders.test.ts` | Bổ sung test xác nhận `reminderScheduler` gửi thông báo In-App + Discord DM cho bản ghi materialized ngày thứ 4 (`01/01/2027 09:00 – 10:00`) và chống trùng `dedupeKey`. |

---

## 3. Giới hạn An toàn (Safety Caps) đã Áp dụng

| Trường hợp | Giới hạn tối đa (`eventService.ts`) |
| :--- | :--- |
| Có `endDate` (dừng khi ngày bắt đầu `> endDate`) | Tối đa **`90`** bản ghi (`MAX_MATERIALIZED_OCCURRENCES = 90`) |
| Có `count` | Đúng `count`, chặn trên tối đa **`90`** bản ghi |
| Không có cả `endDate` lẫn `count` (`DAILY` / `WEEKLY`) | Mặc định **`30`** bản ghi (`DEFAULT_UNBOUNDED_SHORT_COUNT = 30`) |
| Không có cả `endDate` lẫn `count` (`MONTHLY` / `YEARLY`) | Mặc định **`12`** bản ghi (`DEFAULT_UNBOUNDED_LONG_COUNT = 12`) |

---

## 4. Kết quả Kiểm thử, Typecheck & Build

| Hạng mục | Lệnh chạy | Kết quả |
| :--- | :--- | :--- |
| Typecheck Backend | `npm run typecheck --workspace=backend` | **0 lỗi** |
| Typecheck Frontend | `npm run typecheck --workspace=frontend` | **0 lỗi** |
| Backend Tests | `npm test --workspace=backend` | **53 / 53 PASS** (4 file test) |
| Frontend Tests | `npm test --workspace=frontend` | **16 / 16 PASS** (`dateUtils.test.ts`) |
| Build Backend | `npm run build --workspace=backend` | **PASS** (`prisma generate && tsc`) |
| Build Frontend | `npm run build --workspace=frontend` | **PASS** (`tsc --noEmit && vite build`) |

---

## 5. Xác nhận Triển khai (Deploy)

- **Prisma Migration:** **KHÔNG cần chạy migration** (`backend/prisma/schema.prisma` không thay đổi).
- **Biến môi trường & Dependencies:** **KHÔNG** cần thêm biến môi trường mới và **KHÔNG** cài thêm package nào.
- **Triển khai:** Commit & push lên nhánh deploy -> Render (Backend) và Vercel (Frontend) sẽ tự động build và áp dụng ngay.
