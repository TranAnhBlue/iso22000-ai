export const documentsVi = {
  docs_ext: {
    meta_title: "Tài liệu & SOPs – WCERT ISO 22000",
    meta_description:
      "Quản lý hệ thống tài liệu ISO 22000:2018 5 cấp: Chính sách, Sổ tay, SOP, Hướng dẫn công việc và Biểu mẫu.",
    toast_attachment_error: "Không thể tải tệp đính kèm. Vui lòng kiểm tra quyền truy cập.",
    default_doc_title: "Tài liệu ISO 22000",
    toast_create_success: "Đã tạo tài liệu mới \"{{code}}\" thành công!",
    toast_save_error: "Không thể lưu thông tin tài liệu",
    toast_delete_success: "Đã xoá tài liệu [{{code}}] thành công!",
    toast_delete_error: "Không thể xoá tài liệu",
    toast_approve_success: "Đã phê duyệt hiệu lực cho tài liệu [{{code}}]!",
    toast_approve_error: "Không thể phê duyệt tài liệu",
    toast_sync_form_success:
      "Đã đồng bộ toàn bộ tài liệu (mã số, tiêu đề, phòng ban, toàn văn sạch) vào biểu mẫu!",
    toast_save_system_success:
      "Đã lưu toàn bộ thông tin và nội dung tài liệu thành công vào hệ thống!",
    toast_pdf_generating: "Đang tạo và tải tệp PDF...",
    toast_pdf_downloaded: "Đã tải xuống file {{filename}}!",
    toast_doc_downloaded: "Đã tải tệp tài liệu Word (.doc) thành công!",
    toast_cr_doc_not_found:
      "Không tìm thấy tài liệu gốc tương ứng với mã \"{{code}}\".",
    cr_related_fallback: "liên quan",

    wf_modal_title: "Quy Trình Soạn Thảo & Phê Duyệt Tài Liệu / SOP Đa Cấp",
    wf_modal_desc:
      "Quy trình chuẩn ISO 22000: Soạn thảo (DRAFT) -> Soát xét (UNDER_REVIEW) -> Phê duyệt ban hành độc lập (EFFECTIVE) -> Bản cũ chuyển SUPERSEDED.",
    wf_step_1: "1. Soạn thảo (DRAFT)",
    wf_step_2: "2. Soát xét QA (UNDER_REVIEW)",
    wf_step_3: "3. Ban hành độc lập (EFFECTIVE)",
    wf_step_4: "4. Bản cũ (SUPERSEDED)",

    btn_guide: "Hướng Dẫn Nghiệp Vụ",
    btn_sop_workflow: "Lưu Đồ Phê Duyệt SOP",
    btn_export_master_pdf: "Xuất file PDF Sổ BM03-KSTL",
    btn_refresh: "Làm mới",
    btn_ai_assistant: "Trợ lý AI",
    btn_create_doc: "Tạo tài liệu mới",

    tab_internal_docs: "Tài liệu nội bộ (BM03-KSTL)",
    tab_change_requests: "Yêu cầu xem xét (BM01-KSTL)",
    tab_distributions: "Sổ phân phối & Thu hồi (BM02-KSTL)",
    tab_external_docs: "Tài liệu bên ngoài (BM04-KSTL)",
    tab_periodic_reviews: "Soát xét định kỳ (BM05-KSTL)",
    tab_retention_records: "Hồ sơ lưu trữ (BM01/BM02-KSHS)",

    kpi_level_1: "Cấp 1",
    kpi_title_policy: "Chính sách",
    kpi_level_2: "Cấp 2",
    kpi_title_manual: "Sổ tay FSMS",
    kpi_level_3: "Cấp 3",
    kpi_title_sop: "Quy trình (SOP)",
    kpi_level_4: "Cấp 4",
    kpi_title_wi: "Hướng dẫn (WI)",
    kpi_level_5: "Cấp 5",
    kpi_title_form: "Biểu mẫu (FORM)",
    kpi_level_summary: "Tổng hợp",
    kpi_title_approved: "Đã phê duyệt",

    tab_all: "Tất cả Cấp",
    filter_tier_policy: "Chính sách (Cấp 1)",
    filter_tier_manual: "Sổ tay (Cấp 2)",
    filter_tier_sop: "Quy trình SOP (Cấp 3)",
    filter_tier_wi: "Hướng dẫn WI (Cấp 4)",
    filter_tier_form: "Biểu mẫu (Cấp 5)",
    filter_tier_record: "Hồ sơ",
    filter_all_depts: "Tất cả Phòng ban",
    filter_all_statuses: "Mọi trạng thái",
    status_approved: "Đã phê duyệt",
    status_pending: "Chờ phê duyệt",
    status_draft: "Bản thảo",
    status_obsolete: "Hết hiệu lực",
    search_placeholder: "Mã, tên tài liệu, phòng ban...",

    type_POLICY: "Cấp 1: Chính sách",
    type_MANUAL: "Cấp 2: Sổ tay",
    type_SOP: "Cấp 3: Quy trình (SOP)",
    type_WI: "Cấp 4: Hướng dẫn (WI)",
    type_FORM: "Cấp 5: Biểu mẫu",
    type_RECORD: "Hồ sơ ghi chép",

    status_APPROVED: "Đã phê duyệt",
    status_PENDING_APPROVAL: "Chờ phê duyệt",
    status_DRAFT: "Bản thảo",
    status_OBSOLETE: "Hết hiệu lực",

    empty_title: "Chưa có tài liệu hoặc quy trình (SOP) nào",
    empty_desc:
      "Khởi tạo hệ thống tài liệu 5 cấp: Chính sách, Sổ tay ATTP, Quy trình chuẩn (SOP), Hướng dẫn công việc và Biểu mẫu.",
    empty_action: "+ Tạo Tài Liệu Mới",

    col_no: "STT",
    col_code: "Mã tài liệu",
    col_title: "Tên tài liệu",
    col_tier: "Phân cấp",
    col_dept: "Phòng ban",
    col_version: "Phiên bản",
    col_status: "Trạng thái",
    col_effective_date: "Ngày hiệu lực",
    col_actions: "Thao tác",

    loading_docs: "Đang tải dữ liệu tài liệu từ máy chủ...",
    no_match_title: "Không tìm thấy tài liệu phù hợp",
    no_match_desc: "Hãy thử tìm kiếm với từ khóa khác hoặc tạo tài liệu mới.",
    btn_create_now: "Tạo tài liệu ngay",

    tooltip_view_pdf: "Xem văn bản & Xuất PDF",
    tooltip_open_attachment: "Mở tệp đính kèm / Xem văn bản",
    tooltip_view_iso: "Xem văn bản chuẩn ISO",
    label_standard: "Tiêu chuẩn:",
    tooltip_export_pdf: "Xuất file PDF / Xem văn bản chuẩn ISO",
    tooltip_view_detail: "Xem chi tiết & Đánh giá tuân thủ",
    tooltip_revisions: "Lịch sử phiên bản & Bản sửa đổi (ISO 22000 Cl. 7.5)",
    tooltip_quick_approve: "Phê duyệt nhanh tài liệu (Ban Giám Đốc)",
    tooltip_edit: "Chỉnh sửa tài liệu",
    tooltip_delete: "Xóa tài liệu",

    footer_showing: "Hiển thị",
    footer_docs: "tài liệu",
    footer_iso_note: "Hệ thống quản lý thông tin dạng văn bản theo ISO 22000:2018",

    modal_edit_title: "Chỉnh sửa tài liệu: {{code}}",
    modal_create_title: "Tạo mới tài liệu ISO 22000",
    form_doc_code: "Mã tài liệu",
    form_doc_code_placeholder: "Ví dụ: SOP-HACCP-01",
    form_doc_tier: "Phân cấp tài liệu",
    opt_policy: "Cấp 1 — Chính sách (POLICY)",
    opt_manual: "Cấp 2 — Sổ tay (MANUAL)",
    opt_sop: "Cấp 3 — Quy trình (SOP)",
    opt_wi: "Cấp 4 — Hướng dẫn công việc (WI)",
    opt_form: "Cấp 5 — Biểu mẫu (FORM)",
    opt_record: "Hồ sơ ghi chép (RECORD)",
    form_doc_title: "Tên tài liệu",
    form_doc_title_placeholder:
      "Ví dụ: Quy trình Phân tích mối nguy & Thiết lập Điểm kiểm soát tới hạn (CCP)",
    form_dept: "Phòng ban phụ trách",
    form_standard: "Tiêu chuẩn áp dụng",
    form_version: "Phiên bản",
    form_status: "Trạng thái phê duyệt",
    opt_status_draft: "Bản thảo (DRAFT)",
    opt_status_pending: "Chờ phê duyệt (PENDING_APPROVAL)",
    opt_status_approved: "Đã phê duyệt (APPROVED)",
    opt_status_obsolete: "Hết hiệu lực (OBSOLETE)",
    form_effective_date: "Ngày có hiệu lực",
    form_file_url: "Đường dẫn tài liệu điện tử (Link Docs / PDF)",
    btn_word_editor: "Soạn thảo văn bản trực tiếp (Word / Docs)",
    form_file_url_hint:
      "🔗 Link truy cập nhanh trực tiếp vào giao diện Form văn bản chuẩn ISO 22000 & Xuất file PDF.",
    form_content_label: "Nội dung văn bản gốc (Toàn văn Quy trình / SOP)",
    form_content_badge: "• Nguồn dữ liệu xuất PDF",
    form_content_placeholder:
      "Nhập hoặc chỉnh sửa toàn văn quy trình (Mục đích, Phạm vi, Trách nhiệm, Nội dung thực hiện, Biểu mẫu lưu kèm)...",
    form_content_hint_prefix: "💡 Mọi thay đổi nội dung ở đây sẽ được đồng bộ ngay lập tức khi mở",
    form_content_hint_bold: "Link Docs ở trên",
    form_content_hint_suffix: "hoặc xuất file PDF.",
    btn_cancel: "Hủy",
    btn_save_changes: "Lưu thay đổi",
    btn_create_submit: "Tạo tài liệu",

    view_doc_title_label: "Tên tài liệu:",
    view_dept_label: "Phòng ban:",
    view_standard_label: "Tiêu chuẩn:",
    view_current_version: "Phiên bản hiện tại",
    view_approval_status: "Trạng thái phê duyệt",
    view_effective_date: "Ngày có hiệu lực",
    view_not_set: "Chưa thiết lập",
    view_approver: "Người phê duyệt",
    view_default_approver: "Quản trị viên FSMS",
    view_attachments_title: "Văn bản điện tử & Tệp đính kèm",
    btn_view_export_pdf: "Xem Văn bản & Xuất PDF",
    tooltip_copy_url: "Copy đường dẫn tệp",
    btn_open_external: "Mở tệp ngoài",
    view_integrated_text:
      "Tài liệu đã được tích hợp toàn văn và sẵn sàng xuất bản in chuẩn ISO 22000.",
    comp_header: "Kiểm tra Tuân thủ ISO 22000:2018 (Mục 7.5)",
    comp_passed_summary: "{{passed}}/{{total}} Đạt ({{percentage}}%)",
    btn_close: "Đóng",
    btn_export_pdf: "Xuất file PDF",
    btn_revisions_iso: "Lịch sử & Sửa đổi (ISO 7.5)",
    btn_edit_doc: "Chỉnh sửa tài liệu",

    comp_id_title: "Nhận diện & Tiêu đề",
    comp_clause_752a: "Mục 7.5.2a",
    comp_id_pass: "Mã [{{code}}] & tiêu đề rõ ràng",
    comp_id_fail: "Thiếu mã hiệu hoặc tiêu đề",
    comp_dept_title: "Phòng ban phụ trách",
    comp_dept_fail: "Chưa phân bổ phòng ban",
    comp_ver_title: "Phiên bản hiện hành",
    comp_clause_752b: "Mục 7.5.2b",
    comp_ver_desc: "Phiên bản v{{version}}",
    comp_approve_title: "Xem xét & Phê duyệt",
    comp_clause_752c: "Mục 7.5.2c",
    comp_approve_pass: "Đã phê duyệt ({{approver}})",
    comp_default_approver: "Ban ATTP",
    comp_approve_pending: "Đang chờ ký duyệt",
    comp_approve_draft: "Bản thảo chưa duyệt",
    comp_eff_title: "Ngày có hiệu lực",
    comp_clause_753: "Mục 7.5.3",
    comp_eff_pass: "Áp dụng: {{date}}",
    comp_eff_fail: "Chưa đặt ngày hiệu lực",
    comp_file_title: "Tệp văn bản đính kèm",
    comp_file_pass: "Đã liên kết tệp số hóa",
    comp_file_fail: "Chưa đính kèm tệp gốc",

    ai_modal_title: "Trợ lý AI Soạn thảo SOP & Tài liệu Chuẩn ISO 22000",
    ai_select_topic: "Chọn chủ đề mẫu theo tiêu chuẩn ISO 22000 / HACCP:",
    btn_copied: "Đã copy",
    btn_copy_content: "Copy nội dung",
    btn_export_draft_pdf: "Xuất file PDF Bản thảo",
    btn_apply_to_form: "Điền vào Form tạo tài liệu",

    delete_confirm_title: "Xác nhận xóa tài liệu",
    delete_confirm_desc:
      "Bạn có chắc chắn muốn xoá tài liệu [{{code}}] - \"{{title}}\" không? Hành động này sẽ loại bỏ tài liệu khỏi hệ thống FSMS và không thể hoàn tác.",
    delete_confirm_btn: "Xóa tài liệu",

    print_fsms_header: "HỆ THỐNG QUẢN LÝ AN TOÀN THỰC PHẨM",
    print_code: "Mã số:",
    print_tier: "Phân cấp:",
    print_version: "Lần ban hành:",
    print_effective_date: "Ngày hiệu lực:",
    print_page: "Trang:",
    print_owner_dept: "Đơn vị chủ quản:",
    print_standard: "Tiêu chuẩn áp dụng:",
    print_sig_header: "TRÁCH NHIỆM PHÊ DUYỆT THÔNG TIN DẠNG VĂN BẢN",
    print_sig_drafter: "NGƯỜI SOẠN THẢO",
    print_sig_drafter_sub: "(Ký & ghi rõ họ tên)",
    print_sig_drafter_role: "Cán bộ ISO / QA",
    print_sig_reviewer: "NGƯỜI THẨM TRA",
    print_sig_reviewer_sub: "(Trưởng Ban ATTP)",
    print_sig_reviewer_role: "Trưởng ban QLCL & ATTP",
    print_sig_approver: "NGƯỜI PHÊ DUYỆT",
    print_sig_approver_sub: "(Tổng Giám đốc)",
    print_sig_approved_stamp: "ĐÃ PHÊ DUYỆT (BGĐ)",
    print_sig_draft_stamp: "BẢN THẢO (DRAFT)",
    print_auth_code: "Mã xác thực tài liệu điện tử:",

    ai_tpl_1_topic: "Kiểm soát Dị nguyên (Allergen Management)",
    ai_tpl_1_title: "Quy trình Kiểm soát Chất gây dị ứng và Ngăn ngừa Nhiễm chéo",
    ai_tpl_1_summary:
      "Quy định biện pháp nhận diện 8 nhóm chất gây dị ứng chính, phân luồng sản xuất, vệ sinh làm sạch chuyển đổi dòng và dán nhãn cảnh báo tuân thủ điều khoản 8.2 ISO 22000.",
    ai_tpl_1_content: `1. MỤC ĐÍCH:
Ngăn ngừa sự nhiễm chéo chất gây dị ứng vào sản phẩm không chứa dị nguyên trong toàn bộ chuỗi chế biến thực phẩm.

2. PHẠM VI ÁP DỤNG:
Áp dụng tại kho nguyên liệu, khu vực sơ chế, chế biến, bao gói và vệ sinh máy móc thiết bị.

3. TRÁCH NHIỆM:
- Đội trưởng ATTP: Thẩm tra và cập nhật ma trận dị nguyên.
- Trưởng ca sản xuất: Giám sát việc tuân thủ quy định phân luồng nguyên liệu.
- Nhân viên QC: Kiểm tra test kit dị nguyên sau mỗi lần vệ sinh chuyển line.

4. CÁC BƯỚC THỰC HIỆN:
4.1 Tiếp nhận & Gắn nhãn: Gắn nhãn màu vàng 'DỊ NGUYÊN' cho bột đậu nành, trứng, sữa, gluten.
4.2 Lưu trữ: Xếp nguyên liệu dị nguyên ở tầng dưới cùng hoặc khu vực ngăn cách riêng.
4.3 Lịch sản xuất: Ưu tiên chạy sản phẩm không chứa dị nguyên trước, sản phẩm chứa dị nguyên chạy cuối ca.
4.4 Vệ sinh chuyển dòng: Thực hiện quy trình CIP/COP triệt để và test nhanh protein bề mặt.

5. BIỂU MẪU LƯU TRỮ:
- BM-ALLERGEN-01: Ma trận kiểm soát chất gây dị ứng
- BM-QC-TEST: Biên bản test dị nguyên bề mặt thiết bị`,

    ai_tpl_2_topic: "Giám sát Thanh trùng CCP (Pasteurization)",
    ai_tpl_2_title: "Hướng dẫn Vận hành và Giám sát Thông số Thanh trùng CCP1",
    ai_tpl_2_summary:
      "Hướng dẫn chi tiết cài đặt nhiệt độ ≥ 85°C trong 15 giây, kiểm tra cảm biến định kỳ và hành động xử lý khi nhiệt độ giảm dưới ngưỡng tới hạn.",
    ai_tpl_2_content: `1. MỤC TIÊU CCP1:
Tiêu diệt vi sinh vật gây bệnh (Salmonella, Listeria monocytogenes) trong dung dịch sữa/nước sốt.

2. GIỚI HẠN TỚI HẠN (CL):
Nhiệt độ tâm sản phẩm ≥ 85.0°C. Thời gian lưu giữ ≥ 15 giây.

3. GIÁM SÁT ĐỊNH KỲ:
- Tự động: Hệ thống SCADA ghi nhận liên tục mỗi 5 giây.
- Thủ công: Kiểm tra hiển thị nhiệt kế mỗi 30 phút/lần và ghi nhận vào sổ nhật ký.

4. HÀNH ĐỘNG KHẮC PHỤC KHI LỆCH NGƯỠNG:
- Van hồi lưu tự động kích hoạt đẩy sản phẩm chưa đạt về bồn chờ.
- Dừng đóng gói, khoanh vùng lô sản phẩm trong 15 phút gần nhất để tái thanh trùng.
- Báo cáo ngay cho Đội trưởng ATTP và lập biên bản sự cố.`,

    ai_tpl_3_topic: "Truy xuất Nguồn gốc & Thu hồi (Traceability & Recall)",
    ai_tpl_3_title:
      "Quy trình Truy xuất Nguồn gốc Một bước trước - Một bước sau và Diễn tập Thu hồi",
    ai_tpl_3_summary:
      "Thiết lập quy trình mã hóa lô, tra cứu nguyên liệu đầu vào, thành phẩm phân phối và kịch bản diễn tập thu hồi trong vòng 4 giờ theo ISO 22000.",
    ai_tpl_3_content: `1. NGUYÊN TẮC TRUY XUẤT:
Đảm bảo truy xuất 'Một bước trước - Một bước sau' trong vòng tối đa 04 giờ từ khi nhận cảnh báo.

2. QUY TẮC ĐÁNH MÃ LÔ:
- Nguyên liệu: [Mã NCC] - [Ngày nhập] - [Số thứ tự lô]
- Thành phẩm: [Mã SP] - [Ngày SX] - [Ca SX] - [Hạn SD]

3. KỊCH BẢN THU HỒI KHẨN CẤP:
- Cấp 1: Thu hồi nghiêm trọng (nguy cơ ảnh hưởng trực tiếp sức khỏe người tiêu dùng).
- Cấp 2: Thu hồi kỹ thuật / nhãn mác.
- Đội thu hồi do Giám đốc làm Trưởng ban, liên hệ khách hàng và cơ quan quản lý an toàn thực phẩm.`,

    ai_tpl_4_topic: "Kiểm soát Vệ sinh Nhà xưởng SSOP",
    ai_tpl_4_title: "Quy trình Vệ sinh, Khử trùng Nhà xưởng và Môi trường Sản xuất (SSOP)",
    ai_tpl_4_summary:
      "Tiêu chuẩn 8 lĩnh vực SSOP cốt lõi: nguồn nước, bề mặt tiếp xúc, nhiễm chéo, vệ sinh cá nhân, hóa chất, động vật gây hại và chất thải.",
    ai_tpl_4_content: `1. PHẠM VI SSOP:
Bao gồm 8 chuyên đề vệ sinh chuẩn hóa theo tiêu chuẩn ISO 22000:2018.

2. HÓA CHẤT & NỒNG ĐỘ:
- Tẩy rửa ban đầu: Xà phòng thực phẩm 1 - 2%.
- Khử trùng bề mặt: Dung dịch Clo hoạt tính 100 - 150 ppm (ngâm 10 phút) hoặc cồn 70 độ.

3. TẦN SUẤT KIỂM TRA:
- Trước ca: Kiểm tra cảm quan & test ATP bề mặt.
- Trong ca: Lau dọn liên tục rác thải và sàn ướt.
- Cuối ca: Tổng vệ sinh toàn bộ line sản xuất.`,

    tpl_policy_content: `1. CAM KẾT CỦA BAN LÃNH ĐẠO:
Ban Tổng Giám đốc cam kết thiết lập, duy trì và cải tiến liên tục Hệ thống Quản lý An toàn Thực phẩm theo tiêu chuẩn Quốc tế ISO 22000:2018.

2. MỤC TIÊU AN TOÀN THỰC PHẨM CỐT LÕI:
- 100% sản phẩm sản xuất và phân phối đạt yêu cầu nghiêm ngặt về an toàn vi sinh, hóa học và vật lý.
- 100% nhân sự được đào tạo, sát hạch định kỳ về kiến thức ATTP, HACCP và vệ sinh thực hành tốt.
- Không để xảy ra bất kỳ sự cố ngộ độc thực phẩm hay thu hồi sản phẩm loại 1 nào.

3. TRUYỀN THÔNG VÀ THẨM TRA HIỆU LỰC:
Chính sách này được niêm yết công khai tại tất cả các khu vực sản xuất, được truyền đạt tới từng nhân viên và định kỳ đánh giá tính phù hợp trong các cuộc họp Xem xét của Lãnh đạo (MRM).`,

    tpl_manual_content: `1. GIỚI THIỆU HỆ THỐNG FSMS:
Sổ tay này mô tả cơ chế vận hành, cơ cấu tổ chức và các biện pháp kiểm soát mối nguy toàn diện theo tiêu chuẩn ISO 22000:2018.

2. PHẠM VI ÁP DỤNG & CÁC BÊN LIÊN QUAN:
- Phạm vi: Toàn bộ quá trình tiếp nhận nguyên liệu, bảo quản kho, sơ chế, chế biến, bao gói và giao hàng.
- Bối cảnh: Đảm bảo tuân thủ Luật An toàn Thực phẩm, quy chuẩn kỹ thuật quốc gia và yêu cầu từ đối tác quốc tế.

3. CHU TRÌNH PDCA & KIỂM SOÁT MỐI NGUY:
- Plan (Lập kế hoạch): Phân tích mối nguy, xác định CCP/oPRP và giới hạn tới hạn.
- Do (Thực hiện): Vận hành nghiêm ngặt quy trình và ghi chép nhật ký giám sát.
- Check (Kiểm tra): Đánh giá nội bộ định kỳ và thẩm tra xác nhận giá trị sử dụng.
- Act (Cải tiến): Thực hiện hành động khắc phục CAPA và nâng cao hiệu suất hệ thống.`,

    tpl_form_content: `1. MỤC ĐÍCH BIỂU MẪU:
Ghi nhận và lưu trữ chính xác thông số vận hành thực tế tại các công đoạn kiểm soát nhằm phục vụ công tác thẩm tra và truy xuất nguồn gốc một chạm.

2. QUY ĐỊNH GHI CHÉP & LƯU HỒ SƠ:
- Người trực tiếp thực hiện phải ghi chép ngay tại thời điểm giám sát/kiểm tra.
- Không tẩy xóa; trường hợp có sai sót phải gạch ngang, ký nháy xác nhận và ghi lại số liệu đúng.
- Hồ sơ được lưu trữ an toàn tại phòng ban phụ trách tối thiểu 02 năm kể từ ngày phát sinh.

3. NỘI DUNG THEO DÕI & ĐỐI SOÁT:
[STT] | [Thời gian] | [Mã Lô/Vị trí] | [Thông số đo thực tế] | [Ngưỡng tới hạn (CL)] | [Đánh giá Đạt/Không đạt] | [Chữ ký KTV]`,

    tpl_default_content: `1. MỤC ĐÍCH:
Quy định trình tự và các bước thao tác chuẩn cho: {{title}}, nhằm bảo đảm an toàn vệ sinh thực phẩm và tuân thủ yêu cầu của Điều khoản 7.5 & 8.2 ISO 22000:2018.

2. PHẠM VI ÁP DỤNG:
Áp dụng cho toàn thể cán bộ, nhân viên thuộc {{department}} và các bộ phận vận hành liên quan.

3. TRÁCH NHIỆM THỰC HIỆN:
- Ban Giám đốc: Phê duyệt quy trình và đảm bảo cung cấp đầy đủ nguồn lực triển khai.
- Trưởng bộ phận: Phổ biến, hướng dẫn và giám sát việc thực hiện đúng quy trình.
- Nhân viên thực hiện: Tuân thủ nghiêm ngặt các bước hướng dẫn và ghi chép biểu mẫu đầy đủ.

4. NỘI DUNG THỰC HIỆN CHI TIẾT:
4.1 Chuẩn bị: Kiểm tra tình trạng vệ sinh trang thiết bị, phương tiện đo và bảo hộ lao động.
4.2 Thao tác chuẩn: Tiến hành theo đúng trình tự kỹ thuật và thông số quy định.
4.3 Giám sát & Ghi nhận: Theo dõi liên tục các chỉ số kiểm soát và đối chiếu tiêu chuẩn.
4.4 Xử lý bất thường: Khi phát hiện sai lệch, lập tức cô lập sản phẩm và báo cáo Đội trưởng ATTP/QC.

5. BIỂU MẪU & HỒ SƠ LƯU KÈM:
- Biểu mẫu kiểm soát thông số công đoạn
- Báo cáo sự không phù hợp & phiếu CAPA (khi có phát sinh sự cố)`,
  },
};

