# Báo cáo Fix lỗi Bulk Delete vượt quá `MAX_BULK_DELETE_IDS` (200)

- **Dự án:** Calendar App (`D:\CNWeb Project\Calender_App`)
- **Nhánh:** `feat/multi-user`
- **Ngày hoàn thành:** 2026-12-22
- **Trạng thái:** Hoàn tất — `typecheck`, `test`, và `build` cho `frontend` đều đạt 0 lỗi.

---

## 1. Nguyên nhân & Giải pháp

- **Vấn đề:** Backend giới hạn tối đa `MAX_BULK_DELETE_IDS = 200` sự kiện mỗi request `POST /api/events/bulk-delete`. Khi người dùng chọn xóa trên 200 sự kiện (ví dụ lịch kéo dài nhiều tháng), frontend gửi toàn bộ mảng `ids` trong 1 request dẫn đến lỗi `400 Bad Request`.
- **Giải pháp:**
  - `frontend/src/api/calendarApi.ts`:
    - Export `MAX_BULK_DELETE_CHUNK_SIZE = 200` và lớp lỗi `BulkDeletePartialError` (chứa `deletedCount`, `requestedCount`).
    - Trong `calendarApi.bulkDeleteEvents(ids)`, tự động trim + dedupe mảng `ids`, chia thành các chunk tối đa 200 phần tử, gọi tuần tự `POST /api/events/bulk-delete` và cộng dồn `deletedCount` & `requestedCount`.
    - Nếu lỗi xảy ra ở chunk giữa chừng sau khi đã xóa được một phần, ném `BulkDeletePartialError` kèm số lượng đã xóa thành công.
  - `frontend/src/pages/CalendarPage.tsx`:
    - Trong `handleConfirmBulkDelete`, khi bắt được `BulkDeletePartialError` có `deletedCount > 0`, tự động refetch `[getEvents(), getNotifications()]` để đồng bộ UI (và auto-prune các ID đã xóa khỏi `selectedIds`) đồng thời hiển thị thông báo lỗi chính xác trong modal.
    - Không chặn số lượng sự kiện được chọn trên UI.

---

## 2. Kết quả kiểm định

| Lệnh | Kết quả | Chi tiết |
| :--- | :--- | :--- |
| `npm.cmd run typecheck --workspace=frontend` | **PASS** | 0 lỗi TypeScript |
| `npm.cmd test --workspace=frontend` | **PASS** | **25 / 25** tests passed (3 files, gồm 3 tests mới trong `tests/bulkDeleteChunking.test.ts`: 450 IDs → 200+200+50, partial error chunk 2, empty input) |
| `npm.cmd run build --workspace=frontend` | **PASS** | `tsc --noEmit && vite build` thành công (3.30s) |
