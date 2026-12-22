<div align="center">

<h1>CineGo Smart Cinema - Giao diện Tương tác (Frontend)</h1>

<p><strong>Trải nghiệm đặt vé xem phim hiện đại, mượt mà và trực quan cho nền tảng rạp chiếu thông minh</strong></p>

<br/>

<a href="https://cinegosmartcinema.vercel.app/"><img src="https://img.shields.io/badge/Live%20Demo-000000?style=for-the-badge&logo=vercel&logoColor=white" /></a>
<a href="../README.md"><img src="https://img.shields.io/badge/Root%20Repo-181717?style=for-the-badge&logo=github&logoColor=white" /></a>
<a href="../backend/README.md"><img src="https://img.shields.io/badge/Backend%20Docs-009688?style=for-the-badge&logo=fastapi&logoColor=white" /></a>
<a href="../docs/API.md"><img src="https://img.shields.io/badge/API%20Contract-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" /></a>
<a href="#hướng-dẫn-cài-đặt"><img src="https://img.shields.io/badge/Bắt%20đầu%20ngay-22c55e?style=for-the-badge&logo=rocket&logoColor=white" /></a>

<br/><br/>

<img src="https://img.shields.io/badge/Framework-React%2018-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
<img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
<img src="https://img.shields.io/badge/Build%20Tool-Vite%206-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" />
<img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" />
<img src="https://img.shields.io/badge/Routing-React%20Router%20v7-CA4245?style=flat-square&logo=react-router&logoColor=white" />
<img src="https://img.shields.io/badge/Server%20State-TanStack%20Query-FF4154?style=flat-square&logo=reactquery&logoColor=white" />
<img src="https://img.shields.io/badge/Client%20State-Zustand-443E38?style=flat-square" />
<img src="https://img.shields.io/badge/Testing-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" />
<img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" />

<br/><br/>

> **CineGo Smart Cinema Frontend** là ứng dụng web đơn trang (SPA) kết nối trực tiếp tới FastAPI Backend (`/api/v1`) và WebSocket sơ đồ ghế thời gian thực, mang lại trải nghiệm đặt vé mượt mà từ màn hình máy tính đến điện thoại di động (375px).

</div>

---

## Giới thiệu

> [!NOTE]
> Thư mục `frontend/` chứa toàn bộ mã nguồn giao diện người dùng (Client-side) của hệ thống **CineGo Smart Cinema**. Được xây dựng trên **React 18**, **TypeScript** và **Vite 6** nhằm tối ưu tốc độ tải trang, an toàn kiểu dữ liệu và khả năng mở rộng theo từng vai trò người dùng (`Guest`, `Customer`, `Staff`, `Admin`).

Kiến trúc giao diện tập trung vào đồng bộ trạng thái tức thời, bảo mật phiên người dùng và trải nghiệm đặt vé trực quan thông qua 5 điểm nhấn cốt lõi:

<table width="100%" style="border-collapse: collapse; margin-top: 15px;">
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #61dafb; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Sơ đồ ghế Thời gian thực &amp; Smart Seat:</strong> Kết nối WebSocket bằng one-use socket ticket để đồng bộ trạng thái ghế ngay khi có người giữ hoặc đặt vé; tích hợp gợi ý cụm ghế đẹp nhất (<code>smart-seat</code>) và đồng hồ đếm ngược giữ ghế 5 phút.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #38b2ac; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Quản lý Trạng thái Server &amp; Phiên An toàn:</strong> Kết hợp <code>TanStack Query v5</code> và <code>Zustand</code> (<code>authStore</code>, <code>bookingStore</code>, <code>cinemaStore</code>), tự động đính kèm Bearer token qua Axios, đồng bộ phiên đa tab, tự đăng xuất khi hết hạn token và cô lập cache theo tài khoản (<code>customerCache</code>).
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ffca28; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Đặt vé, Vé QR &amp; Soát vé bằng Camera:</strong> Tạo mã QR SVG sắc nét bằng <code>qrcode.react</code>, hiển thị theo múi giờ Việt Nam (<code>Asia/Ho_Chi_Minh</code>), và tích hợp quét QR trực tiếp từ camera tại <code>/staff/check-in</code> (<code>html5-qrcode</code>, <code>jsqr</code>).
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ff7b72; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Hệ thống Quản trị &amp; Trực quan hóa Doanh thu:</strong> Bộ 7 trang quản trị <code>/admin/*</code> kèm biểu đồ <code>Recharts</code>, chỉnh sửa thuộc tính phòng chiếu &amp; lưới sơ đồ ghế trực quan, cùng bộ chuẩn hóa lỗi API 422 (<code>extractApiErrorMessage</code>).
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #b73bfe; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 0; display: block;">
      <strong>Tối ưu Di động (Mobile-First từ 375px):</strong> Giao diện tối cinematic tùy biến bằng Tailwind CSS, hỗ trợ menu trượt, thanh tìm kiếm mở rộng, sơ đồ ghế cuộn ngang mượt và thanh thanh toán ghim cố định ở đáy màn hình.
    </td>
  </tr>
</table>

---

## Tính năng chính (Góc độ UI/UX)

<table width="100%" style="border-collapse: separate; border-spacing: 15px; max-width: 100%;">
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎬 Khám phá phim &amp; Bộ chọn rạp đồng bộ</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Hero banner nổi bật, thanh tìm kiếm, bộ lọc thể loại/ngôn ngữ/sắp xếp và nút tải thêm phim. Bộ chọn rạp trên navbar lưu cục bộ trên trình duyệt và dùng chung xuyên suốt với trang chi tiết phim và lịch chiếu.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">💺 Sơ đồ ghế Realtime &amp; Smart Seat</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Phân biệt trực quan ghế Standard, VIP, Couple/Sweetbox và các trạng thái trống, đang giữ, đã bán. Kết nối WebSocket cập nhật trực tiếp và gợi ý cụm ghế đẹp nhất chỉ với một cú chạm qua Smart Seat.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🍿 Thanh toán, Bắp nước &amp; Voucher</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Trang checkout hiển thị đồng hồ đếm ngược giữ ghế, danh mục bắp nước/combo, xem trước mã giảm giá và chọn phương thức thanh toán giả lập kèm <code>idempotency_key</code>. Nếu thanh toán lỗi, cho phép thử lại ngay trên cùng đơn mà không tạo đơn mới.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎟️ Quản lý Đơn hàng &amp; Vé QR điện tử</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Theo dõi lịch sử đơn (<code>/orders</code>), hủy đơn xác nhận 2 bước và thanh toán lại đơn chờ. Mục <code>/tickets</code> hiển thị thẻ vé boarding-pass kèm giờ VN, badge trạng thái tiếng Việt, phân trang tải thêm và mở thẳng QR từ đơn hàng qua router state (không lộ mã vé trên URL).
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">📷 Cổng Soát vé Nhân viên (<code>/staff/check-in</code>)</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Giao diện chuyên dụng cho Staff và Admin hỗ trợ quét mã QR trực tiếp qua camera hoặc nhập mã vé thủ công, chọn suất chiếu cần soát để chặn vé sai suất, hiển thị rõ cảnh báo vé đã dùng, hết hạn hoặc hợp lệ.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">📊 Bảng điều khiển Quản trị (<code>/admin</code>)</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Dashboard trực quan hóa doanh thu, tỷ lệ lấp đầy và phim bán chạy. Đầy đủ trang quản lý phim, cụm rạp/phòng chiếu &amp; trình chỉnh sửa sơ đồ ghế, suất chiếu, đồ ăn &amp; voucher, đơn hàng và người dùng.
      </p>
    </td>
  </tr>
</table>

---

## Công nghệ Frontend sử dụng

<table width="100%">
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Core Framework &amp; Routing</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Trái tim của giao diện được vận hành bởi React 18 kết hợp TypeScript kiểm soát kiểu dữ liệu chặt chẽ, bundler Vite 6 siêu nhanh và điều hướng SPA với route protection.
      </p>
      <br />
      <a href="https://react.dev/"><img src="https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB" /></a>
      <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" /></a>
      <a href="https://vitejs.dev/"><img src="https://img.shields.io/badge/Vite_6-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" /></a>
      <a href="https://reactrouter.com/"><img src="https://img.shields.io/badge/React_Router_v7-CA4245?style=flat-square&logo=react-router&logoColor=white" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Styling &amp; UI Visualization</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Hệ thống thiết kế dark cinematic tùy biến với Tailwind CSS, icon đồng bộ từ Lucide, biểu đồ thống kê Recharts và hiệu ứng ăn mừng đặt vé thành công.
      </p>
      <br />
      <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" /></a>
      <a href="https://lucide.dev/"><img src="https://img.shields.io/badge/Lucide_Icons-F05032?style=flat-square" /></a>
      <a href="https://recharts.org/"><img src="https://img.shields.io/badge/Recharts-22B5BF?style=flat-square" /></a>
      <a href="https://www.npmjs.com/package/canvas-confetti"><img src="https://img.shields.io/badge/Canvas_Confetti-F59E0B?style=flat-square" /></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">State, Forms &amp; HTTP</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Quản lý dữ liệu server thông minh bằng TanStack Query v5, state cục bộ gọn nhẹ qua Zustand, biểu mẫu kiểm tra bằng React Hook Form + Zod và giao tiếp API qua Axios.
      </p>
      <br />
      <a href="https://tanstack.com/query"><img src="https://img.shields.io/badge/TanStack_Query_v5-FF4154?style=flat-square&logo=reactquery&logoColor=white" /></a>
      <a href="https://zustand-demo.pmnd.rs/"><img src="https://img.shields.io/badge/Zustand-443E38?style=flat-square" /></a>
      <a href="https://axios-http.com/"><img src="https://img.shields.io/badge/Axios-5A29E4?style=flat-square&logo=axios&logoColor=white" /></a>
      <a href="https://react-hook-form.com/"><img src="https://img.shields.io/badge/React_Hook_Form-EC5990?style=flat-square&logo=reacthookform&logoColor=white" /></a>
      <a href="https://zod.dev/"><img src="https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">QR Utilities &amp; Testing</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Hỗ trợ sinh và quét mã QR ngay trên trình duyệt, đi kèm bộ kiểm thử tự động unit/component bao phủ toàn bộ luồng đặt vé, vé QR, soát vé và phân quyền.
      </p>
      <br />
      <a href="https://www.npmjs.com/package/qrcode.react"><img src="https://img.shields.io/badge/qrcode.react-000000?style=flat-square" /></a>
      <a href="https://www.npmjs.com/package/html5-qrcode"><img src="https://img.shields.io/badge/html5--qrcode-22C55E?style=flat-square" /></a>
      <a href="https://www.npmjs.com/package/jsqr"><img src="https://img.shields.io/badge/jsQR-0EA5E9?style=flat-square" /></a>
      <a href="https://vitest.dev/"><img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" /></a>
      <a href="https://testing-library.com/"><img src="https://img.shields.io/badge/Testing_Library-E33332?style=flat-square&logo=testinglibrary&logoColor=white" /></a>
    </td>
  </tr>
</table>

---

## Cấu trúc thư mục

📂 **[frontend](.)/**

<details>
<summary>📁 <code>src/pages/</code> &amp; <code>src/app/</code> — <em>Cấu hình định tuyến tổng và các màn hình chính</em></summary>

- [`src/app/App.tsx`](src/app/App.tsx) — *Khai báo `QueryClientProvider`, `AuthInitializer`, `BrowserRouter` và toàn bộ 22 route + `404`*
- [`src/app/ScrollToHash.tsx`](src/app/ScrollToHash.tsx) — *Tự động cuộn mượt tới phần tử neo (hash) khi chuyển trang*
- [`src/pages/HomePage.tsx`](src/pages/HomePage.tsx) — *Trang chủ khám phá phim, hero banner và bộ lọc*
- [`src/pages/MovieDetailPage.tsx`](src/pages/MovieDetailPage.tsx) — *Chi tiết phim, trailer 16:9 và lịch chiếu theo cụm rạp*
- [`src/pages/SeatSelectionPage.tsx`](src/pages/SeatSelectionPage.tsx) — *Sơ đồ ghế thời gian thực (WebSocket), Smart Seat và giữ ghế 5 phút*
- [`src/pages/CheckoutPage.tsx`](src/pages/CheckoutPage.tsx) — *Đếm ngược giữ ghế, bắp nước, voucher và thanh toán giả lập*
- [`src/pages/OrdersPage.tsx`](src/pages/OrdersPage.tsx) &amp; [`src/pages/OrderDetailPage.tsx`](src/pages/OrderDetailPage.tsx) — *Lịch sử và chi tiết đơn hàng khách hàng*
- [`src/pages/TicketsPage.tsx`](src/pages/TicketsPage.tsx) — *Danh sách vé điện tử QR và modal vé boarding-pass*
- [`src/pages/StaffCheckInPage.tsx`](src/pages/StaffCheckInPage.tsx) — *Màn hình soát vé bằng camera QR hoặc mã vé*
- [`src/pages/admin/`](src/pages/admin/) — *7 trang quản trị: Dashboard, Movies, Cinemas/Halls/Seats, Showtimes, Food/Vouchers, Orders, Users*

</details>

<details>
<summary>📁 <code>src/components/</code> — <em>Các thành phần giao diện tái sử dụng theo module</em></summary>

- [`src/components/admin/`](src/components/admin/) — *Layout và modal portal dùng chung cho khu vực quản trị*
- [`src/components/auth/`](src/components/auth/) — *`AuthInitializer`, `ProtectedRoute`, `RoleRoute` bảo vệ phân quyền route*
- [`src/components/booking/`](src/components/booking/) — *Màn chiếu, sơ đồ ghế, stepper đặt vé và gợi ý Smart Seat*
- [`src/components/detail/`](src/components/detail/) — *Các khối chi tiết phim, diễn viên, trailer và chọn suất chiếu*
- [`src/components/discovery/`](src/components/discovery/) — *Bộ lọc, thẻ phim và lưới danh mục khám phá*
- [`src/components/effects/`](src/components/effects/) — *Các hiệu ứng nền và chuyển cảnh*
- [`src/components/hero/`](src/components/hero/) — *Hero carousel trên trang chủ*
- [`src/components/layout/`](src/components/layout/) — *Navbar (kèm bộ chọn rạp, tìm kiếm di động) và Footer*
- [`src/components/staff/`](src/components/staff/) — *Thành phần quét QR và hiển thị kết quả soát vé*
- [`src/components/tickets/`](src/components/tickets/) — *Thẻ vé QR và modal chi tiết vé*
- [`src/components/ui/`](src/components/ui/) — *Các UI primitives dùng chung*
- [`src/components/CineGoLogo.tsx`](src/components/CineGoLogo.tsx) — *Logo thương hiệu CineGo*

</details>

<details>
<summary>📁 <code>src/api/</code> — <em>Tầng giao tiếp REST API với FastAPI Backend qua Axios</em></summary>

- [`src/api/client.ts`](src/api/client.ts) — *Axios instance, gắn Bearer token đồng bộ và chuẩn hóa lỗi FastAPI*
- [`src/api/auth.ts`](src/api/auth.ts) — *Đăng ký, đăng nhập, đăng xuất, `/me` và khôi phục mật khẩu*
- [`src/api/catalog.ts`](src/api/catalog.ts) — *Danh mục phim, rạp, suất chiếu, đồ ăn và voucher công khai*
- [`src/api/booking.ts`](src/api/booking.ts) — *Sơ đồ ghế, giữ/nhả ghế, Smart Seat và vé kết nối WebSocket*
- [`src/api/orders.ts`](src/api/orders.ts) — *Xem trước voucher, tạo/hủy/tra cứu đơn và thanh toán giả lập*
- [`src/api/tickets.ts`](src/api/tickets.ts) — *Danh sách và chi tiết vé QR của khách hàng*
- [`src/api/staff.ts`](src/api/staff.ts) — *API soát vé và danh sách suất chiếu nhân viên*
- [`src/api/admin.ts`](src/api/admin.ts) — *Toàn bộ API CRUD và thống kê dashboard quản trị*

</details>

<details>
<summary>📁 <code>src/store/</code>, <code>src/hooks/</code> &amp; <code>src/types/</code> — <em>State toàn cục, custom hooks và kiểu TypeScript</em></summary>

- [`src/store/authStore.ts`](src/store/authStore.ts) — *Trạng thái đăng nhập, đồng bộ phiên đa tab và hết hạn token*
- [`src/store/bookingStore.ts`](src/store/bookingStore.ts) — *Trạng thái ghế đang chọn, lệnh giữ ghế và giỏ bắp nước*
- [`src/store/cinemaStore.ts`](src/store/cinemaStore.ts) — *Rạp đang chọn trên navbar (lưu trên trình duyệt)*
- [`src/hooks/useMovies.ts`](src/hooks/useMovies.ts) &amp; [`src/hooks/useCatalogFilters.ts`](src/hooks/useCatalogFilters.ts) — *Hooks tải danh sách phim và quản lý bộ lọc*
- [`src/types/auth.ts`](src/types/auth.ts) &amp; [`src/types/movie.ts`](src/types/movie.ts) — *Định nghĩa kiểu dữ liệu xác thực, phim, rạp và đặt vé*

</details>

<details>
<summary>📁 <code>src/utils/</code> &amp; <code>src/data/</code> — <em>Tiện ích dùng chung và dữ liệu mẫu</em></summary>

- [`src/utils/errors.ts`](src/utils/errors.ts) — *Hàm `extractApiErrorMessage` xử lý an toàn mảng lỗi HTTP 422 từ FastAPI*
- [`src/utils/customerCache.ts`](src/utils/customerCache.ts) — *Cô lập cache React Query theo từng tài khoản*
- [`src/utils/formatters.ts`](src/utils/formatters.ts) — *Định dạng tiền tệ VND và ngày giờ Việt Nam*
- [`src/utils/orders.ts`](src/utils/orders.ts) &amp; [`src/utils/showtimes.ts`](src/utils/showtimes.ts) — *Tiện ích chuẩn hóa dữ liệu đơn hàng và suất chiếu*
- [`src/utils/tickets.ts`](src/utils/tickets.ts) &amp; [`src/utils/ticketImage.ts`](src/utils/ticketImage.ts) — *Trạng thái vé tiếng Việt và xuất hình ảnh vé*
- [`src/utils/tmdbImage.ts`](src/utils/tmdbImage.ts) — *Xử lý đường dẫn ảnh poster/backdrop từ TMDB*
- [`src/data/mockMovies.ts`](src/data/mockMovies.ts) — *Dữ liệu phim mẫu nội bộ khi bật `VITE_USE_MOCK=true`*

</details>

<details>
<summary>📁 <em>Cấu hình dự án (<code>frontend/</code>)</em></summary>

- [`index.html`](index.html) — *HTML gốc gắn root React và metadata trang*
- [`package.json`](package.json) — *Khai báo thư viện npm và các scripts (`dev`, `build`, `test`, `preview`)*
- [`vite.config.ts`](vite.config.ts) — *Cấu hình Vite bundler và môi trường kiểm thử Vitest*
- [`tailwind.config.js`](tailwind.config.js) — *Design tokens, màu sắc cinematic dark theme và font chữ*
- [`tsconfig.json`](tsconfig.json) — *Cấu hình trình biên dịch TypeScript*
- [`vercel.json`](vercel.json) — *Cấu hình rewrite mọi route SPA về `/index.html` khi triển khai trên Vercel*
- [`.env.example`](.env.example) — *Mẫu biến môi trường frontend*

</details>

---

## Toàn bộ Luồng Trải nghiệm & Danh sách Route

### Luồng đặt vé khách hàng (User Journey)

1. **Trang chủ (`/`):** Hero banner động, nút xem trailer và đặt vé nhanh; tìm kiếm, lọc thể loại/ngôn ngữ, sắp xếp và tải thêm phim; chuyển tab Đang chiếu / Sắp chiếu kèm bộ đếm; bộ chọn rạp trên navbar đồng bộ với lịch chiếu.
2. **Chi tiết phim (`/movies/:id`):** Hiển thị đạo diễn, diễn viên, thời lượng, phân loại độ tuổi, ngôn ngữ; xem trailer modal 16:9; tra cứu lịch chiếu theo ngày và cụm rạp.
3. **Chọn suất chiếu:** Dùng chung bộ chọn rạp trên navbar, chọn khung giờ chiếu và nhấn **"Đặt vé"**.
4. **Đăng nhập (`/login`):** Nếu chưa đăng nhập, tự động điều hướng về `/login?redirect=...` và quay lại đúng bước đặt chỗ sau khi đăng nhập thành công.
5. **Chọn ghế &amp; Giữ ghế (`/showtimes/:showtimeId/seats`):** Sơ đồ ghế tương tác cập nhật thời gian thực qua WebSocket, hỗ trợ gợi ý **Smart Seat**; nhấn **"Tiếp tục"** để giữ ghế nguyên tử trong 5 phút (`POST /showtimes/:id/seat-holds`).
6. **Xác nhận đơn &amp; Thanh toán (`/checkout`):** Đồng hồ đếm ngược giữ ghế, chọn bắp nước/combo, áp dụng voucher và phương thức thanh toán giả lập (`mock_card`, `mock_wallet`, `mock_cash`). Tạo đơn (`POST /orders`) rồi thanh toán (`POST /orders/:id/payments`) kèm `idempotency_key`; thanh toán lỗi có thể thử lại ngay trên cùng đơn.
7. **Nhận vé QR điện tử (`/tickets`):** Hiển thị đầy đủ 9 trường `TicketOut`, giờ Việt Nam (`DD/MM/YYYY HH:mm`), badge trạng thái tiếng Việt (**Đã phát hành**, **Đã check-in**, **Hết hạn**, **Đã hủy**); mở thẳng vé QR từ đơn hàng qua router state (không đưa mã vé vào URL), hỗ trợ phân trang `Tải thêm` và modal QR khổ lớn.

### Bảng tổng hợp toàn bộ Route (22 route + `404`)

| Route | Vai trò | Mô tả |
| :--- | :--- | :--- |
| `/` | Khách | Trang chủ khám phá phim |
| `/movies/:id` | Khách | Chi tiết phim và chọn suất chiếu |
| `/cinemas` | Khách | Danh sách cụm rạp |
| `/offers` | Khách | Danh sách voucher đang áp dụng |
| `/login`, `/register` | Khách | Đăng nhập và đăng ký tài khoản khách hàng |
| `/forgot-password`, `/reset-password` | Khách | Yêu cầu và đặt lại mật khẩu (trả `demo_token` khi chưa cấu hình SMTP ngoài production) |
| `/profile` | Khách hàng | Chỉnh sửa thông tin cá nhân, đổi mật khẩu, lịch sử đơn cơ bản |
| `/showtimes/:showtimeId/seats` | Khách hàng | Sơ đồ ghế trực tiếp (WebSocket) &amp; Smart Seat |
| `/checkout` | Khách hàng | Xác nhận đơn hàng, bắp nước, voucher &amp; thanh toán giả lập |
| `/orders`, `/orders/:orderId` | Khách hàng | Lịch sử đơn (lọc, phân trang) và chi tiết đơn (thanh toán lại, hủy 2 bước, mở thẳng vé QR) |
| `/tickets` | Khách hàng | Danh sách vé QR điện tử và modal chi tiết |
| `/staff/check-in` | Staff, Admin | Soát vé bằng camera QR hoặc nhập mã vé |
| `/admin` | Admin | Dashboard doanh thu, tỷ lệ lấp đầy, phim bán chạy |
| `/admin/movies` | Admin | Quản lý danh mục phim |
| `/admin/cinemas` | Admin | Quản lý rạp, phòng chiếu &amp; trình chỉnh sửa sơ đồ ghế |
| `/admin/showtimes` | Admin | Quản lý lịch chiếu |
| `/admin/food` | Admin | Quản lý đồ ăn/combo và mã giảm giá (voucher) |
| `/admin/orders` | Admin | Tra cứu và hủy đơn hàng chưa thanh toán |
| `/admin/users` | Admin | Quản lý người dùng, phân quyền và khóa tài khoản |
| `*` | Tất cả | Trang `404 Not Found` |

---

## Khả năng Tương thích Di động (Mobile 375px)

Giao diện được tối ưu đầy đủ cho màn hình nhỏ từ **375px**:

- **Navbar:** Menu trượt mượt mà, thanh tìm kiếm dạng mở rộng (`collapsible search sheet`).
- **Sơ đồ ghế:** Vùng cuộn ngang mượt (`overflow-x-auto no-scrollbar`), thanh tổng tiền và nút tiếp tục ghim cố định ở đáy màn hình.
- **Trang thanh toán:** Danh mục bắp nước và phương thức thanh toán tự động chuyển bố cục 1 cột.
- **Trang vé &amp; Modal QR:** Khung mã QR tự co giãn phù hợp với tỷ lệ màn hình điện thoại.

---

## Hướng dẫn cài đặt

> [!IMPORTANT]
> Hãy đảm bảo **Backend FastAPI** đang chạy (xem [`../backend/README.md`](../backend/README.md)) để sử dụng trọn vẹn các luồng đăng nhập, đặt vé, giữ ghế WebSocket, vé QR, soát vé và quản trị. Khi bật `VITE_USE_MOCK=true`, chỉ phần danh mục phim dùng dữ liệu mẫu nội bộ.

### Yêu cầu

<img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
<img src="https://img.shields.io/badge/React-18.3-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
<img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white" />
<img src="https://img.shields.io/badge/Vite-6-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" />

### Các bước cài đặt & Khởi chạy

```powershell
# 1. Di chuyển vào thư mục frontend và cài đặt dependencies
cd frontend
npm install

# 2. Tạo file môi trường từ mẫu có sẵn
Copy-Item .env.example .env         # Linux/macOS: cp .env.example .env

# 3. Khởi động môi trường phát triển (mặc định http://localhost:3000)
npm run dev

# 4. Kiểm tra kiểu TypeScript & build production (tạo thư mục dist/)
npm run build

# 5. Chạy bộ kiểm thử tự động (Vitest)
npm test
```

### Cấu hình `.env`

Sao chép từ [`.env.example`](.env.example) tại thư mục `frontend/`:

```dotenv
VITE_API_URL=http://localhost:8000/api/v1
VITE_SOCKET_URL=http://localhost:8000
VITE_USE_MOCK=false
```

| Biến | Mặc định | Mô tả |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:8000/api/v1` | Đường dẫn gốc của FastAPI backend |
| `VITE_SOCKET_URL` | `http://localhost:8000` | Địa chỉ máy chủ WebSocket cho sơ đồ ghế thời gian thực |
| `VITE_USE_MOCK` | `false` | `false`: kết nối backend thật; `true`: chỉ phần danh mục phim dùng dữ liệu mẫu nội bộ |

---

## Triển khai (Vercel)

Ứng dụng được triển khai trực tuyến trên **Vercel** tại **[https://cinegosmartcinema.vercel.app/](https://cinegosmartcinema.vercel.app/)**:

| Hạng mục | Cấu hình |
| :--- | :--- |
| **Live URL** | [https://cinegosmartcinema.vercel.app/](https://cinegosmartcinema.vercel.app/) |
| **Root Directory** | `frontend` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **SPA Fallback** | [`vercel.json`](vercel.json) (`rewrites` mọi route về `/index.html`) |
| **Environment Variables** | `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_USE_MOCK=false` |

---

## Danh sách Tài khoản Demo

Khi đã chạy script seed dữ liệu demo ở backend (`python -m app.seed_demo`), bạn có thể đăng nhập tại `/login` bằng các tài khoản sau (mật khẩu chung: **`Password123`**):

| Email | Mật khẩu | Vai trò | Ghi chú |
| :--- | :--- | :--- | :--- |
| `customer1@cinego.vn` | `Password123` | `customer` | Khách hàng mới (Nguyễn Văn An), đặt vé từ đầu |
| `customer2@cinego.vn` | `Password123` | `customer` | Khách hàng thông thường (Trần Thị Bình) |
| `customer3@cinego.vn` | `Password123` | `customer` | **Đã có sẵn đơn đã thanh toán &amp; 2 vé QR** (Lê Hoàng Nam) |
| `staff@cinego.vn` | `Password123` | `staff` | Nhân viên rạp soát vé / check-in QR |
| `admin@cinego.vn` | `Password123` | `admin` | Quản trị viên toàn hệ thống |

> [!TIP]
> Dùng tài khoản `customer3@cinego.vn` để kiểm tra ngay mục **Vé của tôi (`/tickets`)**, hoặc đăng nhập `staff@cinego.vn` để thử luồng soát vé QR tại **`/staff/check-in`**.

---

<div align="center">

<img src="https://img.shields.io/badge/Team%2006-NMCNPM-1a1a2e?style=for-the-badge" />
<img src="https://img.shields.io/badge/CineGo-Frontend%20SPA-61DAFB?style=for-the-badge&logo=react&logoColor=black" />

</div>
