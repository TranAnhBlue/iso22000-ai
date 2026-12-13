# TÀI LIỆU HƯỚNG DẪN SỬ DỤNG HỆ THỐNG WCERT FSMS (ISO 22000:2018)
**Phiên bản:** Giai đoạn 1 — Bản Web hoàn chỉnh + Trợ lý AI (`AG-13 & AG-14` Gemini Vector RAG)  
**Cập nhật:** 13/12/2026  
**Đối tượng áp dụng:** Sở KH&CN, Ban Quản trị Nền tảng, Ban Giám đốc, Đội ATTP, QA/QC, Vận hành, Đánh giá viên nội bộ và Phụ trách Đào tạo tại 4 Doanh nghiệp thí điểm An Giang.

---

## PHẦN 1. TỔNG QUAN VAI TRÒ & MA TRẬN PHÂN QUYỀN (RBAC)

Hệ thống phân tách chặt chẽ dữ liệu theo từng doanh nghiệp (`tenant_id`). Người dùng thuộc doanh nghiệp nào chỉ xem và thao tác trên dữ liệu của doanh nghiệp đó; riêng **Quản trị nền tảng (`platform_admin`)** xem được bảng thống kê tổng hợp của tất cả doanh nghiệp và đi vào từng doanh nghiệp để hỗ trợ cấu hình.

### 1.1. Danh sách 8 vai trò nghiệp vụ + trạng thái chờ phân quyền
| Mã vai trò | Tên hiển thị | Phạm vi dữ liệu | Trách nhiệm chính |
|---|---|---|---|
| `platform_admin` | **Quản trị nền tảng (Admin Tổng)** | Toàn hệ thống (tất cả DN) | Khởi tạo DN mới, cấp Admin DN, xem thống kê toàn hệ thống, hỗ trợ thao tác mọi phân hệ của từng DN. |
| `tenant_admin` | **Quản trị doanh nghiệp / IT** | Trong 1 DN | Quản lý tài khoản nhân sự, phòng ban, phân quyền vai trò trong DN, cấu hình nguồn kết nối API/Cảm biến (`AG-04`). |
| `management` | **Ban Giám đốc / Người ký** | Trong 1 DN | Xem Dashboard & Báo cáo thí điểm, ban hành SOP, phê duyệt CAPA, chủ trì Xem xét của Lãnh đạo (`BM-MR-01`). |
| `qa_lead` | **Trưởng đội ATTP** | Trong 1 DN | Quản lý PRP, kế hoạch HACCP, lưu đồ & ngưỡng CCP/oPRP, soát xét SOP/CAPA, thẩm tra hiệu lực. |
| `qc` | **Cán bộ QA/QC** | Trong 1 DN | Soạn SOP/checklist/kế hoạch, kiểm tra hiện trường, đối chiếu & xác nhận Số hóa Nhật ký Giấy, xử lý cảnh báo, lập NC/CAPA. |
| `operator` | **Người vận hành** | Trong 1 DN | Xem SOP hiệu lực, điền checklist PRP, ghi số đo CCP theo ca/mẻ (trực tuyến hoặc ngoại tuyến), báo sự cố NC. |
| `internal_auditor` | **Đánh giá viên nội bộ** | Trong 1 DN | Lập kế hoạch đánh giá nội bộ, ghi phát hiện đánh giá (Audit Findings) và chuyển thành NC. |
| `trainer` | **Phụ trách đào tạo** | Trong 1 DN | Quản lý khóa đào tạo ATTP, danh sách học viên, kết quả sát hạch và khai báo sức khỏe đầu ca. |
| `pending_assignment` | **Chờ phân công** | Không có quyền module | Tài khoản mới tự đăng ký chưa được Admin DN gán vai trò; hệ thống hiển thị màn hình chờ phân quyền. |

### 1.2. Ma trận phân quyền theo 9 phân hệ
*(Quy ước: **Edit** = Xem + Thêm/Sửa/Xóa/Duyệt; **View** = Chỉ xem; **None** = Ẩn khỏi menu & chặn truy cập)*

