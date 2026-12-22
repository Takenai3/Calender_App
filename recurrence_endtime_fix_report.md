# Báo cáo Sửa lỗi `endTime` cho Sự kiện Lặp lại (`recurrence_endtime_fix_report.md`)

- **Ngày thực hiện:** 2026-12-22
- **Yêu cầu gốc:** `task_update_logic.md` (tuân thủ `AGENT.md` v2.0 — TypeScript `strict: true`, không `any`, không cài thêm package, không thay đổi Prisma schema)
- **Trạng thái:** **Hoàn tất & Kiểm thử PASS 100% (65/65 tests)**

---

## 1. Nguyên nhân gốc rễ đã phát hiện

### Backend
1. **`backend/src/services/reminderScheduler.ts` (dòng 19–22, 123–198):**
   - Interface `OccurrenceCandidate` trước đó chỉ có `occurrenceStart` và `occurrenceStartMs`, **không tính toán `occurrenceEnd` / `occurrenceEndMs`** (chưa tính `durationMs` cho sự kiện có giờ và chưa tính `daySpan` cho sự kiện cả ngày).
   - Khi tạo In-App Notification (dòng 324–327), nội dung thông báo chỉ ghi `"sẽ diễn ra sau X phút"` mà không hiển thị khung giờ bắt đầu → kết thúc của buổi lặp đó.
2. **`backend/src/services/notifierService.ts` (dòng 16–22, 232–272):**
   - `DiscordReminderPayload` chỉ nhận `occurrenceStart` (thiếu `occurrenceEnd`) và `sendDiscordReminder()` chỉ format duy nhất thời điểm bắt đầu bằng `formatReminderTime(occurrenceStart, ...)`.
3. **`backend/src/services/eventService.ts` & `backend/src/routes/events.ts`:**
   - `GET /api/events` trả nguyên bản các sự kiện gốc (master events) từ PostgreSQL (việc nhân bản phiên lặp lên lịch diễn ra ở Frontend `expandRecurringEvent`). Validation `startTime`/`endTime`/`recurrence` hoạt động bình thường.

### Frontend
1. **`frontend/src/utils/dateUtils.ts` (dòng 212–270):**
   - `expandRecurringEvent()` đã dịch chuyển đúng cả `start` lẫn `end` theo `durationMs` / `spanMs`.
2. **`frontend/src/components/calendar/CalendarView.tsx` (dòng 154–161), `UpcomingEvents.tsx` (dòng 88), `CalendarPage.tsx` (dòng 230–239) & `EventModal.tsx` (dòng 470–480):**
   - Khi người dùng click vào một phiên lặp (ví dụ ngày 24/12 trong chuỗi 22/12 → 26/12), `handleEventClick` và `UpcomingEvents` chỉ truyền `originalEvent` (có `startTime`/`endTime` của ngày 22/12) và **bỏ qua `start`/`end` của buổi vừa click**. Vì vậy `EventModal` chỉ hiển thị ngày 22/12 khiến người dùng tưởng giờ kết thúc của buổi ngày 24/12 bị kẹt ở ngày 22/12.
3. **`frontend/src/components/calendar/EventModal.tsx` (dòng 536–556 & 616–659):**
   - Nhãn `"Kết thúc"` và `"Đến ngày"` chưa phân biệt rõ giữa **thời gian kết thúc của từng buổi riêng lẻ** với **ngày kết thúc chuỗi lặp**, dễ khiến người dùng chọn nhầm ngày dừng chuỗi lặp vào ô `endTime` của buổi đầu tiên.

---

## 2. Chi tiết thay đổi

