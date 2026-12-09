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


def _slugify(text: str, fallback: str = "field") -> str:
    s = re.sub(r"[^a-zA-Z0-9_]+", "_", text.strip().lower()).strip("_")
    return (s[:48] if s else fallback)


def _infer_col_type(header: str) -> tuple[str, Optional[str]]:
    h = header.lower()
    if any(k in h for k in ("đánh giá", "đ/k", "kết quả", "đạt", "trạng thái")):
        return "SELECT", None
    if any(k in h for k in ("nhiệt độ", "°c", "độ c")):
        return "NUMBER", "°C"
    if any(k in h for k in ("thời gian", "phút")) and "giờ" not in h:
        return "NUMBER", "phút"
    if "brix" in h:
        return "NUMBER", "°Brix"
    if "ph" in h and len(h) <= 20:
        return "NUMBER", "pH"
    if any(k in h for k in ("trọng lượng", "khối lượng", "số lượng", "số lít", "thể tích", "tỷ lệ", "nồng độ")):
        return "NUMBER", None
    if "ngày" in h:
        return "DATE", None
    if "giờ" in h:
        return "TIME", None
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
                        "required": False,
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
                    {"id": "f_batch", "name": "batch_number", "label": "Mã lô / Đối tượng", "type": "TEXT", "required": False},
                    {"id": "f_result", "name": "result_status", "label": "Kết quả đánh giá", "type": "SELECT", "options": ["Đạt", "Không đạt"], "required": True},
                    {"id": "f_notes", "name": "notes", "label": "Ghi chú chi tiết", "type": "TEXTAREA", "required": False},
                ],
            }
        )

    return {"sections": sections}


def _classify_form(filename: str, is_gmp: bool = False) -> Tuple[str, str, str, Optional[str], str]:
    """Return (form_code, title, module_key, process_step_code, bridge_target)."""
    stem = Path(filename).stem
    lower = stem.lower()

    if is_gmp:
        m = re.match(r"^(\d+)\.\s*(.+)$", stem)
        if m:
            num = m.group(1).zfill(2)
            code = f"GMP-{num}"
            title = m.group(2).strip()
        else:
            code = "GMP-SP"
            title = stem
        return code, title, "haccp", title[:80], "CCP_LOG"

    m = re.match(r"^(BM[-_ ]?\d+)[._\-–\s]*(.*)$", stem, re.IGNORECASE)
    if m:
        code = m.group(1).upper().replace("_", "-").replace(" ", "")
        title = m.group(2).strip(" .-_–") or stem
    else:
        code = stem[:20].upper()
        title = stem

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

        existing_codes = {
            row[0]
            for row in db.query(TenantFormTemplate.form_code)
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
                if code in existing_codes and not overwrite:
                    continue
                try:
                    schema = parse_docx_to_schema(full_path)
                except Exception:
                    schema = {"sections": []}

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
                existing_codes.add(code)
                added += 1

        inserted_counts[tenant.tenant_code] = added

    db.commit()
    return inserted_counts


if __name__ == "__main__":
    from app.core.database import SessionLocal

    with SessionLocal() as session:
        res = seed_enterprise_forms(session)
        print("Seeded enterprise forms:", res)
