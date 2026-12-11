"""DOCX Form Parser & Seeder for 3 An Giang enterprises (Ngoc Tam, Yen Sao Bay Nui, Thanh Xuan)."""

from __future__ import annotations

import os
import re
import uuid
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.modules.forms.models import TenantFormTemplate
from app.modules.organization.models import Tenant

_NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


def _is_optional_field(label: str) -> bool:
    h = label.lower()
    return any(
        k in h
        for k in (
            "ghi chú",
            "ý kiến",
            "nhận xét",
            "đề xuất",
            "mô tả",
            "lý do",
            "nếu có",
            "khác",
            "bổ sung",
            "kiến nghị",
        )
    )


def _slugify(text: str, fallback: str = "field") -> str:
    s = re.sub(r"[^a-zA-Z0-9_]+", "_", text.strip().lower()).strip("_")
    return (s[:48] if s else fallback)


def _infer_col_type(header: str) -> tuple[str, Optional[str]]:
    h = header.lower().strip()
    if any(k in h for k in ("đánh giá", "đ/k", "đạt/không", "đạt / không", "trạng thái")):
        return "SELECT", None
    if any(k in h for k in ("nhiệt độ", "°c", "độ c")):
        return "NUMBER", "°C"
    if "bắt đầu" in h or "kết thúc" in h:
        return "TEXT", None
    if any(k in h for k in ("phút", "thời lượng")) and "giờ" not in h:
        return "NUMBER", "phút"
    if "brix" in h:
        return "NUMBER", "°Brix"
    if re.search(r"\bph\b", h) and not any(x in h for x in ("phẩm", "phần", "phép", "phương")):
        return "NUMBER", "pH"
    if any(k in h for k in ("trọng lượng", "khối lượng", "số lượng", "số lít", "thể tích", "tỷ lệ", "nồng độ", "độ ẩm")):
        return "NUMBER", "%" if "độ ẩm" in h else None
    if "ngày" in h and "hạn" not in h:
        return "DATE", None
    return "TEXT", None


def _is_header_footer_table(rows_text: List[List[str]]) -> bool:
    if not rows_text:
        return True
    flat = " ".join(" ".join(r) for r in rows_text).lower()
    if any(k in flat for k in ("lần ban hành", "mã tài liệu", "mã biểu mẫu", "quyết định số")) and len(rows_text) <= 4:
        return True
    return False


def _is_signature_table(rows_text: List[List[str]]) -> bool:
    if not rows_text:
        return False
    flat = " ".join(" ".join(r) for r in rows_text).lower()
    return any(k in flat for k in ("ký, ghi rõ họ tên", "ký tên", "người lập", "quản xưởng", "giám đốc", "cán bộ giám sát")) and len(rows_text) <= 4


def _is_kv_table(rows_text: List[List[str]]) -> bool:
    if not rows_text:
        return False
    col_counts = [len(r) for r in rows_text]
    if max(col_counts) == 2 and len(rows_text) >= 2:
        first_col_filled = sum(1 for r in rows_text if r[0].strip())
        return first_col_filled >= len(rows_text) - 1
    return False


def _is_31_day_matrix(headers: List[str]) -> bool:
    day_nums = sum(1 for h in headers if h.strip().isdigit() and 1 <= int(h.strip()) <= 31)
    return day_nums >= 15