| Vai trò | `auth` | `organization` | `documents` | `forms` | `prp` | `haccp` | `capa` | `audits` | `dashboard` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `platform_admin` | Edit | Edit | Edit | Edit | Edit | Edit | Edit | Edit | Edit |
| `tenant_admin` | Edit | Edit | Edit | Edit | Edit | Edit | Edit | Edit | Edit |
| `management` | View | View | Edit | Edit | View | View | Edit | View | Edit |
| `qa_lead` | View | View | Edit | Edit | Edit | Edit | Edit | Edit | Edit |
| `qc` | View | View | Edit | Edit | Edit | Edit | Edit | View | View |
| `operator` | View | None | View | View | Edit | Edit | Edit | None | View |
| `internal_auditor` | View | View | View | View | View | View | Edit | Edit | View |
| `trainer` | View | None | View | View | None | None | None | Edit | View |
| `pending_assignment` | View | None | None | None | None | None | None | None | None |

---

## PHẦN 2. ĐỐI CHIẾU YÊU CẦU THUYẾT MINH (HIỆN TRẠNG WEB GIAI ĐOẠN 1)

### 2.1. Những yêu cầu Web hiện tại ĐÃ HOÀN THIỆN (Phi-AI)
| Mã | Nội dung yêu cầu trong Thuyết minh | Hiện trạng triển khai trên Web |
|---|---|---|
| **AG-01** | SaaS đa doanh nghiệp (multi-tenant), phân quyền theo vai trò | Hoàn chỉnh 2 tầng Admin (`platform_admin`, `tenant_admin`), cô lập dữ liệu theo `tenant_id` trên toàn bộ API & UI. |
| **AG-02** | Số hóa e-form đơn giản tại công đoạn, chống trùng | Hoàn chỉnh Form Builder động, gắn biểu mẫu trực tiếp vào từng công đoạn HACCP, hỗ trợ `Idempotency-Key` và tự động đồng bộ KPI/Cảnh báo. |
| **AG-03** *(luồng Web)* | Nhập & kiểm duyệt sổ nhật ký giấy trước khi ghi sổ CCP | Hoàn chỉnh màn hình **Số hóa Nhật ký Giấy** (`OcrPaperLogModal`) cho phép chụp/tải ảnh sổ giấy, nhập/kiểm tra lại số lô, giá trị đo, đơn vị và xác nhận vào `CCPMonitoringLog`. |
| **AG-04** | Kết nối API / Cảm biến / ERP lấy số đo tự động | Hoàn chỉnh tab **Kết nối API / Cảm biến** (`GET/POST/DELETE /api/v1/ingestion/connectors`) và endpoint đẩy số đo idempotent `POST /api/v1/ingestion/measurements`. |
| **AG-05** *(bản Web)* | Ghi phiếu khi mất mạng/mạng yếu, chụp ảnh hiện trường | Hoàn chỉnh **Offline Queue** tự lưu cục bộ khi mất mạng, badge trạng thái `Online/Offline` + Popover quản lý hàng đợi trên Header, và nâng cấp trường `PHOTO` chụp/nén ảnh trực tiếp trên trình duyệt. |
| **AG-06** | Bộ khung ISO 22000:2018 (Tài liệu, PRP, Lưu đồ 4 DN, CCP/oPRP, Đánh giá & Đào tạo) | Hoàn chỉnh đầy đủ 8 phân hệ, lưu đồ mẫu của 4 DN An Giang + Workflow Builder, chuyển đổi ngôn ngữ VN/EN 100%, in PDF hiển thị đúng tên pháp nhân từng doanh nghiệp. |
| **AG-07 & AG-08** | Chuẩn hóa dữ liệu (`PRODUCTION`/`SIMULATED`), đánh giá giới hạn hai phía & ngưỡng âm, tự lập NC | Hoàn chỉnh hàm quy đổi đơn vị (`°C/°F`, `g/kg`, `s/min`), sửa chuẩn công thức ngưỡng âm kho lạnh (ví dụ `-18 °C`), tự động sinh NC và giữ lô khi vượt giới hạn. |
| **AG-10** *(bản Web)* | Cảnh báo 3 cấp (Mức 1/2/3), ACK/Resolve, leo thang SLA & tái diễn | Hoàn chỉnh tab **Cảnh báo 3 Cấp** trong Dashboard với bộ lọc mức/trạng thái, nút ACK, Resolve, kiểm tra leo thang SLA, gửi lại Outbox và đăng ký kênh nhận thông báo. |
| **AG-11 & AG-12** | Số liệu Dashboard thực tế, phân tích cải tiến CAPA trước–sau & tái diễn | Thay toàn bộ chuỗi giả lập trên Dashboard bằng truy vấn CSDL thật theo `tenant_id`; bổ sung khối **So sánh NC 30 ngày Trước–Sau & Tín hiệu tái diễn** trên màn hình CAPA. |
| **AG-13 & AG-14** *(Hoàn chỉnh 100%)* | Trợ lý AI (Gemini + Vector RAG) tra cứu SOP hiệu lực & Nhật ký duyệt AI | Đã đồng bộ **DB → BE → FE**: tự động lập chỉ mục + **Vector Embedding (`text-embedding-004` + hybrid cosine)** trên `approved_document_chunks` khi duyệt/hủy tài liệu, hỗ trợ 5 chế độ nghiệp vụ, gắn nhãn `Gợi ý AI`, trích dẫn `doc_code vX.Y`, đủ 3 nút duyệt **Chấp nhận (`ACCEPT`) / Chỉnh sửa (`EDIT`) / Từ chối (`REJECT`)** và xem **Nhật ký tương tác (`GET /ai/suggestions`)**. |
| **AG-15** | Báo cáo thí điểm trước–sau & xuất PDF/Snapshot cho 4 DN | Hoàn chỉnh tab **Báo cáo Thí điểm** tính `digitization_rate`, `deviation_handling_reduction`, `early_warning_rate`, lưu Snapshot và In PDF. |

