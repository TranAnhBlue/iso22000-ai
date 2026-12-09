"""Unit tests for multi-tenant Dynamic Form Builder, DOCX parser, and Data Bridge."""

import uuid
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.authorization import AuthContext
from app.core.database import Base
from app.modules.capa.models import NonConformance
from app.modules.forms.docx_importer import parse_docx_to_schema
from app.modules.forms.models import TenantFormSubmission, TenantFormTemplate
from app.modules.forms.services import bridge_submission_to_core, evaluate_submission_status
from app.modules.haccp.models import CCPDefinition, CCPMonitoringLog


class _DummyUser:
    user_id = str(uuid.uuid4())
    username = "qa_test"
    full_name = "QA Test"


def _make_sqlite_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(
        bind=engine,
        tables=[
            TenantFormTemplate.__table__,
            TenantFormSubmission.__table__,
            CCPDefinition.__table__,
            CCPMonitoringLog.__table__,
            NonConformance.__table__,
        ],
    )
    return sessionmaker(bind=engine)()


def test_evaluate_table_submission_status_fail_and_pass():
    schema = {
        "sections": [
            {
                "id": "s1",
                "title": "CCP Luộc",
                "fields": [
                    {
                        "id": "tbl",
                        "name": "rows_1",
                        "label": "Bảng luộc",
                        "type": "TABLE",
                        "columns": [
                            {"id": "c1", "name": "temp", "label": "Nhiệt độ", "type": "NUMBER", "min_val": 99},
                            {"id": "c2", "name": "res", "label": "Đánh giá", "type": "SELECT", "options": ["Đạt", "Không đạt"]},
                        ],
                    }
                ],
            }
        ]
    }
    assert evaluate_submission_status(schema, {"rows_1": [{"temp": 101, "res": "Đạt"}]}) == "PASS"
    assert evaluate_submission_status(schema, {"rows_1": [{"temp": 95, "res": "Đạt"}]}) == "FAIL"
    assert evaluate_submission_status(schema, {"rows_1": [{"temp": 100, "res": "Không đạt"}]}) == "FAIL"


def test_data_bridge_creates_ccp_log_and_nc_on_fail():
    db = _make_sqlite_session()
    tid = uuid.uuid4()
    ccp = CCPDefinition(
        tenant_id=tid,
        ccp_code="CCP-01",
        name="Luộc tôm",
        hazard_description="Vi sinh",
        critical_limit=">= 99°C",
        monitoring_frequency="Mỗi mẻ",
        monitoring_method="Nhiệt kế",
        corrective_action_plan="Luộc lại",
        responsible_role="qc",
        status="ACTIVE",
    )
    db.add(ccp)
    db.flush()

    tpl = TenantFormTemplate(
        tenant_id=tid,
        module_key="haccp",
        form_code="BM-13",
        title="Phiếu kiểm soát công đoạn luộc",
        schema_json={"sections": []},
        bridge_target="CCP_LOG",
        status="ACTIVE",
    )
    db.add(tpl)
    db.flush()

    sub = TenantFormSubmission(
        tenant_id=tid,
        template_id=tpl.template_id,
        form_code="BM-13",
        template_title=tpl.title,
        template_version="1.0",
        schema_snapshot_json={},
        values_json={"rows_1": [{"batch": "LOT-99", "temp": 92}]},
        overall_status="FAIL",
        submitted_by_name="QC An Giang",
    )
    db.add(sub)
    db.flush()

    u = _DummyUser()
    ctx = AuthContext(
        user=u,
        user_id=u.user_id,
        username=u.username,
        tenant_id=str(tid),
        roles=["qa_lead"],
        permissions=set(),
    )
    bridged_id = bridge_submission_to_core(db, ctx, tpl, sub)
    db.commit()

    assert bridged_id is not None
    assert db.query(CCPMonitoringLog).filter(CCPMonitoringLog.tenant_id == tid).count() == 1
    assert db.query(NonConformance).filter(NonConformance.tenant_id == tid).count() == 1


def test_parse_real_docx_form_schema():
    sample = (
        Path(__file__).resolve().parents[2]
        / "260915 Hồ sơ Ngọc Tâm"
        / "7. Biểu mẫu"
        / "BM-14 – Phiếu giám sát OPRP-CCP.docx"
    )
    if sample.exists():
        schema = parse_docx_to_schema(str(sample))
        assert "sections" in schema
        assert len(schema["sections"]) >= 1
        has_table = any(
            f.get("type") == "TABLE"
            for s in schema["sections"]
            for f in s.get("fields", [])
        )
        assert has_table