export const documentsEn = {
  docs_ext: {
    meta_title: "Documents & SOPs – WCERT ISO 22000",
    meta_description:
      "Manage 5-tier ISO 22000:2018 document system: Policy, Manual, SOP, Work Instructions, and Forms.",
    toast_attachment_error: "Unable to download attachment. Please check access permissions.",
    default_doc_title: "ISO 22000 Document",
    toast_create_success: "Created new document \"{{code}}\" successfully!",
    toast_save_error: "Unable to save document information",
    toast_delete_success: "Deleted document [{{code}}] successfully!",
    toast_delete_error: "Unable to delete document",
    toast_approve_success: "Approved effective status for document [{{code}}]!",
    toast_approve_error: "Unable to approve document",
    toast_sync_form_success:
      "Synced all document details (code, title, department, clean full text) into the form!",
    toast_save_system_success:
      "Saved all document information and content to the system successfully!",
    toast_pdf_generating: "Generating and downloading PDF file...",
    toast_pdf_downloaded: "Downloaded file {{filename}}!",
    toast_doc_downloaded: "Downloaded Word document (.doc) successfully!",
    toast_cr_doc_not_found:
      "Original document matching code \"{{code}}\" was not found.",
    cr_related_fallback: "related",

    wf_modal_title: "Multi-Tier Document / SOP Drafting & Approval Workflow",
    wf_modal_desc:
      "ISO 22000 standard workflow: Draft (DRAFT) -> Review (UNDER_REVIEW) -> Independent Approval & Release (EFFECTIVE) -> Previous version becomes SUPERSEDED.",
    wf_step_1: "1. Draft (DRAFT)",
    wf_step_2: "2. QA Review (UNDER_REVIEW)",
    wf_step_3: "3. Independent Release (EFFECTIVE)",
    wf_step_4: "4. Previous Version (SUPERSEDED)",

    btn_guide: "User Guide",
    btn_sop_workflow: "SOP Approval Workflow",
    btn_export_master_pdf: "Export BM03-KSTL Master List PDF",
    btn_refresh: "Refresh",
    btn_ai_assistant: "AI Assistant",
    btn_create_doc: "New Document",

    tab_internal_docs: "Internal Documents (BM03-KSTL)",
    tab_change_requests: "Change Requests (BM01-KSTL)",
    tab_distributions: "Distribution & Recall (BM02-KSTL)",
    tab_external_docs: "External Documents (BM04-KSTL)",
    tab_periodic_reviews: "Periodic Reviews (BM05-KSTL)",
    tab_retention_records: "Retention Records (BM01/BM02-KSHS)",

    kpi_level_1: "Tier 1",
    kpi_title_policy: "Policy",
    kpi_level_2: "Tier 2",
    kpi_title_manual: "FSMS Manual",
    kpi_level_3: "Tier 3",
    kpi_title_sop: "Procedures (SOP)",
    kpi_level_4: "Tier 4",
    kpi_title_wi: "Work Instructions (WI)",
    kpi_level_5: "Tier 5",
    kpi_title_form: "Forms (FORM)",
    kpi_level_summary: "Summary",
    kpi_title_approved: "Approved",

    tab_all: "All Tiers",
    filter_tier_policy: "Policy (Tier 1)",
    filter_tier_manual: "Manual (Tier 2)",
    filter_tier_sop: "SOP Procedures (Tier 3)",
    filter_tier_wi: "Work Instructions (Tier 4)",
    filter_tier_form: "Forms (Tier 5)",
    filter_tier_record: "Records",
    filter_all_depts: "All Departments",
    filter_all_statuses: "All Statuses",
    status_approved: "Approved",
    status_pending: "Pending Approval",
    status_draft: "Draft",
    status_obsolete: "Obsolete",
    search_placeholder: "Code, document title, department...",

    type_POLICY: "Tier 1: Policy",
    type_MANUAL: "Tier 2: Manual",
    type_SOP: "Tier 3: Procedure (SOP)",
    type_WI: "Tier 4: Work Instruction (WI)",
    type_FORM: "Tier 5: Form",
    type_RECORD: "Record",

    status_APPROVED: "Approved",
    status_PENDING_APPROVAL: "Pending Approval",
    status_DRAFT: "Draft",
    status_OBSOLETE: "Obsolete",

    empty_title: "No documents or procedures (SOP) yet",
    empty_desc:
      "Initialize the 5-tier document system: Policy, Food Safety Manual, SOPs, Work Instructions, and Forms.",
    empty_action: "+ New Document",

    col_no: "No.",
    col_code: "Doc Code",
    col_title: "Document Title",
    col_tier: "Tier",
    col_dept: "Department",
    col_version: "Version",
    col_status: "Status",
    col_effective_date: "Effective Date",
    col_actions: "Actions",

    loading_docs: "Loading documents from server...",
    no_match_title: "No matching documents found",
    no_match_desc: "Try searching with different keywords or create a new document.",
    btn_create_now: "Create Document Now",

    tooltip_view_pdf: "View Document & Export PDF",
    tooltip_open_attachment: "Open Attachment / View Document",
    tooltip_view_iso: "View ISO Standard Document",
    label_standard: "Standard:",
    tooltip_export_pdf: "Export PDF / View ISO Document",
    tooltip_view_detail: "View Details & Compliance Check",
    tooltip_revisions: "Version History & Revisions (ISO 22000 Cl. 7.5)",
    tooltip_quick_approve: "Quick Approve Document (Management)",
    tooltip_edit: "Edit Document",
    tooltip_delete: "Delete Document",

    footer_showing: "Showing",
    footer_docs: "documents",
    footer_iso_note: "Documented Information Management System per ISO 22000:2018",

    modal_edit_title: "Edit Document: {{code}}",
    modal_create_title: "Create New ISO 22000 Document",
    form_doc_code: "Document Code",
    form_doc_code_placeholder: "e.g. SOP-HACCP-01",
    form_doc_tier: "Document Tier",
    opt_policy: "Tier 1 — Policy (POLICY)",
    opt_manual: "Tier 2 — Manual (MANUAL)",
    opt_sop: "Tier 3 — Procedure (SOP)",
    opt_wi: "Tier 4 — Work Instruction (WI)",
    opt_form: "Tier 5 — Form (FORM)",
    opt_record: "Record (RECORD)",
    form_doc_title: "Document Title",
    form_doc_title_placeholder:
      "e.g. Hazard Analysis & Critical Control Point (CCP) Procedure",
    form_dept: "Responsible Department",
    form_standard: "Applicable Standard",
    form_version: "Version",
    form_status: "Approval Status",
    opt_status_draft: "Draft (DRAFT)",
    opt_status_pending: "Pending Approval (PENDING_APPROVAL)",
    opt_status_approved: "Approved (APPROVED)",
    opt_status_obsolete: "Obsolete (OBSOLETE)",
    form_effective_date: "Effective Date",
    form_file_url: "Electronic Document URL (Docs / PDF Link)",
    btn_word_editor: "Direct Document Editor (Word / Docs)",
    form_file_url_hint:
      "🔗 Quick direct link to the ISO 22000 standard document viewer & PDF export.",
    form_content_label: "Source Document Content (Full Procedure / SOP Text)",
    form_content_badge: "• PDF Export Data Source",
    form_content_placeholder:
      "Enter or edit full procedure text (Purpose, Scope, Responsibilities, Procedure Steps, Attached Forms)...",
    form_content_hint_prefix:
      "💡 Any content changes here will be synced immediately when opening",
    form_content_hint_bold: "the Docs Link above",
    form_content_hint_suffix: "or exporting to PDF.",
    btn_cancel: "Cancel",
    btn_save_changes: "Save Changes",
    btn_create_submit: "Create Document",

    view_doc_title_label: "Document Title:",
    view_dept_label: "Department:",
    view_standard_label: "Standard:",
    view_current_version: "Current Version",
    view_approval_status: "Approval Status",
    view_effective_date: "Effective Date",
    view_not_set: "Not set",
    view_approver: "Approved By",
    view_default_approver: "FSMS Administrator",
    view_attachments_title: "Electronic Document & Attachments",
    btn_view_export_pdf: "View Document & Export PDF",
    tooltip_copy_url: "Copy file URL",
    btn_open_external: "Open External File",
    view_integrated_text:
      "Full text is integrated and ready for ISO 22000 standard print/export.",
    comp_header: "ISO 22000:2018 Compliance Check (Clause 7.5)",
    comp_passed_summary: "{{passed}}/{{total}} Passed ({{percentage}}%)",
    btn_close: "Close",
    btn_export_pdf: "Export PDF",
    btn_revisions_iso: "History & Revisions (ISO 7.5)",
    btn_edit_doc: "Edit Document",

    comp_id_title: "Identification & Title",
    comp_clause_752a: "Clause 7.5.2a",
    comp_id_pass: "Code [{{code}}] & clear title",
    comp_id_fail: "Missing document code or title",
    comp_dept_title: "Responsible Department",
    comp_dept_fail: "No department assigned",
    comp_ver_title: "Current Version",
    comp_clause_752b: "Clause 7.5.2b",
    comp_ver_desc: "Version v{{version}}",
    comp_approve_title: "Review & Approval",
    comp_clause_752c: "Clause 7.5.2c",
    comp_approve_pass: "Approved ({{approver}})",
    comp_default_approver: "FS Team",
    comp_approve_pending: "Pending approval",
    comp_approve_draft: "Unapproved draft",
    comp_eff_title: "Effective Date",
    comp_clause_753: "Clause 7.5.3",
    comp_eff_pass: "Effective: {{date}}",
    comp_eff_fail: "Effective date not set",
    comp_file_title: "Attached Document File",
    comp_file_pass: "Digital file linked",
    comp_file_fail: "Source file not attached",

    ai_modal_title: "AI Assistant for ISO 22000 SOPs & Documents",
    ai_select_topic: "Select a sample topic per ISO 22000 / HACCP:",
    btn_copied: "Copied",
    btn_copy_content: "Copy Content",
    btn_export_draft_pdf: "Export Draft PDF",
    btn_apply_to_form: "Fill into Document Form",

    delete_confirm_title: "Confirm Document Deletion",
    delete_confirm_desc:
      "Are you sure you want to delete document [{{code}}] - \"{{title}}\"? This will remove the document from the FSMS system and cannot be undone.",
    delete_confirm_btn: "Delete Document",

    print_fsms_header: "FOOD SAFETY MANAGEMENT SYSTEM",
    print_code: "Code:",
    print_tier: "Tier:",
    print_version: "Revision:",
    print_effective_date: "Effective Date:",
    print_page: "Page:",
    print_owner_dept: "Owner Department:",
    print_standard: "Applicable Standard:",
    print_sig_header: "DOCUMENTED INFORMATION APPROVAL RESPONSIBILITY",
    print_sig_drafter: "PREPARED BY",
    print_sig_drafter_sub: "(Signature & full name)",
    print_sig_drafter_role: "ISO / QA Officer",
    print_sig_reviewer: "REVIEWED BY",
    print_sig_reviewer_sub: "(FS Team Leader)",
    print_sig_reviewer_role: "QA & Food Safety Manager",
    print_sig_approver: "APPROVED BY",
    print_sig_approver_sub: "(General Director)",
    print_sig_approved_stamp: "APPROVED (DIRECTOR)",
    print_sig_draft_stamp: "DRAFT",
    print_auth_code: "Electronic Document Verification Code:",

    ai_tpl_1_topic: "Allergen Management",
    ai_tpl_1_title: "Allergen Control & Cross-Contamination Prevention Procedure",
    ai_tpl_1_summary:
      "Defines measures to identify 8 major allergen groups, segregate production lines, perform changeover cleaning, and apply warning labels per ISO 22000 Clause 8.2.",
    ai_tpl_1_content: `1. PURPOSE:
Prevent cross-contamination of allergens into allergen-free products throughout the entire food processing chain.

2. SCOPE:
Applies to raw material warehouses, preprocessing, processing, packaging areas, and equipment sanitation.

3. RESPONSIBILITIES:
- FS Team Leader: Verify and update the allergen matrix.
- Production Shift Supervisor: Monitor compliance with raw material segregation rules.
- QC Staff: Perform allergen test-kit checks after every line changeover cleaning.

4. PROCEDURE STEPS:
4.1 Receiving & Labeling: Apply yellow 'ALLERGEN' labels to soy flour, eggs, milk, and gluten.
4.2 Storage: Store allergenic materials on the bottom rack or in a dedicated segregated zone.
4.3 Production Scheduling: Run allergen-free products first, and allergen-containing products at the end of the shift.
4.4 Changeover Sanitation: Execute thorough CIP/COP cleaning and rapid surface protein swabbing.

5. ASSOCIATED FORMS:
- BM-ALLERGEN-01: Allergen Control Matrix
- BM-QC-TEST: Equipment Surface Allergen Test Record`,

    ai_tpl_2_topic: "CCP Pasteurization Monitoring",
    ai_tpl_2_title: "CCP1 Pasteurization Operation & Parameter Monitoring Work Instruction",
    ai_tpl_2_summary:
      "Detailed instruction for setting ≥ 85°C for 15 seconds, periodic sensor calibration checks, and corrective actions when temperature drops below the critical limit.",
    ai_tpl_2_content: `1. CCP1 OBJECTIVE:
Eliminate pathogenic microorganisms (Salmonella, Listeria monocytogenes) in milk/sauce solutions.

2. CRITICAL LIMIT (CL):
Product core temperature ≥ 85.0°C. Holding time ≥ 15 seconds.

3. PERIODIC MONITORING:
- Automated: SCADA system records continuously every 5 seconds.
- Manual: Check thermometer display every 30 minutes and record in the logbook.

4. CORRECTIVE ACTIONS ON DEVIATION:
- Automatic flow-diversion valve routes non-conforming product back to the balance tank.
- Stop packaging and quarantine the last 15 minutes of production for re-pasteurization.
- Immediately report to the FS Team Leader and log an incident report.`,

    ai_tpl_3_topic: "Traceability & Recall",
    ai_tpl_3_title: "One-Step-Back / One-Step-Forward Traceability & Mock Recall Procedure",
    ai_tpl_3_summary:
      "Establishes lot coding, raw material and finished goods tracing, and 4-hour mock recall drill scenarios in accordance with ISO 22000.",
    ai_tpl_3_content: `1. TRACEABILITY PRINCIPLE:
Ensure 'One-Step-Back / One-Step-Forward' traceability within a maximum of 04 hours from alert receipt.

2. LOT CODING RULES:
- Raw Materials: [Supplier Code] - [Receiving Date] - [Lot Seq]
- Finished Goods: [Product Code] - [Prod Date] - [Shift] - [Expiry Date]

3. EMERGENCY RECALL SCENARIOS:
- Class 1: Critical recall (direct risk to consumer health).
- Class 2: Technical / labeling recall.
- The Recall Team, chaired by the Director, contacts customers and food safety authorities.`,

    ai_tpl_4_topic: "Facility Sanitation (SSOP)",
    ai_tpl_4_title: "Facility & Production Environment Cleaning and Sanitation Procedure (SSOP)",
    ai_tpl_4_summary:
      "Standards for 8 core SSOP areas: water supply, contact surfaces, cross-contamination, personal hygiene, chemicals, pest control, and waste management.",
    ai_tpl_4_content: `1. SSOP SCOPE:
Covers 8 standardized sanitation areas per ISO 22000:2018.

2. CHEMICALS & CONCENTRATION:
- Initial wash: Food-grade detergent 1 - 2%.
- Surface sanitization: Active chlorine solution 100 - 150 ppm (10 min contact) or 70% alcohol.

3. INSPECTION FREQUENCY:
- Pre-shift: Visual inspection & surface ATP swabbing.
- In-shift: Continuous removal of waste and wet floor cleaning.
- Post-shift: Full sanitation of the entire production line.`,

    tpl_policy_content: `1. MANAGEMENT COMMITMENT:
Executive Management commits to establishing, maintaining, and continually improving the Food Safety Management System in accordance with ISO 22000:2018.

2. CORE FOOD SAFETY OBJECTIVES:
- 100% of manufactured and distributed products meet strict microbiological, chemical, and physical safety requirements.
- 100% of personnel are trained and periodically assessed on food safety, HACCP, and GMP.
- Zero food poisoning incidents or Class 1 product recalls.

3. COMMUNICATION & EFFECTIVENESS VERIFICATION:
This policy is publicly posted across all production areas, communicated to every employee, and periodically reviewed for suitability during Management Review Meetings (MRM).`,

    tpl_manual_content: `1. FSMS INTRODUCTION:
This manual describes the operational framework, organizational structure, and comprehensive hazard control measures per ISO 22000:2018.

2. SCOPE & INTERESTED PARTIES:
- Scope: End-to-end raw material receiving, warehousing, preprocessing, processing, packaging, and delivery.
- Context: Ensures compliance with Food Safety Law, national technical regulations, and international partner requirements.

3. PDCA CYCLE & HAZARD CONTROL:
- Plan: Conduct hazard analysis, establish CCPs/oPRPs and critical limits.
- Do: Strictly execute procedures and maintain monitoring logs.
- Check: Perform periodic internal audits and validation/verification.
- Act: Implement CAPA corrective actions and improve system performance.`,

    tpl_form_content: `1. FORM PURPOSE:
Accurately record and retain actual operational parameters at control stages to support verification and one-touch traceability.

2. RECORDING & ARCHIVING RULES:
- Operators must record data immediately at the time of monitoring/inspection.
- Do not erase; any correction must be struck through with a single line, initialed, and the correct value recorded.
- Records are securely archived by the responsible department for at least 02 years from creation.

3. MONITORING & VERIFICATION TABLE:
[No.] | [Time] | [Lot/Location] | [Measured Value] | [Critical Limit (CL)] | [Pass/Fail] | [QC Signature]`,

    tpl_default_content: `1. PURPOSE:
Defines the sequence and standard operating steps for: {{title}}, ensuring food safety and compliance with Clauses 7.5 & 8.2 of ISO 22000:2018.

2. SCOPE:
Applies to all staff in {{department}} and related operational units.

3. RESPONSIBILITIES:
- Executive Management: Approve the procedure and provide adequate implementation resources.
- Department Head: Disseminate, train, and supervise adherence to the procedure.
- Operators: Strictly follow instructions and complete all required forms.

4. DETAILED PROCEDURE:
4.1 Preparation: Inspect equipment sanitation, measuring instruments, and PPE.
4.2 Standard Operation: Execute according to technical sequence and specified parameters.
4.3 Monitoring & Recording: Continuously monitor control metrics against standards.
4.4 Deviation Handling: Upon detecting a deviation, immediately isolate the product and report to the FS Team Leader / QC.

5. ASSOCIATED FORMS & RECORDS:
- Stage parameter monitoring form
- Non-conformity report & CAPA form (when incidents occur)`,
  },
};