### 2.2. Những phần CHƯA LÀM (Để `Coming Soon` — triển khai ở Pha AI còn lại & Pha Mobile)
| Nhóm | Hạng mục | Trạng thái hiện tại |
|---|---|---|
| **Nhóm B — Pha AI** | **AG-03 (OCR tự động từ ảnh):** AI đọc trực tiếp chữ viết tay trên ảnh sổ giấy | **~40% (`Coming Soon` phần AI đọc ảnh):** Mới có khung tải ảnh & QC nhập/duyệt; chưa gắn engine Vision/PaddleOCR. |
| **Nhóm B — Pha AI** | **AG-09 (ML Dự báo xu hướng CCP):** Train `LightGBM`/`scikit-learn` dự báo vượt ngưỡng trước 15–60 phút | **~15% (`Coming Soon`):** Hiển thị `Coming Soon` ở tab Trợ lý AI HACCP; backend mới có baseline OLS `predict-replay`. |
| **Nhóm B — Pha AI** | **Tab phụ trợ AI HACCP & AI 5-Why** *(Trợ lý Chat `AG-13 & AG-14` đã hoàn chỉnh 100%)* | Chatbot `gemini-3.8-flash` + Vector RAG theo `tenant_id`, auto-index SOP, đủ 3 nút duyệt `ACCEPT/EDIT/REJECT` và xem nhật ký `AG-14` đã chạy thật; các tab phụ *AI HACCP* & *AI 5-Why* giữ `Coming Soon`. |
| **Nhóm C — Pha Mobile** | **AG-05 & AG-10 (App Mobile Native):** Nhận Push Notification nền (APNs/FCM) khi nhân sự tắt ứng dụng | Đang dùng bản Web Responsive + Offline Queue trên trình duyệt; app iOS/Android native làm sau. |
| **Nghiệm thu 4 DN** | **AG-16 & AG-17:** Vận hành thử 1–2 tháng dữ liệu thật, UAT 4 nhà máy, diễn tập sao lưu/phục hồi & bàn giao | Thực hiện sau khi hoàn thành bộ tài liệu User Guide & triển khai tại 4 DN. |

---

## PHẦN 3. TÀI KHOẢN & MẬT KHẨU TEST THEO TỪNG VAI TRÒ

