"""Idempotent seed script for the 4 official An Giang pilot enterprises & their exact HACCP flowcharts.

Source: 261130 Lưu đồ sản xuất của 4 doanh nghiệp.xlsx

Usage (from repo root):
    cd backend && PYTHONPATH=. venv/bin/python scripts/seed_an_giang_4_enterprises.py
"""

from __future__ import annotations

from datetime import date
from typing import Dict, List, Tuple
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.modules.auth.models import Role, User
from app.modules.haccp.models import CCPDefinition, HACCPFlowTemplate, HACCPPlan, ProcessStep
from app.modules.organization.models import (
    Membership,
    MembershipRole,
    ProductionLine,
    Shift,
    Site,
    Tenant,
)

DEFAULT_DEMO_PASSWORD = "AnGiang@2026!"

# (tenant_code, tenant_name, iso_scope, admin_username, admin_fullname)
AN_GIANG_ENTERPRISES: List[Tuple[str, str, str, str, str]] = [
    (
        "DN-AG-YSBN",
        "Công ty TNHH Yến Sào Bảy Núi",
        "Nuôi và khai thác tổ chim yến, sản xuất nước yến chưng, sản phẩm từ mật hoa thốt nốt",
        "admin_ysbn",
        "Quản trị DN Yến Sào Bảy Núi",
    ),
    (
        "DN-AG-NGOCTAM",
        "Công ty TNHH Sản xuất thương mại và Dịch vụ Ngọc Tâm",
        "Chế biến rau củ, sản xuất trà túi lọc từ trái mãng cầu",
        "admin_ngoctam",
        "Quản trị DN Ngọc Tâm",
    ),
    (
        "DN-AG-THAITHUY",
        "Công ty TNHH Thủy sản Thái Thủy",
        "Chế biến, bảo quản thuỷ sản và các sản phẩm từ thuỷ sản",
        "admin_thaithuy",
        "Quản trị DN Thủy sản Thái Thủy",
    ),
    (
        "DN-AG-THANHXUAN",
        "Công ty Cổ phần Xuất nhập khẩu và vận tải Thanh xuân",
        "Chế biến, bảo quản thuỷ sản và các sản phẩm từ thuỷ sản",
        "admin_thanhxuan",
        "Quản trị DN Thanh Xuân",
    ),
]