def parse_docx_to_schema(docx_path: str) -> Dict[str, Any]:
    """Parse a Word .docx form into a structured Form Builder schema_json."""
    sections: List[Dict[str, Any]] = []
    with zipfile.ZipFile(docx_path) as z:
        root = ET.fromstring(z.read("word/document.xml"))

    tables = root.findall(".//w:body/w:tbl", _NS)
    sec_idx = 1

    for t_idx, tbl in enumerate(tables):
        rows_text: List[List[str]] = []
        for tr in tbl.findall("./w:tr", _NS):
            cells = [
                "".join(t.text or "" for t in tc.findall(".//w:t", _NS)).strip()
                for tc in tr.findall("./w:tc", _NS)
            ]
            if any(cells):
                rows_text.append(cells)

        if not rows_text or _is_header_footer_table(rows_text):
            continue

        if _is_signature_table(rows_text):
            sig_fields = []
            for ci, label in enumerate(rows_text[0]):
                lbl = label.strip() or f"Người xác nhận {ci + 1}"
                if "ký" in lbl.lower():
                    continue
                sig_fields.append(
                    {
                        "id": f"sig_{t_idx}_{ci}",
                        "name": _slugify(lbl, f"sig_{ci}"),
                        "label": lbl,
                        "type": "SIGNATURE",
                        "required": False,
                    }
                )
            if sig_fields:
                sections.append(
                    {
                        "id": f"sec_{sec_idx}",
                        "title": "Xác nhận & Phê duyệt",
                        "fields": sig_fields,
                    }
                )
                sec_idx += 1
            continue

        if _is_kv_table(rows_text):
            kv_fields = []
            start_r = 1 if rows_text[0][0].lower() in ("nội dung", "hạng mục", "thông tin") else 0
            for ri, r in enumerate(rows_text[start_r:]):
                lbl = r[0].strip()
                if not lbl:
                    continue
                ftype, unit = _infer_col_type(lbl)
                kv_fields.append(
                    {
                        "id": f"kv_{t_idx}_{ri}",
                        "name": _slugify(lbl, f"field_{ri}"),
                        "label": lbl,
                        "type": ftype if ftype != "SELECT" else "TEXT",
                        "unit": unit,
                        "required": not _is_optional_field(lbl),
                    }
                )
            if kv_fields:
                sections.append(
                    {
                        "id": f"sec_{sec_idx}",
                        "title": "1. Thông tin chung",
                        "fields": kv_fields,
                    }
                )
                sec_idx += 1
            continue

        headers = rows_text[0]
        clean_headers = [h.strip() for h in headers if h.strip()]
        if not clean_headers:
            continue

        if _is_31_day_matrix(clean_headers):
            sample_items = [r[1].strip() if len(r) > 1 and r[1].strip() else r[0].strip() for r in rows_text[1:12] if any(r)]
            sections.append(
                {
                    "id": f"sec_{sec_idx}",
                    "title": f"Bảng theo dõi 31 ngày (Phần {sec_idx})",
                    "fields": [
                        {
                            "id": f"matrix_{t_idx}",
                            "name": f"daily_matrix_{t_idx}",
                            "label": "Checklist theo dõi hàng ngày (Ngày 1 - 31)",
                            "type": "DAILY_MATRIX",
                            "required": False,
                            "options": [s for s in sample_items if s and not s.isdigit()][:15]
                            or ["Khu vực sản xuất", "Thiết bị dụng cụ", "Vệ sinh nền/tường"],
                        }
                    ],
                }
            )
            sec_idx += 1
            continue

        # Standard multi-column repeatable table
        cols = []
        used_names = set()
        for ci, h in enumerate(clean_headers):
            if h.upper() in ("TT", "STT") and ci == 0:
                continue
            cname = _slugify(h, f"col_{ci}")
            if cname in used_names:
                cname = f"{cname}_{ci}"
            used_names.add(cname)
            ctype, unit = _infer_col_type(h)
            col_def: Dict[str, Any] = {
                "id": f"col_{t_idx}_{ci}",
                "name": cname,
                "label": h,
                "type": ctype,
                "unit": unit,
            }
            if ctype == "SELECT":
                col_def["options"] = ["Đạt", "Không đạt"]
            cols.append(col_def)

        if cols:
            sections.append(
                {
                    "id": f"sec_{sec_idx}",
                    "title": f"Bảng ghi nhận số liệu #{sec_idx}",
                    "fields": [
                        {
                            "id": f"tbl_{t_idx}",
                            "name": f"rows_{t_idx}",
                            "label": "Chi tiết kiểm tra theo lô / mẻ / lần đo",
                            "type": "TABLE",
                            "required": True,
                            "columns": cols,
                        }
                    ],
                }
            )
            sec_idx += 1

    if not sections:
        sections.append(
            {
                "id": "sec_1",
                "title": "Thông tin ghi nhận",
                "fields": [
                    {"id": "f_date", "name": "record_date", "label": "Ngày thực hiện", "type": "DATE", "required": True},
                    {"id": "f_batch", "name": "batch_number", "label": "Mã lô / Đối tượng", "type": "TEXT", "required": True},
                    {"id": "f_result", "name": "result_status", "label": "Kết quả đánh giá", "type": "SELECT", "options": ["Đạt", "Không đạt"], "required": True},
                    {"id": "f_notes", "name": "notes", "label": "Ghi chú chi tiết", "type": "TEXTAREA", "required": False},
                ],
            }
        )

    return {"sections": sections}