> **Nguyên tắc bảo mật mật khẩu:** Mỗi doanh nghiệp và tài khoản quản trị nền tảng sử dụng **mật khẩu riêng biệt, tuyệt đối không trùng nhau**, đáp ứng chuẩn ISO 27000 / chính sách mật khẩu mạnh (tối thiểu 10 ký tự gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt).

### 3.1. Bộ tài khoản test đủ 8 vai trò (trên Platform & DN mẫu `DN-AG-01` / `DN-AG-02`)
| STT | Tên đăng nhập (`username`) | Mật khẩu | Vai trò (`role`) | Phạm vi DN |
|---:|---|---|---|---|
| 1 | `superadmin` | `Wcert@Platform26!` | `platform_admin` (Admin Tổng) | Toàn hệ thống |
| 2 | `admin_dn1` | `AnGiang01@2026!` | `tenant_admin` (Admin DN) | `DN-AG-01` |
| 3 | `giamdoc_dn1` | `AnGiang01@2026!` | `management` (Ban Giám đốc) | `DN-AG-01` |
| 4 | `qalead_dn1` | `AnGiang01@2026!` | `qa_lead` (Trưởng đội ATTP) | `DN-AG-01` |
| 5 | `qc_dn1` | `AnGiang01@2026!` | `qc` (Cán bộ QA/QC) | `DN-AG-01` |
| 6 | `operator_dn1` | `AnGiang01@2026!` | `operator` (Người vận hành) | `DN-AG-01` |
| 7 | `auditor_dn1` | `AnGiang01@2026!` | `internal_auditor` (Đánh giá viên NB) | `DN-AG-01` |
| 8 | `trainer_dn1` | `AnGiang01@2026!` | `trainer` (Phụ trách đào tạo) | `DN-AG-01` |
| 9 | `admin_dn2` | `AnGiang02#2026!` | `tenant_admin` (Admin DN 2 — kiểm thử cô lập dữ liệu) | `DN-AG-02` |

### 3.2. Tài khoản Admin của 4 Doanh nghiệp thí điểm An Giang (Mật khẩu riêng từng DN)
| STT | Mã DN | Tên Doanh nghiệp | Tài khoản Admin DN | Mật khẩu |
|---:|---|---|---|---|
| 1 | `DN-AG-YSBN` | Công ty TNHH Yến Sào Bảy Núi | `admin_ysbn` | `YenSao@BN2026#` |
| 2 | `DN-AG-NGOCTAM` | Công ty TNHH Sản xuất TM & DV Ngọc Tâm | `admin_ngoctam` | `NgocTam@AG2026$` |
| 3 | `DN-AG-THAITHUY` | Công ty TNHH Thủy sản Thái Thủy | `admin_thaithuy` | `ThaiThuy@FS2026%` |
| 4 | `DN-AG-THANHXUAN` | Công ty CP XNK & Vận tải Thanh Xuân | `admin_thanhxuan` | `ThanhXuan@2026&` |

---

## PHẦN 4. HƯỚNG DẪN SỬ DỤNG CHI TIẾT TỪNG MODULE

### 4.0. Thao tác chung trên toàn hệ thống (AppShell)
1. **Đăng nhập & Đăng ký mới:** Truy cập trang chủ `/`, nhập `username` và `password`. Khi tự đăng ký mới, người dùng chọn **Phòng ban**, **Doanh nghiệp trực thuộc** và nhập mật khẩu đạt đủ **5 điều kiện bảo mật** hiển thị trực tiếp trên form; tài khoản mới ở trạng thái `Chờ duyệt` cho đến khi Admin kích hoạt.
2. **Chọn Doanh nghiệp làm việc:**
   - **Tài khoản thuộc 1 DN:** Hệ thống tự gắn đúng tên DN trên thanh tiêu đề (Header).
   - **Admin Tổng (`superadmin`):** Khi vào từng phân hệ sẽ thấy bảng thống kê số liệu các doanh nghiệp; bấm **"Vào chỉnh sửa"** ở dòng doanh nghiệp nào để xem/sửa dữ liệu của doanh nghiệp đó (có thể bấm **"Quay lại bảng thống kê"** bất cứ lúc nào).
