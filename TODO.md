# TODO.md - Danh sách các hàm & chức năng cần cài đặt

Tài liệu này liệt kê toàn bộ các hàm (functions), REST API endpoints và giao diện (UI components) hiện đang ở trạng thái **khung (skeleton)** — tức là mới chỉ định nghĩa sẵn tên hàm/route và đang trả về lỗi `"Chưa cài đặt chức năng"`.

> **Mục tiêu:** Khi cài đặt hoàn chỉnh các mục dưới đây, chạy lệnh `npm test` tại thư mục gốc sẽ PASS 100% (14 Backend API Tests + 11 Frontend Unit Tests).

---

## Phần 1: Backend (`/backend`)

### 1.1. Quản lý Sự kiện (`Event`) — `backend/src/services/eventService.ts` & `backend/src/routes/events.ts`
*Hiện tại chỉ mới cài đặt hàm `getAllEvents()` trả về toàn bộ danh sách sự kiện gốc.*

- [ ] **`normalizeEventTime(value: string, isAllDay: boolean): string`** (`eventService.ts`)
  - **Nhiệm vụ:** Chuẩn hóa chuỗi thời gian đầu vào theo đúng quy tắc tại `AGENT.md`:
    - Nếu `isAllDay === true`: Kiểm tra hợp lệ và trả về định dạng ngày `YYYY-MM-DD`.
    - Nếu `isAllDay === false`: Kiểm tra hợp lệ và trả về định dạng chuẩn ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
    - Nếu chuỗi ngày giờ không hợp lệ: `throw new Error(...)`.
- [ ] **`validateTimeRange(startTime: string, endTime: string, isAllDay: boolean): void`** (`eventService.ts`)
  - **Nhiệm vụ:** Kiểm tra `endTime` phải lớn hơn hoặc bằng `startTime`. Nếu `endTime < startTime` thì `throw new Error(...)`.
- [ ] **`getAllEvents(filters?: EventFilterParams): Event[]`** (`eventService.ts` & `GET /api/events`)
  - **Nhiệm vụ mở rộng:** Bổ sung lọc danh sách sự kiện theo query params:
    - `calendarId`: Lọc theo ID lịch.
    - `category`: Lọc theo danh mục (không phân biệt hoa thường).
    - `search`: Tìm kiếm từ khóa trong `title`, `description`, hoặc `location`.
- [ ] **`getEventById(id: string): Event | undefined`** (`eventService.ts` & `GET /api/events/:id`)
  - **Nhiệm vụ:** Tìm sự kiện theo `id` trong `db.json`. Trả về HTTP `200` nếu tìm thấy, HTTP `404` nếu không tồn tại.
- [ ] **`createEvent(input: CreateEventInput): Event`** (`eventService.ts` & `POST /api/events`)
  - **Nhiệm vụ:**
    - Kiểm tra `title`, `calendarId`, `startTime`, `endTime` không được rỗng (nếu lỗi trả về HTTP `400`).
    - Chuẩn hóa `startTime`, `endTime` bằng `normalizeEventTime` và kiểm tra bằng `validateTimeRange`.
    - Sinh `id` mới (`generateId('evt')`), gán `updatedAt = new Date().toISOString()`, lưu vào `db.json` và trả về HTTP `201`.
- [ ] **`updateEvent(id: string, input: UpdateEventInput): Event | null`** (`eventService.ts` & `PUT /api/events/:id`)
  - **Nhiệm vụ:**
    - Tìm sự kiện theo `id` (không thấy trả về `null` -> HTTP `404`).
    - Cập nhật các trường được gửi lên, chuẩn hóa lại thời gian và cập nhật `updatedAt`, lưu vào `db.json` và trả về HTTP `200`.
- [ ] **`deleteEvent(id: string): boolean`** (`eventService.ts` & `DELETE /api/events/:id`)
  - **Nhiệm vụ:**
    - Xóa sự kiện theo `id` khỏi `db.events` (không thấy trả về `false` -> HTTP `404`).
    - Xóa dây chuyền (cascade) các `attendees` và `notifications` có `eventId === id`. Trả về HTTP `204`.

---

### 1.2. Quản lý Lịch (`Calendar`) — `backend/src/services/calendarService.ts` & `backend/src/routes/calendars.ts`
*Hiện tại chỉ mới cài đặt hàm `getAllCalendars()` (`GET /api/calendars`).*

- [ ] **`getCalendarById(id: string): Calendar | undefined`** (`calendarService.ts` & `GET /api/calendars/:id`)
  - **Nhiệm vụ:** Tìm lịch theo `id`, trả về HTTP `200` hoặc `404`.
