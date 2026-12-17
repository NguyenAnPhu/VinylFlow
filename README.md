# VinylFlow — Trình phát nhạc đĩa than tối giản

Ứng dụng web phát nhạc tập trung vào **thao tác đơn giản** và **trải nghiệm thị giác cuốn hút** với máy phát đĩa than xoay, cần kim chuyển động, sóng nhạc thời gian thực và khả năng quản lý album linh hoạt.

## Tính năng hiện tại

### Nguồn nhạc, Kiểm tra liên kết & Lưu trữ
* **Dán link nhạc thông minh:**
  * **SoundCloud:** Kiểm tra hợp lệ qua oEmbed và phát qua trình điều khiển ẩn (`SC.Widget` API) đồng bộ trực tiếp với thanh phát nhạc cá nhân (hiển thị thời lượng, tua thời gian, chỉnh âm lượng, tự chuyển bài).
  * **YouTube:** Kiểm tra qua oEmbed và phát qua trình nhúng.
  * **URL audio trực tiếp** (`.mp3`, `.wav`, `.ogg`, `.m4a`, `.flac`, `.aac`, `.webm`): Tự động kiểm tra định dạng và tải tệp về lưu cục bộ qua `/api/download-audio` để phát ngoại tuyến, dùng được EQ và sóng nhạc.
  * **Chặn link không phát trực tiếp được:** Tự động phát hiện và báo lỗi ngay khi thêm các nền tảng chặn DRM/CORS hoặc không hỗ trợ phát trực tiếp (Zing MP3, NhacCuaTui, Spotify, Apple Music, TikTok/Facebook/Instagram, link trang cá nhân, hoặc trang web không phải tệp âm thanh).
* **Tải nhạc từ máy tính:** Hỗ trợ chọn nhiều file hoặc kéo thả trực tiếp từ máy tính vào danh sách; tự động đọc ID3v2 tags (`TIT2`, `TPE1`, ảnh bìa `APIC`).
* **Lưu trữ cục bộ bền vững:** Bài hát, tệp âm thanh tải lên và album được lưu bằng **IndexedDB** kết hợp **localStorage**.
* **Nhạc mẫu thử nghiệm:** Nút **Tạo 2 bài nhạc mẫu** kèm ảnh bìa và lời `.lrc` đồng bộ để trải nghiệm ngay.

### Quản lý Album & Danh sách phát
* **Album nhạc:** Tạo mới, đổi tên, xóa album (kèm nút **Hoàn tác / Undo**).
* **Ảnh bìa Album ghép 2×2 tự động:** Tự động ghép tối đa 4 ảnh bìa đầu tiên trong album thành lưới 2×2.
* **Thêm nhạc vào Album (`+ Thêm nhạc`):** Chọn nhiều bài từ thư viện có sẵn hoặc thêm bài mới (dán link / tải file) trực tiếp vào album.
* **Thao tác 1 chạm & Chọn xóa:** Click **1 lần** trực tiếp vào tên hoặc ảnh bìa bài hát để phát/tạm dừng ngay; khi cần xóa nhiều bài, bấm **Chọn xóa** để bật checkbox chọn lẻ hoặc **Chọn tất cả**.
* **Kéo thả có vạch chèn tạm:** Kéo thả sắp xếp thứ tự bài hát trong khung danh sách hoặc thả sang album khác ở thanh bên trái, hiển thị vạch chèn tạm thời tại vị trí đích.
* **Danh sách thông minh:**
  * **Yêu thích (Favorites):** Thả tim hoặc kéo bài hát vào mục Yêu thích.
  * **Nghe gần đây (Recently Played):** Tự động lưu tối đa 30 bài đã phát thành công gần nhất.