3. **Chuyển đổi ngôn ngữ (`VI / EN`) & Tự động dịch nội dung nhập:** Bấm nút **VI / EN** trên góc phải Header để chuyển toàn bộ giao diện (kể cả tên doanh nghiệp, phạm vi ISO, phòng ban, dữ liệu người dùng nhập mới) sang Tiếng Việt hoặc Tiếng Anh.
4. **Theo dõi kết nối & Đồng bộ Ngoại tuyến (`Online / Offline`):**
   - Khi mạng bình thường: Badge hiển thị **Online** màu xanh.
   - Khi mất mạng hoặc mạng chập chờn tại xưởng: Các phiếu Form Builder nộp lúc mất mạng sẽ tự lưu vào trình duyệt; badge chuyển sang **Offline (N)** hoặc **Chờ đồng bộ (N)**.
   - Bấm vào badge này để mở **Popover Hàng đợi Ngoại tuyến**, xem từng phiếu chờ/lỗi và bấm **Thử lại**, **Xóa**, hoặc **Đồng bộ tất cả** khi có mạng lại.
5. **Hướng dẫn nghiệp vụ nhanh:** Tại mỗi trang đều có nút **"Hướng Dẫn Nghiệp Vụ"** ở góc trên để mở tóm tắt quy trình ISO, biểu mẫu liên quan và lưu ý khi đánh giá (Audit Tips).
6. **Trợ lý AI WCERT (`AG-13 & AG-14` — Gemini + Vector RAG):** Bấm nút **Trợ lý AI** trên Header hoặc góc dưới phải để chọn 1 trong 5 chế độ nghiệp vụ, hỏi đáp theo SOP hiệu lực của đúng doanh nghiệp, xem trích dẫn `doc_code vX.Y`, bấm **Chấp nhận / Chỉnh sửa / Từ chối** và tra cứu **Nhật ký tương tác AI**.

---

### 4.1. Module 1 — Dashboard & Cảnh báo (`/dashboard`)
Dành cho **Admin Tổng** (xem tổng quan 4 thẻ KPI toàn nền tảng + bảng thống kê từng doanh nghiệp) và **Ban Giám đốc, Trưởng đội ATTP, QC** (xem chi tiết trong từng doanh nghiệp):
1. **Tab Tổng quan Điều hành & Ma trận ATTP:**
   - Xem 5 thẻ KPI chính (Chỉ số tuân thủ FSMS, Kiểm soát CCP, Hiệu lực CAPA, Vệ sinh PRP, Hồ sơ/Đánh giá) và biểu đồ Radar **7 trụ cột ISO 22000:2018**.
   - Xem danh sách cảnh báo nhanh bên phải; bấm vào nút cảnh báo để chuyển thẳng sang tab xử lý.
2. **Tab Mục tiêu Chất lượng & ATTP:**
   - Bấm **+ Lập Mục tiêu mới** để khai báo chỉ tiêu định lượng theo năm, phòng ban phụ trách và cập nhật tiến độ định kỳ.
3. **Tab Xem xét của Lãnh đạo:**
   - Bấm **+ Lập Biên bản Xem xét Lãnh đạo**, điền nội dung đầu vào (kết quả audit, phản hồi khách hàng, hiệu năng CCP/PRP) và quyết định đầu ra.
   - Bấm **In PDF** để xuất mẫu chuẩn `BM-MR-01` mang đúng tên pháp nhân doanh nghiệp đang chọn.
4. **Tab Cảnh báo 3 Cấp (`AG-10`):**
   - Lọc sự kiện theo **Mức độ** (`Mức 1 — Cảnh báo sớm`, `Mức 2 — Vượt ngưỡng CCP`, `Mức 3 — Khẩn cấp / Leo thang`) và **Trạng thái** (`OPEN`, `ACKED`, `RESOLVED`).
   - Bấm **Tiếp nhận (ACK)** để xác nhận người phụ trách đã nhận ca; sau khi xử lý xong nhập biện pháp khắc phục và bấm **Đóng xử lý**.
   - Bấm **Rà soát leo thang SLA** để hệ thống kiểm tra các sự kiện quá hạn hoặc tái diễn nâng lên Mức 3, và bấm **Gửi lại Outbox** để đẩy bản tin tới các Webhook đang hoạt động.
   - Bấm **Kênh nhận thông báo** (cả Admin và User đều tự đăng ký được) để thêm/xem/xóa Webhook hoặc Push Endpoint cho doanh nghiệp.