- [ ] **`createCalendar(input: CreateCalendarInput): Calendar`** (`calendarService.ts` & `POST /api/calendars`)
  - **Nhiệm vụ:** Kiểm tra `name` hợp lệ, nếu `isDefault === true` thì đặt các lịch khác thành `isDefault: false`. Tạo lịch mới (mặc định `isVisible: true`), lưu vào `db.json` và trả về HTTP `201`.
- [ ] **`updateCalendar(id: string, input: UpdateCalendarInput): Calendar | null`** (`calendarService.ts` & `PUT /api/calendars/:id`)
  - **Nhiệm vụ:** Cập nhật tên, mô tả, màu sắc, trạng thái `isVisible` hoặc `isDefault` của lịch. Trả về HTTP `200` hoặc `404`.
- [ ] **`deleteCalendar(id: string): boolean`** (`calendarService.ts` & `DELETE /api/calendars/:id`)
  - **Nhiệm vụ:** Xóa lịch theo `id` và xóa toàn bộ sự kiện (`events`), người tham dự (`attendees`), thông báo (`notifications`) thuộc lịch đó. Trả về HTTP `204` hoặc `404`.

---

### 1.3. Quản lý Người tham dự (`EventAttendee`) — `backend/src/services/attendeeService.ts` & `backend/src/routes/attendees.ts`

- [ ] **`getAttendees(eventId?: string): EventAttendee[]`** (`attendeeService.ts` & `GET /api/attendees`)
  - **Nhiệm vụ:** Lấy danh sách người tham dự (lọc theo `?eventId=...` nếu có).
- [ ] **`createAttendee(input: CreateAttendeeInput): EventAttendee`** (`attendeeService.ts` & `POST /api/attendees`)
  - **Nhiệm vụ:** Kiểm tra `eventId` và `email`, tạo bản ghi người tham dự mới với trạng thái mặc định `'PENDING'`, lưu vào `db.json` và trả về HTTP `201`.
- [ ] **`updateAttendeeStatus(id: string, status: AttendeeStatus): EventAttendee | null`** (`attendeeService.ts` & `PATCH /api/attendees/:id`)
  - **Nhiệm vụ:** Cập nhật trạng thái phản hồi (`'PENDING' | 'ACCEPTED' | 'DECLINED'`), trả về HTTP `200` hoặc `404`.
- [ ] **`deleteAttendee(id: string): boolean`** (`attendeeService.ts` & `DELETE /api/attendees/:id`)
  - **Nhiệm vụ:** Xóa người tham dự theo `id`, trả về HTTP `204` hoặc `404`.

---

### 1.4. Quản lý Thông báo nhắc lịch (`Notification`) — `backend/src/services/notificationService.ts` & `backend/src/routes/notifications.ts`

- [ ] **`getAllNotifications(): Notification[]`** (`notificationService.ts` & `GET /api/notifications`)
  - **Nhiệm vụ:** Trả về danh sách thông báo sắp xếp theo `createdAt` mới nhất lên đầu.
- [ ] **`createNotification(input: CreateNotificationInput): Notification`** (`notificationService.ts` & `POST /api/notifications`)
  - **Nhiệm vụ:** Tạo thông báo nhắc lịch mới (`type: 'REMINDER'`, `isRead: false`), lưu vào `db.json` và trả về HTTP `201`.
- [ ] **`markNotificationRead(id: string, isRead?: boolean): Notification | null`** (`notificationService.ts` & `PATCH /api/notifications/:id/read`)
  - **Nhiệm vụ:** Đánh dấu 1 thông báo là đã đọc (`isRead: true`).
- [ ] **`markAllNotificationsRead(): Notification[]`** (`notificationService.ts` & `PATCH /api/notifications/read-all`)
  - **Nhiệm vụ:** Đánh dấu toàn bộ thông báo trong `db.json` là `isRead: true`.
- [ ] **`deleteNotification(id: string): boolean`** (`notificationService.ts` & `DELETE /api/notifications/:id`)
  - **Nhiệm vụ:** Xóa 1 thông báo theo `id`, trả về HTTP `204` hoặc `404`.

---

## Phần 2: Frontend (`/frontend`)

### 2.1. Các hàm tiện ích tính toán Ngày tháng & Sự kiện — `frontend/src/utils/dateUtils.ts`
*Được kiểm thử trực tiếp bởi `frontend/tests/dateUtils.test.ts`.*

- [ ] **`formatDateOnly(input: Date | string): string`**
  - **Nhiệm vụ:** Chuyển đổi `Date` hoặc chuỗi ngày về định dạng `YYYY-MM-DD`.