_CANONICAL_TITLES: Dict[str, str] = {
    "ho so dao tao va danh gia nang luc": "Hồ sơ đào tạo và đánh giá năng lực",
    "ho so dao tao, nang luc": "Hồ sơ đào tạo, năng lực",
    "danh sach va ho so nha cung cap": "Danh sách và hồ sơ nhà cung cấp",
    "phieu kiem tra nguyen lieu dau vao": "Phiếu kiểm tra nguyên liệu đầu vào",
    "kiem tra bao bi": "Kiểm tra bao bì",
    "nhat ky ve sinh nha xuong thiet bi": "Nhật ký vệ sinh nhà xưởng, thiết bị",
    "nhat ky ve sinh ca nhan": "Nhật ký vệ sinh cá nhân",
    "phieu kiem tra ve sinh ca nhan va suc khoe nld": "Phiếu kiểm tra vệ sinh cá nhân và sức khỏe NLĐ",
    "nhat ky kiem soat con trung va dong vat gay hai": "Nhật ký kiểm soát côn trùng và động vật gây hại",
    "nhat ky kiem soat con trung": "Nhật ký kiểm soát côn trùng",
    "nhat ky kiem tra nguon nuoc": "Nhật ký kiểm tra nguồn nước",
    "nhat ky bao tri va kiem tra thiet bi do": "Nhật ký bảo trì và kiểm tra thiết bị đo",
    "nhat ky san xuat tung lo": "Nhật ký sản xuất từng lô",
    "phieu giam sat ccp": "Phiếu giám sát CCP",
    "phieu xu ly sai lech oprp, ccp": "Phiếu xử lý sai lệch OPRP, CCP",
    "phieu xu ly sai lech oprp ccp": "Phiếu xử lý sai lệch OPRP, CCP",
    "phieu kiem tra do am": "Phiếu kiểm tra độ ẩm",
    "ho so truy xuat nguon goc": "Hồ sơ truy xuất nguồn gốc",
    "bien ban thu nghiem truy xuat va thu hoi s.p": "Biên bản thử nghiệm truy xuất và thu hồi sản phẩm",
    "bien ban thu nghiem truy xuat va thu hoi san pham": "Biên bản thử nghiệm truy xuất và thu hồi sản phẩm",
    "phieu kiem soat va xu ly san pham khong phu hop": "Phiếu kiểm soát và xử lý sản phẩm không phù hợp",
    "phieu xu ly san pham khong phu hop": "Phiếu xử lý sản phẩm không phù hợp",
    "phieu tiep nhan va xu ly khieu nai su co attp": "Phiếu tiếp nhận và xử lý khiếu nại sự cố ATTP",
    "phieu xu ly khieu nai khach hang": "Phiếu xử lý khiếu nại khách hàng",
    "ke hoach va ket qua kiem nghiem": "Kế hoạch và kết quả kiểm nghiệm",
    "bien ban tham tra haccp": "Biên bản thẩm tra HACCP",
    "chuong trinh va bao cao danh gia noi bo": "Chương trình và báo cáo đánh giá nội bộ",
    "check list va bien ban danh gia noi bo": "Checklist và biên bản đánh giá nội bộ",
    "phieu khong phu hop va hanh dong khac phuc": "Phiếu không phù hợp và hành động khắc phục",
    "bien ban xem xet cua lanh dao": "Biên bản xem xét của lãnh đạo",
}