5. **Tab Báo cáo Thí điểm (`AG-15`):**
   - Chọn khoảng ngày **Baseline (Trước)** và **Pilot (Sau)**, chọn tập dữ liệu (`PRODUCTION` hoặc `ALL`), bấm **Tính toán KPI** để xem: Tỷ lệ số hóa hồ sơ, Mức giảm thời gian xử lý sai lệch CCP, Tỷ lệ cảnh báo sớm.
   - Bấm **Lưu Snapshot** để chốt số liệu lưu trữ hoặc **In PDF** để xuất báo cáo.

---

### 4.2. Module 2 — Tổ chức, Nhân sự & Đội ATTP (`/organization`)
1. **Tab Doanh nghiệp & Lĩnh vực Sản xuất (Chỉ Admin Tổng):**
   - Quản lý **Danh mục Lĩnh vực Sản xuất** (Thêm/Sửa/Xóa các ngành như Thủy sản, Lương thực, Rau củ quả, Thực phẩm ăn liền hoặc ngành mới không fix cứng).
   - Tạo mới doanh nghiệp gắn với lĩnh vực sản xuất, cập nhật phạm vi ISO, khóa/mở khóa và xem danh sách Admin đã gán ngay trong modal **Gán Admin DN**.
2. **Tab Nhân sự & Cơ cấu:**
   - Bảng hiển thị gọn các cột chính; bấm **icon Mắt (Xem chi tiết)** để mở modal xem đầy đủ thông tin tài khoản.
   - Admin Tổng / Admin DN tạo mới hoặc chỉnh sửa nhân sự, tích chọn **Phân hệ được phép sử dụng** (`allowed_modules`) theo gói phân hệ của từng tài khoản (mật khẩu phải đạt chuẩn ≥10 ký tự có hoa, thường, số, ký tự đặc biệt; có thể để trống để tự sinh mật khẩu tạm).
3. **Tab Đội ATTP & Truyền thông:** Lưu quyết định bổ nhiệm Đội trưởng/Đội phó/Thành viên Đội ATTP kèm chứng chỉ năng lực; ghi nhật ký trao đổi thông tin nội bộ & bên ngoài.
4. **Tab Bối cảnh & Rủi ro FSMS:** Khai báo các bên liên quan, yêu cầu luật định và chấm điểm rủi ro (`Xác suất × Mức độ`).
5. **Tab Kết nối API / Cảm biến (`Coming Soon`):** Tạm khóa giao diện cấu hình phần cứng SCADA/cảm biến cho đến khi doanh nghiệp triển khai kết nối thiết bị tại nhà máy.

---

### 4.3. Module 3 — Tài liệu & Hồ sơ (`/documents`)
Quản lý toàn bộ thông tin dạng văn bản theo quy trình **QT-KSTL & QT-KSHS** qua **6 tab hiển thị đầy đủ**:
1. **Tài liệu nội bộ:** Lọc theo cấp tài liệu (`Chính sách`, `Sổ tay`, `SOP`, `WI`, `Biểu mẫu`, `Hồ sơ`). Tạo tài liệu mới, soạn nội dung hoặc tải tệp đính kèm, trình duyệt và chuyển trạng thái sang **Hiệu lực (`EFFECTIVE`)** (hệ thống tự thu hồi phiên bản cũ).
2. **Yêu cầu xem xét (`BM01-KSTL`):** Tạo phiếu đề nghị soạn mới / sửa đổi / hủy bỏ tài liệu và in phiếu `BM01-KSTL`.
3. **Sổ phân phối (`BM02-KSTL`):** Ghi nhận nơi nhận bản cứng/bản mềm và trạng thái xác nhận đã tiếp nhận.
4. **Tài liệu bên ngoài (`BM04-KSTL`):** Theo dõi TCVN, QCVN, thông tư, tiêu chuẩn ISO áp dụng và in danh mục.
5. **Soát xét định kỳ (`BM05-KSTL`):** Theo dõi chu kỳ soát xét 3 năm, cảnh báo tài liệu sắp đến hạn hoặc quá hạn soát xét.
6. **Lưu trữ & Tiêu hủy (`BM01-KSHS`):** Quản lý thời hạn lưu hồ sơ và biên bản tiêu hủy khi hết hạn.
*(Lưu ý: Mọi bản in PDF từ phân hệ này đều tự động lấy đúng tên pháp nhân và mã doanh nghiệp đang chọn).*

