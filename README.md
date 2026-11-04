# Website Theo Dõi Lịch và Sự Kiện (Simple Fullstack TypeScript - No Auth)

Ứng dụng quản lý lịch biểu và sự kiện cá nhân/công việc được xây dựng với kiến trúc tách biệt **Frontend (React + Vite + Tailwind CSS + FullCalendar)** và **Backend (Node.js + Express + JSON File Storage)** hoàn toàn bằng **TypeScript (`strict: true`)**.

- **Không dùng Database Server:** Lưu trữ trực tiếp vào `backend/src/data/db.json` kèm sẵn dữ liệu mẫu (Seed Data).
- **Không dùng Realtime/WebSocket.**
- **Không yêu cầu Đăng nhập/Đăng ký (No Auth):** Chạy trên `localhost` và cấp toàn quyền (Full Access) ngay khi mở ứng dụng.

---

## 1. Tech Stack

- **Ngôn ngữ:** TypeScript `^5.6.x` (`strict: true`)
- **Runtime:** Node.js `>=20.x`
- **Frontend (`/frontend`):**
  - React `^18.3.x` + Vite `^5.4.x` + React Router DOM `^6.26.x`
  - Tailwind CSS `^3.4.x` + Lucide React
  - FullCalendar (`@fullcalendar/react`, `@fullcalendar/daygrid`, `@fullcalendar/timegrid`, `@fullcalendar/interaction` `^6.1.x`)
  - `date-fns` `^3.6.x`
- **Backend (`/backend`):**
  - Node.js + Express `^4.21.x` + `cors`
  - JSON File Storage (`backend/src/data/db.json`)
- **Testing:**
  - `Vitest` (Unit Test cho Frontend & Backend) + `Supertest` (API Test cho Backend)

---

## 2. Cấu trúc thư mục

```text
.
├── AGENT.md                  # Quy tắc bắt buộc cho AI Agent & Developer
├── README.md                 # Hướng dẫn cài đặt và chạy dự án
├── package.json              # Scripts quản lý chung (FE, BE, Test)
├── backend/                  # Express + TypeScript REST API (Port 4000)
│   ├── src/
│   │   ├── data/
│   │   │   ├── db.json       # Dữ liệu lưu trữ + Seed data
│   │   │   └── storage.ts    # Helper đọc/ghi db.json
│   │   ├── routes/           # REST endpoints: calendars, events, attendees, notifications
│   │   ├── services/         # Logic nghiệp vụ tách biệt
│   │   ├── types/            # TypeScript interfaces (models.ts)
│   │   ├── app.ts            # Express application instance
│   │   └── server.ts         # Entry point khởi chạy server
│   └── tests/                # Vitest + Supertest tests cho API CRUD sự kiện
└── frontend/                 # React + Vite + TypeScript + Tailwind CSS (Port 5173)
    ├── src/
    │   ├── api/              # REST API client gọi tới backend
    │   ├── components/
    │   │   ├── calendar/     # CalendarView, SidebarCalendars, EventModal
    │   │   └── layout/       # Navbar, NotificationBell
    │   ├── pages/            # CalendarPage
    │   ├── utils/            # Tính toán ngày tháng, lặp sự kiện, tìm kiếm, nhắc lịch
    │   └── types/            # Shared TypeScript types
    └── tests/                # Vitest unit tests cho logic tính toán ngày tháng
```

---

## 3. Hướng dẫn cài đặt & Chạy dự án

### Bước 1: Cài đặt dependencies
Từ thư mục gốc của dự án:
```bash
npm install
```

### Bước 2: Chạy đồng thời cả Backend và Frontend (Development)
```bash
npm run dev
```
- **Backend API:** `http://localhost:4000/api`
- **Frontend Web:** `http://localhost:5173`

Hoặc chạy riêng từng phần:
```bash
# Chạy riêng Backend (port 4000)
npm run dev:backend

# Chạy riêng Frontend (port 5173)
npm run dev:frontend
```

### Bước 3: Chạy kiểm thử (Unit Test & API Test)
```bash
# Chạy toàn bộ test (Backend + Frontend)
npm test

# Chạy riêng test Backend
npm run test:backend

# Chạy riêng test Frontend
npm run test:frontend
```

### Bước 4: Kiểm tra kiểu TypeScript & Build
```bash
npm run typecheck
npm run build
```
