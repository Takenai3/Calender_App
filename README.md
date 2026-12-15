# Lindverne – Calendar & Event Tracker

Ứng dụng web quản lý lịch và sự kiện cho sinh viên, nhắc lịch thẳng vào tin nhắn riêng trên Discord.
Bài tập lớn học phần IT4409 – Công nghệ Web và dịch vụ trực tuyến, Đại học Bách khoa Hà Nội.

- **Bản chạy thật:** https://calenderapplindverne.vercel.app
- **Nhánh đang triển khai:** `feat/multi-user` (mỗi lần push, Vercel tự build lại giao diện)

## Tính năng

- **Tài khoản:** đăng ký bằng email và mật khẩu, hoặc đăng nhập bằng Discord (OAuth2). Dữ liệu của mỗi người dùng được tách riêng.
- **Nhiều lịch:** mỗi lịch có màu riêng, có một lịch mặc định, ẩn hoặc hiện từng lịch.
- **Sự kiện:** sự kiện có giờ hoặc cả ngày, địa điểm, danh mục, màu, ghi chú. Xem theo tháng, tuần, ngày; kéo thả để đổi giờ.
- **Lặp lại:** hằng ngày, tuần, tháng, năm; dừng sau một số lần hoặc tới một ngày.
- **Nhắc lịch:** nhiều mốc nhắc cho mỗi sự kiện. Tới giờ, ứng dụng tạo thông báo trong chuông và bot Discord gửi tin nhắn riêng cho người dùng đã liên kết Discord.
- **Người tham dự:** thêm email người tham dự và trạng thái phản hồi.
- **Tìm kiếm và lọc** theo từ khóa và danh mục.
- **Giao diện:** bộ nhận diện riêng theo linh vật Lindverne, dùng được trên máy tính và điện thoại, chữ đạt tương phản WCAG 2.1 AA.

## Công nghệ

| Phần | Công nghệ |
|------|-----------|
| Ngôn ngữ | TypeScript 5 (`strict: true`), Node.js ≥ 20 |
| Giao diện | React 18, Vite 5, React Router 6, Tailwind CSS 3, Lucide React, FullCalendar 6, date-fns 3 |
| Máy chủ | Express 4, Prisma 6, PostgreSQL |
| Xác thực | JWT (`jsonwebtoken`), `bcryptjs`, Discord OAuth2 |
| Nhắc lịch | Bộ lập lịch trong máy chủ + Discord REST API v10 (gọi bằng `fetch`, không dùng `discord.js`) |
| Kiểm thử | Vitest, Supertest |
| Triển khai | Vercel (giao diện), Render (máy chủ), cron job bên ngoài giữ máy chủ hoạt động |

## Cấu trúc thư mục

```text
.
├── AGENT.md                    # Quy tắc phát triển bắt buộc của nhóm
├── package.json                # npm workspaces + script chạy chung
├── backend/                    # REST API (cổng 4000)
│   ├── prisma/
│   │   ├── schema.prisma       # 6 bảng: users, calendars, events, event_attendees, notifications, sent_reminders
│   │   ├── migrations/
│   │   └── seed.ts             # Tài khoản demo + dữ liệu mẫu
│   ├── src/
│   │   ├── middlewares/        # requireAuth (JWT), requireCronSecret, errorHandler
│   │   ├── routes/             # auth, calendars, events, attendees, notifications, reminders
│   │   ├── services/           # Nghiệp vụ + truy vấn Prisma, reminderScheduler, notifierService (Discord)
│   │   ├── db/prisma.ts        # Prisma Client
│   │   ├── app.ts              # Ứng dụng Express
│   │   └── server.ts           # Khởi động máy chủ và bộ lập lịch nhắc
│   └── tests/                  # Kiểm thử API và bộ lập lịch (chạy trên DB kiểm thử riêng)
└── frontend/                   # React SPA (cổng 5173)
    ├── tailwind.config.ts      # Token màu, phông chữ (có chú thích cách dùng)
    ├── src/
    │   ├── api/                # Gọi REST API, tự gắn JWT
    │   ├── contexts/           # AuthContext
    │   ├── components/         # auth/, calendar/, layout/
    │   ├── pages/              # Login, Register, AuthCallback, Calendar, Settings
    │   └── utils/              # dateUtils (ngày giờ, lặp lại, lọc), labels (nhãn tiếng Việt)
    └── tests/                  # Kiểm thử đơn vị cho dateUtils
```

## Chạy trên máy cá nhân

### 1. Chuẩn bị

- Node.js 20 trở lên.
- PostgreSQL, tạo **hai** cơ sở dữ liệu: một cho ứng dụng, một cho kiểm thử (ví dụ `calendar_tracker` và `calendar_tracker_test`).

### 2. Cài thư viện

```bash
npm install
```

### 3. Khai báo biến môi trường