---

### 4.4. Module 4 — Biểu mẫu Động (`/forms` & tích hợp trong từng phân hệ)
1. **Quản lý danh mục biểu mẫu theo nhóm:** Xem danh sách biểu mẫu được phân loại theo từng phân hệ (`documents`, `prp`, `haccp`, `capa`, `audits`).
2. **Tạo / Chỉnh sửa / Nhân bản mẫu (Form Builder):**
   - Dùng **Form Builder Editor** để kéo/thêm các trường dữ liệu: Chữ ngắn, Số (có ngưỡng Min/Max), Ngày/Giờ, Chọn danh sách, Bảng dữ liệu (`TABLE`), Ma trận kiểm tra theo ngày (`DAILY_MATRIX`), Chữ ký điện tử (`SIGNATURE`), và **Chụp ảnh hiện trường (`PHOTO`)**.
3. **Điền & Nộp phiếu:**
   - Bấm **Điền phiếu** để nhập trực tiếp. Nếu có trường `PHOTO`, bấm **Chụp / Chọn ảnh** để chụp từ camera điện thoại hoặc tải ảnh (hệ thống tự nén ảnh gọn nhẹ).
   - Có thể xuất/in bản PDF chuẩn cho từng phiếu đã nộp.

---

### 4.5. Module 5 — PRP / GMP / SSOP (`/prp`)
1. **Chương trình Tiên quyết:** Quản lý danh mục GMP, SSOP (vệ sinh bề mặt, vệ sinh cá nhân, kiểm soát côn trùng, nguồn nước, hóa chất...).
2. **Checklist & Nhật ký ca trực:** Vận hành viên / QC chọn ca trực, tích kiểm tra từng hạng mục (Đạt / Không đạt), ghi chú lỗi và hình ảnh; hệ thống tự tính tỷ lệ tuân thủ PRP đẩy lên Dashboard.
3. **Biểu mẫu PRP đi kèm:** Điền nhanh các biểu mẫu `BM-04` đến `BM-10` ngay bên dưới phân hệ.

---

### 4.6. Module 6 — HACCP & Giám sát CCP (`/haccp`)
Đây là phân hệ trọng tâm của nhà máy:
1. **Thư viện Lưu đồ (Workflow Builder):** Chọn mẫu lưu đồ có sẵn của 4 DN An Giang hoặc tự thiết kế sơ đồ công đoạn tuần tự và lưu làm mẫu dùng lại.
2. **Kế hoạch HACCP & Lưu đồ Công đoạn:**
   - Xem sơ đồ từng bước công đoạn sản xuất.
   - Tại mỗi công đoạn có nút gắn và **điền nhanh Biểu mẫu công đoạn** song song để công nhân thao tác không phải chuyển trang.
3. **Phân tích Mối nguy (Q1–Q4):** Khai báo mối nguy Sinh học, Hóa học, Vật lý, Dị nguyên và trả lời 4 câu hỏi cây quyết định để phân loại `PRP / oPRP / CCP`.
4. **Kế hoạch Kiểm soát CCP & oPRP:** Cấu hình giới hạn tới hạn (`min_val`, `max_val`, `warning_min`, `warning_max`, đơn vị — hỗ trợ đầy đủ ngưỡng âm kho lạnh như `-18 °C`), tần suất và hành động khắc phục.
5. **Giám sát Vận hành & Số hóa Nhật ký Giấy (`AG-03`):**
   - Bấm **Ghi Nhận Đo Đạc CCP** để nhập số đo theo lô/mẻ. Nếu vượt giới hạn tới hạn, hệ thống tự đánh dấu `CRITICAL`, phát cảnh báo và tạo phiếu NC/giữ lô.
   - Bấm **Số hóa Nhật ký Giấy** (`OcrPaperLogModal`) để chụp/tải ảnh sổ ghi tay, kiểm tra lại Số lô / Giá trị đo / Đơn vị và bấm **Xác nhận & Ghi sổ CCP**.
