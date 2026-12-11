from app.core.authorization import ROLE_PERMISSIONS
from app.modules.forms.docx_importer import _clean_vietnamese_title, _infer_col_type
from app.modules.forms.router import _FORM_WRITE_PERMS


def test_form_write_permissions_include_platform_and_tenant_admin():
    for role in ("platform_admin", "tenant_admin", "management", "qa_lead", "qc"):
        role_perms = ROLE_PERMISSIONS[role]
        assert any(p in role_perms for p in _FORM_WRITE_PERMS), f"{role} should be able to edit forms"


def test_infer_col_type_does_not_misclassify_product_name_or_start_time():
    assert _infer_col_type("Tên sản phẩm") == ("TEXT", None)
    assert _infer_col_type("Độ pH") == ("NUMBER", "pH")
    assert _infer_col_type("pH dịch") == ("NUMBER", "pH")
    assert _infer_col_type("Thời gian bắt đầu") == ("TEXT", None)
    assert _infer_col_type("Thời gian kết thúc") == ("TEXT", None)
    assert _infer_col_type("Thời gian (phút)") == ("NUMBER", "phút")
    assert _infer_col_type("Kết quả ghi nhận") == ("TEXT", None)
    assert _infer_col_type("Đánh giá") == ("SELECT", None)


def test_clean_vietnamese_title_restores_accents_and_strips_draft_tags():
    assert (
        _clean_vietnamese_title("Phieu kiem tra ve sinh ca nhan va suc khoe NLĐ")
        == "Phiếu kiểm tra vệ sinh cá nhân và sức khỏe NLĐ"
    )
    assert (
        _clean_vietnamese_title("Bien ban thu nghiem truy xuat va thu hoi s.p")
        == "Biên bản thử nghiệm truy xuất và thu hồi sản phẩm"
    )
    assert (
        _clean_vietnamese_title("BIỂU MẪU GMP CHO TỪNG CÔNG ĐOẠN (đã chỉnh sửa) (3) (1)", is_gmp=True)
        == "Biểu mẫu GMP cho từng công đoạn"
    )
    assert (
        _clean_vietnamese_title("261023 b.m pha dịch và chuẩn bị nguyên liệu phụ thay thế GMP2_yến hũ cũ", is_gmp=True)
        == "pha dịch và chuẩn bị nguyên liệu phụ thay thế GMP2"
    )