# (tenant_code, plan_code, plan_name, product_line, steps: list of (step_name, is_ccp_or_oprp, description))
FLOWCHART_PLANS: List[Tuple[str, str, str, str, List[Tuple[str, bool, str]]]] = [
    # 1. Công ty TNHH Yến Sào Bảy Núi
    (
        "DN-AG-YSBN",
        "YSBN-1.1-MHTQ",
        "Lưu đồ 1.1: Mật hoa thốt nốt tươi và thịt quả thốt nốt (MHTQ)",
        "Mật hoa thốt nốt tươi và thịt quả thốt nốt (MHTQ)",
        [
            ("Tiếp nhận nguyên liệu (Phân loại và lọc mật hoa)", False, "Kiểm tra cảm quan, tạp chất và lọc mật hoa"),
            ("Xử lý sơ bộ (Thanh trùng mật hoa, pha dịch và sơ chế thịt quả)", True, "Thanh trùng mật hoa, pha dịch và sơ chế thịt quả"),
            ("Phối trộn", False, "Phối trộn mật hoa và thịt quả thốt nốt theo công thức"),
            ("Bao gói", False, "Đóng gói sản phẩm vào bao bì đạt chuẩn ATTP"),
            ("Xử lý nhiệt", True, "Gia nhiệt tiệt trùng sau bao gói"),
            ("Lưu kho bán thành phẩm", False, "Lưu kho bán thành phẩm chờ hoàn thiện"),
            ("Dán nhãn", False, "Dán nhãn thông tin sản phẩm, NSX/HSD"),
            ("Đóng gói", False, "Đóng thùng/kiện thành phẩm"),
            ("Kho thành phẩm", False, "Bảo quản tại kho thành phẩm"),
        ],
    ),
    (
        "DN-AG-YSBN",
        "YSBN-1.2-YSMH",
        "Lưu đồ 1.2: Yến sào mật hoa thốt nốt tươi (YSMH, YSĐT, YSSF, YSLC)",
        "Yến sào mật hoa thốt nốt tươi (YSMH, YSĐT, YSSF, YSLC)",
        [
            ("Tiếp nhận nguyên liệu (Phân loại và lọc mật hoa)", False, "Kiểm tra tổ yến, mật hoa, đông trùng hạ thảo/saffron/linh chi"),
            ("Xử lý sơ bộ (Thanh trùng mật hoa, pha dịch và xử lý sợi yến)", True, "Thanh trùng mật hoa, pha dịch và xử lý sợi yến"),
            ("Phối trộn", False, "Phối trộn sợi yến và dịch mật hoa theo tỷ lệ"),
            ("Bao gói", False, "Chiết rót vào hũ/lọ và đóng nắp kín"),
            ("Xử lý nhiệt", True, "Tiệt trùng nhiệt đảm bảo an toàn vi sinh"),
            ("Lưu kho bán thành phẩm", False, "Theo dõi ổn định bán thành phẩm"),
            ("Dán nhãn", False, "Dán nhãn từng dòng sản phẩm YSMH / YSĐT / YSSF / YSLC"),
            ("Đóng gói", False, "Đóng hộp thành phẩm"),
            ("Kho thành phẩm", False, "Lưu kho thành phẩm xuất bán"),
        ],
    ),
    (
        "DN-AG-YSBN",
        "YSBN-1.3-MHT",
        "Lưu đồ 1.3: Mật hoa thốt nốt tươi (MHT) & Cà phê mật hoa thốt nốt (CPMH)",
        "Mật hoa thốt nốt tươi (MHT), Cà phê mật hoa thốt nốt (CPMH)",
        [
            ("Tiếp nhận nguyên liệu (Phân loại và lọc mật hoa)", False, "Tiếp nhận, phân loại và lọc mật hoa thốt nốt"),
            ("Xử lý sơ bộ (Thanh trùng mật hoa)", True, "Thanh trùng mật hoa thốt nốt"),
            ("Phối trộn", False, "Phối trộn mật hoa / cà phê mật hoa"),
            ("Bao gói", False, "Đóng chai/bao gói kín"),
            ("Xử lý nhiệt", True, "Xử lý nhiệt kéo dài hạn sử dụng"),
            ("Lưu kho bán thành phẩm", False, "Lưu kho bán thành phẩm"),
            ("Dán nhãn", False, "Dán nhãn MHT / CPMH"),
            ("Đóng gói", False, "Đóng gói thành phẩm"),
            ("Kho thành phẩm", False, "Nhập kho thành phẩm"),
        ],
    ),
    (
        "DN-AG-YSBN",
        "YSBN-1.5-MS",
        "Lưu đồ 1.5: Mật hoa thốt nốt sệt (MS)",
        "Mật hoa thốt nốt sệt (MS)",
        [
            ("Tiếp nhận nguyên liệu", False, "Tiếp nhận mật hoa thốt nốt nguyên liệu"),
            ("Xử lý sơ bộ", False, "Lọc sạch tạp chất và kiểm tra chất lượng"),
            ("Cô đặc", True, "Cô đặc kiểm soát nhiệt độ và độ Brix"),
            ("Tạo liên kết", False, "Tạo độ sánh sệt đồng nhất"),
            ("Bao gói", False, "Đóng gói hũ/túi sản phẩm mật hoa sệt"),
            ("Lưu kho bán thành phẩm", False, "Lưu kho bán thành phẩm"),
            ("Dán nhãn", False, "Dán nhãn sản phẩm MS"),
            ("Đóng gói", False, "Đóng gói hoàn chỉnh"),
            ("Kho thành phẩm", False, "Bảo quản tại kho thành phẩm"),
        ],
    ),
    (
        "DN-AG-YSBN",
        "YSBN-1.6-TYSC",
        "Lưu đồ 1.6: Tổ yến sơ chế (TYSC) & Tổ yến thô (TYT)",
        "Tổ yến sơ chế (TYSC), Tổ yến thô (TYT)",
        [
            ("Tiếp nhận nguyên liệu", False, "Tiếp nhận tổ yến nguyên liệu"),
            ("Phân loại", False, "Phân loại tổ yến theo kích thước và độ sạch"),
            ("Lưu trữ nguyên liệu", False, "Lưu kho nguyên liệu khô ráo, sạch sẽ"),
            ("Xuất kho nguyên liệu", False, "Cấp phát nguyên liệu theo lô sản xuất"),
            ("Sơ chế", False, "Làm sạch lông và tạp chất trên sợi yến"),
            ("Định hình", False, "Ép khuôn định hình tổ yến"),
            ("Sấy", True, "Sấy khô đạt độ ẩm bảo quản an toàn"),
            ("Xử lý nhiệt", True, "Xử lý nhiệt kiểm soát vi sinh"),
            ("Lưu kho bán thành phẩm", False, "Lưu kho bán thành phẩm"),
            ("Bao gói", False, "Đóng gói hộp/túi chống ẩm"),
            ("Dán nhãn", False, "Dán nhãn TYSC / TYT"),
            ("Đóng gói", False, "Đóng hộp thành phẩm"),
            ("Kho thành phẩm", False, "Lưu kho thành phẩm"),
        ],
    ),
    # 2. Công ty TNHH Sản xuất thương mại và Dịch vụ Ngọc Tâm
    (
        "DN-AG-NGOCTAM",
        "NT-2.1-TRA-MC",
        "Lưu đồ 2.1: Nhóm trà từ thịt quả mãng cầu",
        "Nhóm trà từ thịt quả mãng cầu",
        [
            ("Tiếp nhận mãng cầu tươi", False, "Kiểm tra độ chín, dư lượng và loại bỏ quả hư hỏng"),
            ("Rửa – gọt vỏ", False, "Rửa sạch và gọt vỏ mãng cầu"),
            ("Cắt lát", False, "Cắt lát đều phục vụ tách hạt"),
            ("Tách hạt", False, "Loại bỏ hạt mãng cầu"),
            ("Xé/cắt nhỏ", False, "Xé hoặc cắt nhỏ thịt quả"),
            ("Sấy lạnh 30–40°C, khoảng 20 giờ", True, "Sấy lạnh 30–40°C trong khoảng 20 giờ"),
            ("Rang 50–60°C, khoảng 2–3 giờ/mẻ", True, "Rang ở 50–60°C khoảng 2–3 giờ/mẻ"),
            ("Làm nguội tự nhiên 2–3 giờ trong khu vực sạch", False, "Làm nguội tự nhiên 2–3 giờ trong khu vực sạch, được bảo vệ"),
            ("Kiểm tra độ ẩm (<3%)", True, "Kiểm tra độ ẩm đạt <3% theo tiêu chí Công ty"),
            ("Nghiền/xay nhỏ (đối với sản phẩm túi lọc)", False, "Nghiền/xay nhỏ cho dạng túi lọc hoặc giữ sợi"),
            ("Định lượng/đóng gói dạng sợi hoặc túi lọc", False, "Định lượng và đóng gói kín"),
            ("In mã lô/hạn sử dụng", False, "In mã lô truy xuất và hạn sử dụng"),
            ("Bảo quản – xuất hàng", False, "Lưu kho khô ráo và xuất hàng"),
        ],
    ),
    (
        "DN-AG-NGOCTAM",
        "NT-2.2-TRA-HOA",
        "Lưu đồ 2.2: Nguyên liệu phối trộn cho trà hoa mãng cầu hoặc trà lá ổi",
        "Nguyên liệu phối trộn cho trà hoa mãng cầu hoặc trà lá ổi",
        [
            ("Tiếp nhận hoa mãng cầu hoặc lá ổi", False, "Kiểm tra nguyên liệu tươi sạch"),
            ("Rửa/sắp loại", False, "Rửa sạch tạp chất và phân loại"),
            ("Cắt nhỏ", False, "Cắt nhỏ nguyên liệu"),
            ("Sấy lạnh 30–40°C, khoảng 20 giờ", True, "Sấy lạnh 30–40°C trong khoảng 20 giờ"),
            ("Rang 50–60°C, khoảng 2–3 giờ/mẻ", True, "Rang 50–60°C khoảng 2–3 giờ/mẻ"),
            ("Làm nguội", False, "Làm nguội trong khu vực sạch"),
            ("Kiểm tra độ ẩm", True, "Kiểm tra độ ẩm đạt chuẩn"),
            ("Nghiền (túi lọc) hoặc giữ dạng sợi", False, "Xử lý kích thước theo dạng sản phẩm"),
            ("Phối trộn với thịt mãng cầu đã xử lý", False, "Phối trộn theo công thức chuẩn"),
            ("Định lượng/đóng gói", False, "Định lượng và đóng gói"),
            ("In mã lô/hạn sử dụng", False, "In mã lô và hạn sử dụng"),
            ("Bảo quản – xuất hàng", False, "Bảo quản kho thành phẩm và xuất hàng"),
        ],
    ),
    (
        "DN-AG-NGOCTAM",
        "NT-2.3-TRA-KQR",
        "Lưu đồ 2.3: Trà khổ qua rừng",
        "Trà khổ qua rừng",
        [
            ("Tiếp nhận trái khổ qua rừng và dây khổ qua rừng", False, "Kiểm tra chất lượng trái và dây khổ qua rừng"),
            ("Rửa/sắp loại", False, "Rửa sạch và loại bỏ phần hư hỏng"),
            ("Cắt nhỏ", False, "Cắt lát/đoạn nhỏ"),
            ("Sấy lạnh 30–40°C, khoảng 20 giờ", True, "Sấy lạnh 30–40°C khoảng 20 giờ"),
            ("Rang 50–60°C, khoảng 2–3 giờ/mẻ", True, "Rang 50–60°C khoảng 2–3 giờ/mẻ"),
            ("Làm nguội", False, "Làm nguội tự nhiên khu vực sạch"),
            ("Kiểm tra độ ẩm", True, "Kiểm tra độ ẩm đạt chuẩn"),
            ("Nghiền", False, "Nghiền nhỏ nguyên liệu"),
            ("Phối trộn theo công thức", False, "Phối trộn tỷ lệ trái và dây khổ qua rừng"),
            ("Làm túi lọc/đóng gói", False, "Đóng túi lọc và bao bì"),
            ("In mã lô/hạn sử dụng", False, "In mã lô/HSD"),
            ("Bảo quản – xuất hàng", False, "Bảo quản và xuất hàng"),
        ],
    ),
    (
        "DN-AG-NGOCTAM",
        "NT-2.4-MC-DEO",
        "Lưu đồ 2.4: Mãng cầu sấy dẻo",
        "Mãng cầu sấy dẻo",
        [
            ("Tiếp nhận mãng cầu tươi", False, "Tiếp nhận mãng cầu tươi đạt chuẩn"),
            ("Gọt vỏ", False, "Gọt sạch vỏ mãng cầu"),
            ("Tách/xé múi", False, "Tách bỏ hạt, xé múi thịt quả"),
            ("Ướp đường mía / đường mía + muối ớt (nghỉ 1–2 giờ)", False, "Ướp gia vị và để nghỉ 1–2 giờ"),
            ("Sấy 30–50°C, khoảng 10–12 giờ", True, "Sấy ở 30–50°C khoảng 10–12 giờ"),
            ("Làm nguội trong thiết bị sấy", False, "Làm nguội kín trong thiết bị sấy"),
            ("Kiểm tra độ ẩm/ngoại quan", True, "Kiểm tra độ ẩm và ngoại quan sản phẩm"),
            ("Cân", False, "Cân định lượng sản phẩm"),
            ("Đóng gói", False, "Đóng gói bao bì kín"),
            ("In mã lô/hạn sử dụng", False, "In mã lô và hạn sử dụng"),
            ("Bảo quản – xuất hàng", False, "Bảo quản kho và xuất hàng"),
        ],
    ),
    # 3. Công ty TNHH Thủy sản Thái Thủy
    (
        "DN-AG-THAITHUY",
        "TT-3.1-TOM-KHO",
        "Lưu đồ 3.1: Sản phẩm tôm khô",
        "Sản phẩm tôm khô",
        [
            ("Chuẩn bị dụng cụ, nguyên liệu", False, "Vệ sinh dụng cụ và tiếp nhận tôm nguyên liệu"),
            ("Phân loại, loại bỏ tạp chất, Rửa sạch", False, "Phân loại kích cỡ, loại tạp chất và rửa sạch"),
            ("Xử lý độ mặn", False, "Xử lý độ mặn theo quy trình chuẩn"),
            ("Hấp", True, "Hấp chín diệt vi sinh vật"),
            ("Phơi khô, tách vỏ", True, "Phơi khô đạt độ ẩm chuẩn và tách vỏ"),
            ("Đóng túi có nhãn", False, "Đóng túi kín và dán nhãn đầy đủ"),
            ("Bảo quản ở nhiệt độ -10°C", True, "Bảo quản kho lạnh ở nhiệt độ -10°C"),
        ],
    ),
    (
        "DN-AG-THAITHUY",
        "TT-3.2-TOM-CAY",
        "Lưu đồ 3.2: Sản phẩm Tôm sấy cán cay",
        "Sản phẩm Tôm sấy cán cay",
        [
            ("Tiếp nhận nguyên liệu", False, "Tiếp nhận nguyên liệu tôm đạt chuẩn"),
            ("Sơ chế", False, "Rửa, tách vỏ, làm sạch"),
            ("Tẩm vị", False, "Phối trộn gia vị cay theo định mức"),
            ("Sấy", True, "Sấy chín và kiểm soát độ ẩm"),
            ("Đóng gói, dán nhãn", False, "Đóng gói kín và dán nhãn"),
            ("Bảo quản, xuất hàng", False, "Bảo quản kho và xuất hàng"),
        ],
    ),
    # 4. Công ty Cổ phần Xuất nhập khẩu và vận tải Thanh xuân
    (
        "DN-AG-THANHXUAN",
        "TX-4.1-TOM-LUOC",
        "Lưu đồ 4.1: Sản phẩm tôm luộc cấp đông đóng túi (500g)",
        "Sản phẩm tôm luộc cấp đông đóng túi (nấu chín trước khi ăn)",
        [
            ("Tiếp nhận nguyên liệu tôm tươi", False, "Kiểm tra cảm quan, kháng sinh và nhiệt độ tiếp nhận"),
            ("Gây mê ở nhiệt độ lạnh dưới 0°C", False, "Gây mê tôm ở nhiệt độ lạnh dưới 0°C"),
            ("Luộc bằng nồi điện (99–106°C)", True, "Luộc chín bằng nồi điện ở 99–106°C"),
            ("Sàng lọc sản phẩm sau luộc (thủ công)", False, "Sàng lọc loại bỏ tôm lỗi sau luộc"),
            ("Làm lạnh ở nhiệt độ 4–6°C trong 1–4 giờ", True, "Làm lạnh nhanh 4–6°C trong 1–4 giờ"),
            ("Đóng gói theo khối lượng 500g", False, "Cân định lượng 500g và đóng túi kín"),
            ("Xếp các gói vào hộp", False, "Xếp gói vào hộp/thùng"),
            ("Cấp đông kho lạnh -34 đến -36°C trong 4–6 giờ", True, "Cấp đông sâu trong kho lạnh -34 đến -36°C từ 4–6 giờ"),
            ("Vận chuyển xe bảo quản -18 đến -22°C", True, "Vận chuyển bằng xe lạnh -18 đến -22°C"),
        ],
    ),
]