Sao chép `backend/.env.example` thành `backend/.env` và `frontend/.env.example` thành `frontend/.env`, rồi điền giá trị.

| Biến | Ý nghĩa |
|------|---------|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL của ứng dụng |
| `DATABASE_URL_TEST` | Chuỗi kết nối DB kiểm thử, **phải khác** `DATABASE_URL` (test sẽ xóa dữ liệu) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Khóa ký token và thời hạn (mặc định `7d`) |
| `CORS_ORIGIN`, `FRONTEND_URL` | Địa chỉ giao diện được phép gọi API và nơi quay về sau khi đăng nhập Discord |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI` | Ứng dụng OAuth2 trên Discord Developer Portal |
| `DISCORD_BOT_TOKEN` | Token bot gửi tin nhắn nhắc lịch (để trống thì chỉ có thông báo trong ứng dụng) |
| `CRON_SECRET` | Khóa cho `POST /api/reminders/check`, gửi trong header `x-cron-secret` |
| `REMINDER_POLL_INTERVAL_MS` | Chu kỳ quét nhắc lịch, mặc định `60000` |
| `REMINDER_TOLERANCE_MINUTES` | Mốc nhắc trễ quá số phút này thì bỏ qua, mặc định `2` |
| `REMINDER_DISCORD_DELAY_MS` | Khoảng cách giữa hai tin nhắn Discord, mặc định `300` |
| `REMINDER_TIMEZONE` | Múi giờ trong tin nhắn, mặc định `Asia/Ho_Chi_Minh` |
| `VITE_API_URL` | Địa chỉ REST API, ví dụ `http://localhost:4000/api` |
| `VITE_DISCORD_SERVER_INVITE_URL` | Link mời vào máy chủ Discord có bot, hiện ở trang Cài đặt |

> Không commit tệp `.env` – tệp này chứa token bot và các khóa bí mật.

### 4. Tạo bảng và dữ liệu mẫu

```bash
cd backend
npx prisma migrate deploy
npm run prisma:seed
cd ..
```

Lệnh seed tạo tài khoản demo `demo@local.test`; mật khẩu là hằng `DEMO_USER_PASSWORD` trong `backend/prisma/seed.ts`.

### 5. Chạy

```bash
npm run dev
```

- Giao diện: http://localhost:5173
- API: http://localhost:4000/api (kiểm tra nhanh: `GET /api/health`)

Chạy riêng từng phần: `npm run dev:backend` hoặc `npm run dev:frontend`.

### 6. Nhận nhắc lịch qua Discord (tùy chọn)

1. Tạo ứng dụng và bot trên Discord Developer Portal, khai báo `DISCORD_REDIRECT_URI` làm địa chỉ callback OAuth2.
2. Mời bot vào một máy chủ Discord mà bạn cũng tham gia (Discord chỉ cho bot nhắn riêng khi hai bên chung ít nhất một máy chủ).
3. Trong ứng dụng, vào **Cài đặt**, nhập Discord User ID (hoặc đăng nhập bằng Discord) rồi bấm **Gửi tin nhắn thử**.

## Kiểm thử và build

```bash
npm test            # 60 ca: 45 ca API + bộ lập lịch (backend), 15 ca dateUtils (frontend)
npm run typecheck   # Kiểm tra kiểu TypeScript cả hai phía
npm run build       # Build máy chủ và giao diện
```

Kiểm thử backend chạy trên `DATABASE_URL_TEST`; các lời gọi Discord được giả lập, không gửi tin nhắn thật.

## Triển khai

- **Giao diện – Vercel:** build thư mục `frontend`, biến `VITE_API_URL` trỏ tới máy chủ trên Render. `frontend/vercel.json` chuyển mọi đường dẫn về `index.html`. Push lên `feat/multi-user` sẽ cập nhật bản chạy thật; push lên nhánh khác tạo bản xem trước.
- **Máy chủ – Render:** script `build` của `backend` chạy `prisma generate` rồi `tsc`, script `start` chạy `node dist/src/server.js`; khai báo các biến ở bảng trên trong trang cấu hình của Render.
- **Cron job:** gói miễn phí của Render tạm tắt máy chủ sau khoảng 15 phút không có yêu cầu, làm bộ lập lịch nhắc dừng theo. Một dịch vụ cron bên ngoài gọi máy chủ định kỳ để giữ máy chủ hoạt động; có thể gọi `POST /api/reminders/check` kèm header `x-cron-secret` để đồng thời kích hoạt một lần quét nhắc lịch.

## Nhóm thực hiện

| Họ và tên | MSSV |
|-----------|------|
| Nguyễn Tiến Trình | 20235850 |
| Phạm Xuân Thịnh | 20235842 |
| Đinh Đức Mạnh | 20235774 |
| Nguyễn Chấn Phong | 20235806 |
