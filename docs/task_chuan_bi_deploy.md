# TASK: Chuẩn bị cấu hình Deploy (Backend Render + Frontend Vercel)

Thực hiện **đúng 3 chỉnh sửa tối thiểu** sau để dự án sẵn sàng deploy lên Render (Backend) và Vercel (Frontend), tuân thủ tuyệt đối `AGENT.md` (TypeScript `strict: true`, không cài thêm package, không sửa logic nghiệp vụ và không làm thay đổi dữ liệu trong `backend/src/data/db.json`).

## Yêu cầu chỉnh sửa

1. **Dùng biến môi trường cho API Base URL (`frontend/src/api/calendarApi.ts`):**
   - Thay URL hardcode `http://localhost:4000/api` bằng:
     ```ts
     const API_BASE_URL =
       import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000/api';
     ```
   - Nếu TypeScript báo lỗi thiếu kiểu cho `import.meta.env`, tạo thêm `frontend/src/vite-env.d.ts` với nội dung `/// <reference types="vite/client" />`.
   - Tạo thêm file `frontend/.env.example` chứa dòng:
     ```env
     VITE_API_URL=http://localhost:4000/api
     ```

2. **Copy `db.json` khi build Backend (`backend/package.json`):**
   - Kiểm tra cấu trúc thư mục đầu ra của `tsc` trong `backend/dist/` (do `tsconfig.json` biên dịch cả `src/` và `tests/`, mặc định sẽ là `dist/src/server.js`).
   - Cập nhật script `"build"` trong `backend/package.json` để tự động copy `src/data/db.json` sang đúng vị trí tương ứng bên trong `dist/` bằng Node.js built-in (chạy được trên cả Windows và Linux):
     ```json
     "build": "tsc && node -e \"const fs = require('fs'); fs.mkdirSync('dist/src/data', { recursive: true }); fs.copyFileSync('src/data/db.json', 'dist/src/data/db.json');\""
     ```
   - *(Nếu `server.js` thực tế được biên dịch ra `dist/server.js` thay vì `dist/src/server.js`, tự điều chỉnh đường dẫn đích thành `dist/data/db.json` cho khớp với `storage.ts`.)*

3. **Thêm cấu hình SPA Rewrite cho Vercel (`frontend/vercel.json`):**
   - Tạo mới file `frontend/vercel.json` để tránh lỗi 404 khi tải lại trang với `BrowserRouter`:
     ```json
     {
       "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
     }
     ```

## Kiểm tra & Nghiệm thu

- [x] Chạy `npm run typecheck` tại thư mục gốc -> **0 lỗi**.
- [x] Chạy `npm run build` tại thư mục gốc -> thành công cả `backend` và `frontend`; xác nhận file `db.json` đã có mặt trong thư mục `backend/dist/.../data/db.json`.
- [x] Chạy `npm test` tại thư mục gốc -> **PASS 100%**.
- [x] Chạy `git status` -> đảm bảo `backend/.env` không bị track và `backend/src/data/db.json` gốc không bị chỉnh sửa.
- [x] Báo lại đường dẫn chính xác của file `server.js` sau khi build (ví dụ `dist/src/server.js`) để điền vào **Start Command** trên Render.