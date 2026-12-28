# Mèo Mây

Game phối hợp 2–8 người trên trình duyệt. Cài Node.js 18 trở lên và chạy từ thư mục chứa package.json.

```sh
npm ci
npm start
```

Mở http://localhost:3000 trong hai cửa sổ. Tạo phòng ở cửa sổ đầu, nhập mã ở cửa sổ còn lại. Chủ phòng nhấn **Bắt đầu chơi** khi mọi người đã vào. Có thể dùng một cửa sổ ẩn danh. Mỗi tab là một mèo riêng. Khi chuyển tab, mèo cũ tự nhả phím. Để thử với một bàn phím, lần lượt đặt từng mèo ở vị trí cần đứng rồi chuyển cửa sổ.

## Điều khiển

- A/D hoặc ←/→ để đi, đẩy bạn. W, ↑ hoặc Space để nhảy. R đưa cả phòng về đầu màn.
- Điện thoại có nút cảm ứng. Xoay ngang để nhìn rõ hơn. Mèo của bạn mang biển số nền đậm kèm mũi tên.
- Đưa mèo mang chìa đến cửa. Các mèo đã vào cửa sẽ nhường chỗ cho người tiếp theo.
- Màn 1. Một mèo đứng ngay dưới chìa, mèo kia nhảy lên đầu rồi nhảy tiếp qua bệ cỏ. Nhảy qua khe trước cửa.
- Màn 2. Hai mèo đứng cạnh nhau trên đĩa vàng một giây. Cầu khóa lại cho cả đội đi qua.
- Màn 3. Chờ mây đến gần bậc thấp rồi nhảy lên, đi theo mây đến bờ đối diện. Xếp chồng ở bậc cao nhất.
- Nếu rơi, cả đội chơi lại màn hiện tại. Sau màn 3, chủ phòng có thể đưa mọi người về sảnh.

## Mạng và vòng đời phòng

Server Express và Socket.IO dùng chung cổng (mặc định 3000, cấu hình qua PORT). Máy khác cùng Wi-Fi mở http://IP-LAN-của-máy-chủ:3000 nếu mạng và tường lửa cho phép. Trên Windows dùng ipconfig để xem IPv4. Để chơi qua Internet, triển khai trên máy chủ Node.js hỗ trợ WebSocket và HTTPS. Máy chủ lưu phòng trong RAM, chạy một tiến trình. Khởi động lại sẽ xóa các phòng. Không lưu tài khoản hoặc tiến độ.

Phòng chỉ nhận người mới ở sảnh. Khi một người rời trong lúc chơi, màn hiện tại được đặt lại. Nếu còn một người, phòng quay về sảnh để đợi bạn. Người kế tiếp trong danh sách thay chủ phòng khi chủ cũ rời. Phòng trống tự xóa.

## Phát triển

- server.js chạy mô phỏng 60 bước/giây, phát trạng thái 30 lần/giây. Client chỉ gửi phím và yêu cầu phòng. Số phiên của màn ngăn lệnh cũ tác động sau khi reset.
- public/game.js vẽ Canvas, nội suy hai trạng thái gần nhất và tổng hợp âm thanh bằng Web Audio. Không cần CDN.
- npm test kiểm tra hành trình hai người, va chạm, rơi, giới hạn phòng và reset qua WebSocket.
- npm run css biên dịch theme.css thành public/style.css sau khi đổi giao diện. CSS đã được biên dịch sẵn.

## GitHub Pages

Trong Settings → Pages, chọn Deploy from a branch → main → /docs → Save. Bản này chạy 2 người trên một máy. Dùng A, D, W cho mèo 1 và các mũi tên cho mèo 2. Trên điện thoại bấm ⇄ để đổi mèo. Dùng node pages.js để tạo lại docs/index.html sau khi sửa game.

## Chơi online

Dùng npm start như trên hoặc tạo Render Blueprint từ render.yaml và mở địa chỉ HTTPS do Render cấp. Dịch vụ Node.js phục vụ cả giao diện và Socket.IO cho 2–8 người. GitHub Pages chỉ phục vụ bản chơi cùng máy.