| File | Tóm tắt thay đổi |
| :--- | :--- |
| `backend/src/services/reminderScheduler.ts` | Export `OccurrenceCandidate` bổ sung `occurrenceEnd` & `occurrenceEndMs`; cập nhật `generateEventOccurrences()` tính `durationMs` (timed, kể cả qua nửa đêm) và `daySpan` (all-day); hiển thị khung giờ của đúng buổi lặp trong In-App Notification và truyền `occurrenceEnd` sang `sendDiscordReminder()`. |
| `backend/src/services/notifierService.ts` | Bổ sung `occurrenceEnd?: string` vào `DiscordReminderPayload`; thêm helper `formatReminderTimeRange()` định dạng chuẩn múi giờ `Asia/Ho_Chi_Minh` (cùng ngày: `19:00 – 21:00, 24/12/2026`; qua nửa đêm: `23:00 24/12/2026 → 01:00 25/12/2026`; cả ngày: `Cả ngày (24/12/2026)` hoặc `24/12/2026 → 25/12/2026`); dùng trong Embed `"Thời gian"`. |
| `frontend/src/components/calendar/CalendarView.tsx` | `handleEventClick` trích xuất `{ startTime, endTime, isAllDay }` của đúng buổi lặp vừa click (chuyển `end` exclusive của FullCalendar về inclusive cho all-day) và truyền lên `onEventClick`. |
| `frontend/src/components/calendar/UpcomingEvents.tsx` | Truyền kèm `{ startTime, endTime, isAllDay }` của buổi lặp khi người dùng click từ danh sách "Sắp diễn ra". |
| `frontend/src/pages/CalendarPage.tsx` | Lưu `selectedOccurrence` trong `EventModalState` và truyền xuống `EventModal`. |
| `frontend/src/components/calendar/EventModal.tsx` | Hiển thị rõ **"Buổi đang chọn: ..."** (đúng ngày/giờ bắt đầu → kết thúc của buổi lặp vừa click) trong banner khi mở phiên lặp, giữ nguyên ô form chỉnh sửa master event để không làm mất các ngày trước đó; làm rõ nhãn **"Bắt đầu (mỗi buổi)"**, **"Kết thúc (mỗi buổi)"**, helper text và **"Kết thúc lặp sau số lần / đến ngày"**. |
| `backend/tests/reminders.test.ts` | Bổ sung 4 test case kiểm thử `DAILY` x5, `WEEKLY`/`MONTHLY`, sự kiện qua nửa đêm (`23:00 → 01:00`), all-day lặp `DAILY`, và xác nhận thông báo In-App + Discord DM ngày thứ 3 hiển thị `19:00 – 21:00, 24/12/2026`. |
| `frontend/tests/dateUtils.test.ts` | Bổ sung test case kiểm thử `expandRecurringEvent` cho `DAILY` x5 (22/12 → 26/12), qua nửa đêm (`23:00 → 01:00`), và all-day lặp `DAILY`. |

### Trích đoạn logic tính `occurrenceEnd` (`backend/src/services/reminderScheduler.ts`)

```ts
// Timed events (including overnight 23:00 -> 01:00)
const baseEndDate = new Date(event.endTime);
const durationMs = !Number.isNaN(baseEndDate.getTime())
  ? Math.max(0, baseEndDate.getTime() - baseDate.getTime())
  : 0;
// For each occurrence step:
const occStartMs = shifted.getTime();
const occEndMs = occStartMs + durationMs;
const occEndIso = new Date(occEndMs).toISOString();

// All-day events (preserving multi-day daySpan)
const baseEndUtc = parseDateOnlyToUtcMidnight(event.endTime) ?? baseUtc;
const daySpan = Math.max(0, Math.round((baseEndUtc.getTime() - baseUtc.getTime()) / MS_PER_DAY));
const endDateStr = formatUtcDateOnly(new Date(shifted.getTime() + daySpan * MS_PER_DAY));
```

---

## 3. Xác nhận không ảnh hưởng ngược (Regression Check)

- **Prisma Schema (`backend/prisma/schema.prisma`):** **Không thay đổi.**
- **Định dạng `dedupeKey` trong `sent_reminders`:** **Giữ nguyên 100%** (`IN_APP::${userId}::${eventId}::${occurrenceStart}::${minutesBefore}` và `DISCORD::${userId}::${eventId}::${occurrenceStart}::${minutesBefore}`), bảo toàn hoàn toàn dữ liệu idempotency hiện có.
- **Luồng Sửa (Edit) sự kiện lặp:** Khi click vào buổi ngày thứ 3 (24/12), banner hiển thị chính xác thời gian của buổi ngày 24/12 trong khi form vẫn giữ `startTime`/`endTime` của master event gốc (22/12) -> lưu chỉnh sửa không bao giờ vô tình ghi đè ngày bắt đầu gốc hoặc làm mất các buổi ngày 22–23/12.
- **Dependencies:** **Không** cài thêm bất kỳ npm package nào.

---

## 4. Kết quả Kiểm thử & Build

| Kiểm tra | Lệnh chạy | Kết quả |
| :--- | :--- | :--- |
| Typecheck Backend | `npm run typecheck --workspace=backend` | **0 lỗi** |
| Typecheck Frontend | `npm run typecheck --workspace=frontend` | **0 lỗi** |
| Backend Tests | `npm test --workspace=backend` | **49 / 49 PASS** (45 cũ + 4 mới) |
| Frontend Tests | `npm test --workspace=frontend` | **16 / 16 PASS** (15 cũ + 1 mới) |
| Build Backend | `npm run build --workspace=backend` | **PASS** (`prisma generate && tsc`) |
| Build Frontend | `npm run build --workspace=frontend` | **PASS** (`tsc --noEmit && vite build`) |

---

## 5. Hướng dẫn Deploy (Render & Vercel)

- **Biến môi trường:** **Không** cần thêm hay sửa biến môi trường nào trên Render hoặc Vercel.
- **Database Migration:** **Không** cần chạy Prisma migration (schema PostgreSQL không đổi).
- **Cách cập nhật:** Chỉ cần commit và push lên nhánh đang kết nối deploy -> Render (Backend) và Vercel (Frontend) sẽ tự động build lại và áp dụng bản sửa ngay lập tức.