def _clean_vietnamese_title(raw_title: str, is_gmp: bool = False) -> str:
    t = re.sub(r"\s*\(đã chỉnh sửa\)", "", raw_title, flags=re.IGNORECASE)
    t = re.sub(r"\s*\(\d+\)", "", t)
    t = re.sub(r"^\d{6}\s*(b\.?m\.?|bm)?\s*", "", t, flags=re.IGNORECASE)
    t = re.sub(r"_yến hũ cũ$", "", t, flags=re.IGNORECASE)
    t = t.replace("_", " ").strip(" .-_–")
    t = re.sub(r"\s{2,}", " ", t)
    key = re.sub(r"\s+", " ", t.lower().strip()).replace("đ", "d")
    if key in _CANONICAL_TITLES:
        return _CANONICAL_TITLES[key]
    if is_gmp and t.isupper() and len(t) > 6:
        t = t.capitalize()
        t = re.sub(r"\bgmp\b", "GMP", t, flags=re.IGNORECASE)
        t = re.sub(r"\bccp\b", "CCP", t, flags=re.IGNORECASE)
        t = re.sub(r"\boprp\b", "oPRP", t, flags=re.IGNORECASE)
    return t


def _classify_form(filename: str, is_gmp: bool = False) -> Tuple[str, str, str, Optional[str], str]:
    """Return (form_code, title, module_key, process_step_code, bridge_target)."""
    stem = Path(filename).stem
    lower = stem.lower()

    if is_gmp:
        m = re.match(r"^(\d+)\.\s*(.+)$", stem)
        if m:
            num = m.group(1).zfill(2)
            code = f"GMP-{num}"
            title = _clean_vietnamese_title(m.group(2).strip(), is_gmp=True)
        else:
            code = "GMP-SP"
            title = _clean_vietnamese_title(stem, is_gmp=True)
        return code, title, "haccp", title[:80], "CCP_LOG"

    m = re.match(r"^(BM[-_ ]?\d+)[._\-–\s]*(.*)$", stem, re.IGNORECASE)
    if m:
        code = m.group(1).upper().replace("_", "-").replace(" ", "")
        title = _clean_vietnamese_title(m.group(2).strip(" .-_–") or stem)
    else:
        code = stem[:20].upper()
        title = _clean_vietnamese_title(stem)

    module_key = "documents"
    step_code: Optional[str] = None
    bridge = "NONE"

    if any(k in lower for k in ("đào tạo", "dao tao", "đánh giá nội bộ", "danh gia noi bo", "check list")):
        module_key = "audits"
    elif any(k in lower for k in ("vệ sinh", "ve sinh", "côn trùng", "con trung", "nước", "nuoc", "bảo trì", "bao tri", "kho lanh", "kho lạnh", "bao bì", "phu gia")):
        module_key = "prp"
    elif any(k in lower for k in ("sản xuất", "san xuat", "sấy", "say", "luộc", "luoc", "làm nguội", "lam nguoi", "oprp", "ccp", "định lượng", "dinh luong", "đóng gói", "dong goi", "thành phẩm", "thanh pham", "thẩm tra", "tham tra", "nguyên liệu", "nguyen lieu", "kiểm nghiệm", "kiem nghiem")):
        module_key = "haccp"
        if any(k in lower for k in ("luộc", "luoc", "oprp", "ccp", "sấy", "say", "làm nguội", "lam nguoi")):
            bridge = "CCP_LOG"
            step_code = title[:80]
    elif any(k in lower for k in ("không phù hợp", "khong phu hop", "khiếu nại", "khieu nai", "thu hồi", "thu hoi", "sai lệch", "sai lech")):
        module_key = "capa"
        bridge = "NC_CAPA"
    elif any(k in lower for k in ("xem xét", "xem xet", "lãnh đạo", "lanh dao")):
        module_key = "dashboard"
    elif any(k in lower for k in ("nhà cung cấp", "nha cung cap", "truy xuất", "truy xuat")):
        module_key = "documents"

    return code, title, module_key, step_code, bridge