def _get_or_create_role(db: Session, role_code: str) -> Role:
    role = db.query(Role).filter(Role.role_code == role_code).first()
    if not role:
        role = Role(role_code=role_code, role_name=role_code)
        db.add(role)
        db.flush()
    return role


def seed_4_enterprises_and_flowcharts(db: Session) -> Dict[str, int]:
    role_ta = _get_or_create_role(db, "tenant_admin")
    tenant_map: Dict[str, Tenant] = {}

    for t_code, t_name, iso_scope, admin_user, admin_name in AN_GIANG_ENTERPRISES:
        t = db.query(Tenant).filter(Tenant.tenant_code == t_code).first()
        if not t:
            t = Tenant(
                tenant_code=t_code,
                tenant_name=t_name,
                iso_scope=iso_scope,
                status="ACTIVE",
            )
            db.add(t)
            db.flush()
            site = Site(tenant_id=t.tenant_id, site_code=f"{t_code}-S1", site_name=f"Nhà máy {t_name}")
            db.add(site)
            db.flush()
            db.add(ProductionLine(tenant_id=t.tenant_id, site_id=site.site_id, line_code="LINE-01", line_name="Dây chuyền chính 01"))
            db.add(Shift(tenant_id=t.tenant_id, site_id=site.site_id, shift_code="CA-1", shift_name="Ca 1 (06:00-14:00)"))
        else:
            t.tenant_name = t_name
            t.iso_scope = iso_scope
        tenant_map[t_code] = t

        user = db.query(User).filter(User.username == admin_user).first()
        if not user:
            user = User(
                username=admin_user,
                password_hash=get_password_hash(DEFAULT_DEMO_PASSWORD),
                full_name=admin_name,
                department="Quản trị DN",
                is_active=True,
                approval_status="APPROVED",
                must_change_password=False,
            )
            user.roles.append(role_ta)
            db.add(user)
            db.flush()

        mem = db.query(Membership).filter(Membership.user_id == user.user_id, Membership.tenant_id == t.tenant_id).first()
        if not mem:
            mem = Membership(user_id=user.user_id, tenant_id=t.tenant_id, status="ACTIVE", is_default=True)
            db.add(mem)
            db.flush()
            db.add(MembershipRole(membership_id=mem.membership_id, role_code="tenant_admin"))

    plans_created = 0
    steps_created = 0
    ccps_created = 0

    for t_code, plan_code, plan_name, product_line, steps in FLOWCHART_PLANS:
        tenant = tenant_map[t_code]
        plan = db.query(HACCPPlan).filter(HACCPPlan.plan_code == plan_code).first()
        if not plan:
            plan = HACCPPlan(
                tenant_id=tenant.tenant_id,
                plan_code=plan_code,
                plan_name=plan_name,
                product_line=product_line,
                version="1.0",
                team_leader="Đội trưởng ATTP",
                approved_by="Giám đốc Doanh nghiệp",
                effective_date=date(2026, 12, 1),
                scope_description=f"Lưu đồ sản xuất chuẩn theo tài liệu thuyết minh — {tenant.tenant_name}",
                status="ACTIVE",
            )
            db.add(plan)
            db.flush()
            plans_created += 1

            ccp_idx = 1
            for idx, (step_name, is_ccp, desc) in enumerate(steps, start=1):
                step = ProcessStep(
                    plan_id=plan.plan_id,
                    step_number=idx,
                    step_name=step_name,
                    product_line=product_line,
                    description=desc,
                    is_ccp_or_oprp=is_ccp,
                )
                db.add(step)
                db.flush()
                steps_created += 1

                if is_ccp:
                    ccp = CCPDefinition(
                        tenant_id=tenant.tenant_id,
                        process_step_id=step.step_id,
                        ccp_code=f"{plan_code}-CCP{ccp_idx}",
                        name=step_name,
                        hazard_description="Kiểm soát vi sinh / nhiệt độ / độ ẩm theo lưu đồ",
                        critical_limit={"condition_text": desc},
                        monitoring_frequency="Mỗi mẻ / Liên tục",
                        monitoring_method="Kiểm tra nhiệt độ / độ ẩm / thời gian theo biểu mẫu",
                        corrective_action_plan="Cô lập lô hàng, điều chỉnh thông số và báo QA Lead",
                        responsible_role="QC / Vận hành",
                        status="ACTIVE",
                    )
                    db.add(ccp)
                    ccp_idx += 1
                    ccps_created += 1

        # Seed per-enterprise reusable flowchart template in haccp_flow_templates
        tpl = (
            db.query(HACCPFlowTemplate)
            .filter(
                HACCPFlowTemplate.tenant_id == tenant.tenant_id,
                HACCPFlowTemplate.template_code == f"WF-{plan_code}",
            )
            .first()
        )
        if not tpl:
            nodes = [
                {
                    "id": f"node_{plan_code}_{idx}",
                    "type": "ccp_check" if is_ccp else "process",
                    "label": f"{idx}. {step_name}",
                    "role": "QA / QC Giám sát" if is_ccp else "Tổ Sản Xuất",
                    "description": desc,
                    "is_ccp": is_ccp,
                    "step_number": idx,
                }
                for idx, (step_name, is_ccp, desc) in enumerate(steps, start=1)
            ]
            edges = [
                {
                    "id": f"e_{nodes[i]['id']}_{nodes[i + 1]['id']}",
                    "source": nodes[i]["id"],
                    "target": nodes[i + 1]["id"],
                    "label": "Đạt CCP -> Tiếp" if nodes[i]["is_ccp"] else "Chuyển công đoạn",
                }
                for i in range(len(nodes) - 1)
            ]
            db.add(
                HACCPFlowTemplate(
                    tenant_id=tenant.tenant_id,
                    template_code=f"WF-{plan_code}",
                    template_name=plan_name,
                    product_line=product_line,
                    description=f"{tenant.tenant_name} — Lưu đồ chuẩn theo tài liệu thuyết minh",
                    nodes=nodes,
                    edges=edges,
                    created_by="Hệ thống ISO 22000",
                )
            )

    db.commit()
    return {
        "enterprises": len(tenant_map),
        "plans_created": plans_created,
        "steps_created": steps_created,
        "ccps_created": ccps_created,
    }


if __name__ == "__main__":
    from app.core.database import SessionLocal
    from app.core.migrations import run_migrations

    run_migrations()
    with SessionLocal() as session:
        summary = seed_4_enterprises_and_flowcharts(session)
        print("Seeded 4 An Giang enterprises & flowcharts:", summary)
