import uuid
from datetime import date, datetime, timezone
from types import SimpleNamespace

from app.core.authorization import AuthContext
from app.modules.dashboard.router import get_executive_alerts


class _FakeQuery:
    def __init__(self, rows):
        self._rows = rows

    def filter(self, *args, **kwargs):
        return self

    def order_by(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def all(self):
        return self._rows


class _FakeDB:
    def __init__(self, mapping):
        self.mapping = mapping

    def query(self, model):
        return _FakeQuery(self.mapping.get(model.__name__, []))


def test_executive_alerts_rbac_by_role():
    uid = uuid.uuid4()
    tid = uuid.uuid4()
    fake_db = _FakeDB(
        {
            "NonConformance": [
                SimpleNamespace(
                    nc_id=uuid.uuid4(),
                    nc_number="NC-01",
                    title="Nhiệt độ cao",
                    severity="CRITICAL",
                    occurred_location="Kho lạnh",
                    occurred_date=date.today(),
                    status="OPEN",
                )
            ],
            "CCPMonitoringLog": [
                SimpleNamespace(
                    log_id=uuid.uuid4(),
                    batch_number="LOT-01",
                    measured_value=-15.0,
                    unit="°C",
                    deviation_action="Cô lập",
                    status="CRITICAL",
                    created_at=datetime.now(timezone.utc),
                )
            ],
            "InternalAudit": [
                SimpleNamespace(
                    audit_id=uuid.uuid4(),
                    audit_code="IA-01",
                    title="ĐGNB Q4",
                    audited_dept="Sản xuất",
                    start_date=date.today(),
                    status="IN_PROGRESS",
                )
            ],
            "HealthDeclarationRecord": [
                SimpleNamespace(
                    declaration_id=uuid.uuid4(),
                    employee_name="Nguyễn Văn A",
                    employee_code="NV01",
                    department="Sản xuất",
                    body_temperature=38.2,
                    shift_date=date.today(),
                )
            ],
            "Document": [
                SimpleNamespace(
                    document_id=uuid.uuid4(),
                    doc_code="SOP-01",
                    doc_title="Vệ sinh tay",
                    department="QA",
                )
            ],
        }
    )

    def _ctx(role):
        return AuthContext(
            user=SimpleNamespace(user_id=uid, department="QA"),
            user_id=uid,
            username=f"user_{role}",
            roles=[role],
            permissions=set(),
            tenant_id=str(tid),
            is_platform_admin=(role == "platform_admin"),
        )

    op_cats = {a.category for a in get_executive_alerts(db=fake_db, ctx=_ctx("operator"))}
    assert op_cats == {"CAPA", "CCP", "HEALTH"}

    aud_cats = {a.category for a in get_executive_alerts(db=fake_db, ctx=_ctx("internal_auditor"))}
    assert aud_cats == {"CAPA", "DOCUMENT", "AUDIT"}

    tr_cats = {a.category for a in get_executive_alerts(db=fake_db, ctx=_ctx("trainer"))}
    assert tr_cats == {"HEALTH", "AUDIT"}

    assert get_executive_alerts(db=fake_db, ctx=_ctx("pending_assignment")) == []

    admin_cats = {a.category for a in get_executive_alerts(db=fake_db, ctx=_ctx("platform_admin"))}
    assert admin_cats == {"CAPA", "CCP", "HEALTH", "DOCUMENT", "AUDIT"}