_ENTERPRISE_DIRS: List[Tuple[List[str], str]] = [
    (["NGOCTAM", "NGỌC TÂM"], "260915 Hồ sơ Ngọc Tâm"),
    (["YSBN", "YẾN SÀO"], "261023 Hồ sơ ISO 22000 Yến Sào"),
    (["THANHXUAN", "THANH XUÂN"], "261024 Hồ sơ ISO 22000 Thanh Xuân -V2"),
]


def seed_enterprise_forms(db: Session, workspace_root: Optional[Path] = None, overwrite: bool = False) -> Dict[str, int]:
    """Import DOCX forms from the 3 enterprise folders into TenantFormTemplate."""
    if workspace_root is None:
        workspace_root = Path(__file__).resolve().parents[4]

    tenants = db.query(Tenant).all()
    inserted_counts: Dict[str, int] = {}

    for tenant in tenants:
        tcode_up = (tenant.tenant_code or "").upper()
        tname_up = (tenant.tenant_name or "").upper()
        matched_dir = None
        for keys, folder_name in _ENTERPRISE_DIRS:
            if any(k in tcode_up or k in tname_up for k in keys):
                matched_dir = workspace_root / folder_name
                break
        if not matched_dir or not matched_dir.exists():
            continue

        existing_map = {
            row.form_code: row
            for row in db.query(TenantFormTemplate)
            .filter(TenantFormTemplate.tenant_id == tenant.tenant_id)
            .all()
        }

        added = 0
        for dirpath, _, filenames in sorted(os.walk(matched_dir)):
            if "biểu mẫu" not in dirpath.lower():
                continue
            is_gmp = "7.1" in dirpath or "gmp" in dirpath.lower()
            for fname in sorted(filenames):
                if fname.startswith("~$") or fname.startswith(".") or not fname.lower().endswith(".docx"):
                    continue
                full_path = os.path.join(dirpath, fname)
                code, title, module_key, step_code, bridge = _classify_form(fname, is_gmp=is_gmp)
                existing_tpl = existing_map.get(code)
                if existing_tpl and not overwrite:
                    continue
                try:
                    schema = parse_docx_to_schema(full_path)
                except Exception:
                    schema = {"sections": []}

                if existing_tpl:
                    existing_tpl.title = title
                    existing_tpl.module_key = module_key
                    existing_tpl.process_step_code = step_code
                    existing_tpl.bridge_target = bridge
                    existing_tpl.schema_json = schema
                    existing_tpl.description = f"Biểu mẫu số hóa từ hồ sơ {tenant.tenant_name} ({fname})"
                    added += 1
                else:
                    tpl = TenantFormTemplate(
                        tenant_id=tenant.tenant_id,
                        module_key=module_key,
                        process_step_code=step_code,
                        form_code=code,
                        title=title,
                        description=f"Biểu mẫu số hóa từ hồ sơ {tenant.tenant_name} ({fname})",
                        version="1.0",
                        issue_date="2026",
                        schema_json=schema,
                        bridge_target=bridge,
                        status="ACTIVE",
                        created_by_name="Hệ thống Import ISO",
                    )
                    db.add(tpl)
                    existing_map[code] = tpl
                    added += 1

        inserted_counts[tenant.tenant_code] = added

    db.commit()
    return inserted_counts


if __name__ == "__main__":
    from app.core.database import SessionLocal

    with SessionLocal() as session:
        res = seed_enterprise_forms(session)
        print("Seeded enterprise forms:", res)