6. **Tab Trợ lý AI HACCP:** Hiện ở trạng thái **Coming Soon (Pha AI)**.

---

### 4.7. Module 7 — Sự không phù hợp & Hành động Khắc phục (`/capa`)
1. **Tab Sự không phù hợp (NC):** Xem danh sách NC (tự sinh từ CCP/Audit hoặc tạo thủ công), ghi nhận hành động ngăn chặn tức thì và cô lập lô hàng liên quan.
2. **Tab Kế hoạch CAPA:** Lập phiếu CAPA gắn với NC, điền phân tích nguyên nhân gốc rễ **5-Why / Fishbone** thủ công, phân công người thực hiện và thời hạn hoàn thành.
3. **Tab Thẩm tra Hiệu lực & Phân tích Trước–Sau (`AG-12`):**
   - Xem 3 thẻ tổng hợp: **So sánh NC 30 ngày Trước–Sau**, **Tín hiệu tái diễn theo nguồn** (cảnh báo khi nguồn có `≥ 2` sự cố), và **Số CAPA chưa đạt hiệu lực**.
   - QA Lead / Ban Giám đốc đánh giá kết quả thẩm tra (`EFFECTIVE` / `INEFFECTIVE`) để đóng hồ sơ CAPA hoặc mở lại xử lý.
4. **Tab AI 5-Why & Fishbone Studio:** Hiện ở trạng thái **Coming Soon (Pha AI)**.

---

### 4.8. Module 8 — Đánh giá Nội bộ & Đào tạo (`/audits`)
1. **Tab Đánh giá Nội bộ:** Lập lịch đánh giá hàng năm, phân công Trưởng đoàn & Đánh giá viên (độc lập với bộ phận được đánh giá), chấm checklist và chuyển các phát hiện `NC` sang module CAPA.
2. **Tab Đào tạo ATTP:** Quản lý kế hoạch đào tạo, danh sách học viên tham gia và kết quả sát hạch (`PASSED` / `FAILED`).
3. **Tab Khai báo Sức khỏe Đầu ca:** Ghi nhận tình trạng sức khỏe công nhân trước khi vào ca sản xuất (`CLEARED` / `SUSPENDED`).

---

## PHẦN 5. KẾT QUẢ RÀ SOÁT HƯỚNG DẪN TRÊN WEB (`ModuleGuideModal.tsx`)

Đã rà soát và cập nhật lại nội dung hướng dẫn nghiệp vụ tích hợp ngay trong nút **"Hướng Dẫn Nghiệp Vụ"** tại [ModuleGuideModal.tsx](file:///Users/na/Documents/GitHub/iso22000-ai/frontend/src/components/ModuleGuideModal.tsx) để khớp 100% với các module hiện hành:
- **`dashboard`:** Đã bổ sung hướng dẫn sử dụng tab **Cảnh báo 3 Cấp** và **Báo cáo Thí điểm Trước–Sau**.
- **`organization`:** Đã bổ sung hướng dẫn **Quản trị Doanh nghiệp, Tài khoản RBAC** và **Kết nối API / Cảm biến (`AG-04`)**.
- **`documents`:** Đã cập nhật đủ **6 nhóm kiểm soát QT-KSTL/QT-KSHS**, in PDF theo pháp nhân từng DN và **Form Builder**.
- **`haccp`:** Đã bổ sung **Workflow Builder**, gắn **biểu mẫu từng công đoạn**, hỗ trợ **ngưỡng âm kho lạnh** và **Số hóa Nhật ký Giấy (`AG-03`)**.
- **`capa`:** Đã gỡ bỏ mô tả AI chạy giả, hướng dẫn thao tác **5-Why / Fishbone** thủ công và bổ sung **Theo dõi Trước–Sau & Tín hiệu tái diễn (`AG-12`)**.