### Máy phát đĩa xoay, Lời bài hát & Trải nghiệm nghe
* **Đĩa than & Cần kim (Turntable):** Đĩa vinyl xoay mượt khi phát, cần kim tự hạ xuống rãnh đĩa khi Play và nhấc lên khi Pause; ánh sáng nền **Dynamic Ambient Glow** đổi màu theo ảnh bìa.
* **Audio Visualizer & EQ:** Sóng nhạc thời gian thực qua Web Audio API (`AnalyserNode`) và 4 chế độ EQ (**Mặc định**, **Bass Boost**, **Vocal**, **Lo-Fi**).
* **Hàng đợi phát (Queue):** Thêm bài vào hàng đợi, nút **Đưa lên trên (`↑`)** và kéo thả đổi thứ tự phát trực tiếp trong tab Hàng đợi.
* **Lời bài hát (`.lrc`) & Tìm lời tự động:**
  * Chạy chữ đồng bộ theo thời gian phát, bấm vào từng câu để tua tới đúng đoạn đó, kèm thanh **Tiến trình lời nhạc**.
  * Tự động tìm lời qua **LRCLIB**; nếu cấu hình thêm `GEMINI_API_KEY`, **Gemini AI** (`gemini-2.5-flash`) sẽ hỗ trợ chuẩn hóa tên bài/nghệ sĩ và tìm lời dự phòng.
* **Điều khiển đầy đủ:** Play/Pause, Next/Prev, tua thời gian, âm lượng/Mute, **Shuffle**, **Repeat (Off/All/One)**, **Crossfade**, **Hẹn giờ tắt nhạc (Sleep Timer)**, **Media Session API**, và chế độ toàn màn hình **Zen Mode**.

### Phím tắt
* `Space`: Phát / Tạm dừng
* `←` / `→`: Tua lùi / tới 5 giây
* `↑` / `↓`: Tăng / Giảm âm lượng
* `M`: Tắt / Bật tiếng
* `Esc`: Thoát Zen Mode

---

## Công nghệ sử dụng
* **Framework:** Next.js 16 (App Router, Turbopack, React Compiler) & React 19
* **Ngôn ngữ:** TypeScript & CSS Modules
* **Trình duyệt API:** Web Audio API, IndexedDB, HTML5 Drag & Drop, Media Session API, SoundCloud Widget API

## Cấu trúc thư mục chính
* `src/app/` — Trang chính (`page.tsx`), layout (`layout.tsx`), styles toàn cục (`globals.css`), favicon (`icon.svg`), và các API routes:
  * `api/resolve-link/route.ts` — Kiểm tra nền tảng, xác minh oEmbed/audio và trích xuất metadata.
  * `api/download-audio/route.ts` — Tải tệp âm thanh từ URL trực tiếp về trình duyệt.
  * `api/lyrics/route.ts` — Tìm lời `.lrc` qua LRCLIB và Gemini AI.
* `src/components/` — `ClientWorkspace.tsx`, `MusicWorkspace.tsx`, `Turntable.tsx`, `Visualizer.tsx`, `AlbumCover.tsx`, `LyricsPanel.tsx`, `EmbedPlayer.tsx`, `AddToAlbumModal.tsx`, `TrackEditorModal.tsx`, `Icons.tsx`.
* `src/hooks/` — `useAudioPlayer.ts` (Web Audio, EQ, Sleep Timer, Media Session) và `useSoundCloudWidget.ts` (điều khiển SoundCloud ẩn).
* `src/lib/` — `db.ts` (IndexedDB/localStorage), `metadata.ts` (ID3v2/LRC/màu chủ đạo), `demoAudio.ts` (tạo nhạc mẫu).

---

## Cài đặt & Chạy dự án

```bash
# Cài đặt dependencies
npm install

# (Tùy chọn) Tạo tệp .env hoặc .env.local nếu muốn dùng Gemini AI chuẩn hóa tên bài & tìm lời dự phòng:
# GEMINI_API_KEY=your_gemini_api_key_here

# Chạy môi trường phát triển
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

```bash
# Kiểm tra lint
npm run lint

# Tạo bản dựng production
npm run build
npm run start
```