- [ ] **`formatToIsoUtc(input: Date | string): string`**
  - **Nhiệm vụ:** Chuyển đổi `Date` hoặc chuỗi thời gian về chuẩn ISO UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- [ ] **`toFormInputValue(value: string, isAllDay: boolean): string`** & **`fromFormInputValue(value: string, isAllDay: boolean): string`**
  - **Nhiệm vụ:** Chuyển đổi qua lại giữa dữ liệu lưu trong `db.json` và giá trị hiển thị trong thẻ `<input type="date">` / `<input type="datetime-local">`.
- [ ] **`calculateEventDurationMinutes(startTime: string, endTime: string, isAllDay: boolean): number`**
  - **Nhiệm vụ:** Tính tổng thời lượng của sự kiện bằng số phút (sự kiện cả ngày tính theo số ngày $\times 1440$ phút).
- [ ] **`expandRecurringEvent(event: Event, maxOccurrences?: number): CalendarDisplayEvent[]`**
  - **Nhiệm vụ:** Nhân bản sự kiện lặp lại (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`) dựa trên `recurrence.count` hoặc `recurrence.endDate` thành mảng các `CalendarDisplayEvent` để hiển thị lên FullCalendar.
- [ ] **`filterEvents(events: Event[], options: EventFilterOptions): Event[]`**
  - **Nhiệm vụ:** Lọc mảng sự kiện theo tập lịch đang hiển thị (`visibleCalendarIds`), từ khóa tìm kiếm (`searchQuery` trong `title`, `description`, `location`) và danh mục (`category`).
- [ ] **`getDueReminders(events: Event[], now: Date, toleranceMinutes?: number): DueReminderItem[]`**
  - **Nhiệm vụ:** So sánh thời điểm `now` với `startTime` và mảng `reminderMinutes` của từng sự kiện để phát hiện các sự kiện sắp diễn ra cần bắn thông báo nhắc lịch.

---

### 2.2. Các hàm gọi REST API — `frontend/src/api/calendarApi.ts`
*Hiện tại chỉ mới cài đặt `getCalendars()` và `getEvents()`.*

- [ ] **Calendars API:** `createCalendar`, `updateCalendar`, `deleteCalendar`.
- [ ] **Events API:** `createEvent`, `updateEvent`, `deleteEvent`.
- [ ] **Attendees API:** `getAttendees`, `addAttendee`, `updateAttendeeStatus`, `deleteAttendee`.
- [ ] **Notifications API:** `getNotifications`, `createNotification`, `markNotificationRead`, `markAllNotificationsRead`, `deleteNotification`.

---

### 2.3. Các Component Giao diện — `frontend/src/components/` & `frontend/src/pages/CalendarPage.tsx`
*Hiện tại tất cả nút bấm đang mở popup `"Chưa cài đặt chức năng"`.*

- [ ] **`EventModal.tsx` (`src/components/calendar/EventModal.tsx`)**
  - Thiết kế form Tạo mới / Chỉnh sửa / Xóa sự kiện (tiêu đề, chọn lịch, danh mục, màu sắc, bật/tắt cả ngày, giờ bắt đầu/kết thúc, địa điểm, cấu hình lặp lại `recurrence`, chọn mốc nhắc lịch `reminderMinutes`, và quản lý danh sách người tham dự `EventAttendee`).
- [ ] **`SidebarCalendars.tsx` (`src/components/calendar/SidebarCalendars.tsx`)**
  - Gắn chức năng cho nút **"+ Thêm lịch"** (mở form nhập tên, mô tả, màu lịch), nút **Ẩn/hiện lịch** (`isVisible`), nút **Xóa lịch** và click vào sự kiện để mở `EventModal`.
- [ ] **`Navbar.tsx` & `NotificationBell.tsx` (`src/components/layout/`)**
  - Gắn sự kiện `onChange` cho ô **Tìm kiếm** và dropdown **Lọc danh mục**.
  - Hiển thị số lượng thông báo chưa đọc trên `NotificationBell`, mở danh sách thông báo nhắc lịch, đánh dấu đã đọc và xóa thông báo.
- [ ] **`CalendarView.tsx` & `CalendarPage.tsx`**
  - Kết nối `filterEvents` và `expandRecurringEvent` để hiển thị sự kiện lặp và kết quả lọc lên lịch.
  - Gắn sự kiện click chọn ô ngày (`select`), click vào sự kiện (`eventClick`), kéo-thả sự kiện (`eventDrop`) trên FullCalendar.
  - Chạy bộ đếm (`setInterval`) kiểm tra `getDueReminders` để tự động tạo thông báo nhắc lịch.
