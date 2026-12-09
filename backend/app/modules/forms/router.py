"""API Router for multi-tenant Form Builder templates & submissions."""

from __future__ import annotations

import uuid
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.authorization import AuthContext
from app.core.database import get_db
from app.core.dependencies import get_auth_context, require_permissions
from app.core.repository import TenantRepository, parse_tenant_uuid, scope_query_by_tenant
from app.modules.forms.models import TenantFormSubmission, TenantFormTemplate
from app.modules.forms.schemas import (
    TenantFormSubmissionCreate,
    TenantFormSubmissionOut,
    TenantFormTemplateCreate,
    TenantFormTemplateOut,
    TenantFormTemplateUpdate,
)
from app.modules.forms.services import (
    bridge_submission_to_core,
    evaluate_submission_status,
    get_submission_counts_by_template,
)
from app.modules.forms.docx_importer import seed_enterprise_forms

router = APIRouter(prefix="/forms", tags=["Dynamic Form Builder"])


def _to_template_out(t: TenantFormTemplate, count: int = 0) -> TenantFormTemplateOut:
    return TenantFormTemplateOut(
        template_id=t.template_id,
        tenant_id=t.tenant_id,
        module_key=t.module_key,
        process_step_code=t.process_step_code,
        form_code=t.form_code,
        title=t.title,
        description=t.description,
        version=t.version,
        issue_date=t.issue_date,
        schema_json=t.schema_json or {},
        bridge_target=t.bridge_target or "NONE",
        status=t.status,
        created_by_name=t.created_by_name,
        created_at=t.created_at,
        updated_at=t.updated_at,
        submission_count=count,
    )


@router.get("/templates", response_model=List[TenantFormTemplateOut])
def list_form_templates(
    module_key: Optional[str] = None,
    process_step_code: Optional[str] = None,
    status_filter: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    query = scope_query_by_tenant(
        db.query(TenantFormTemplate), TenantFormTemplate, ctx
    ).order_by(TenantFormTemplate.form_code.asc(), TenantFormTemplate.created_at.desc())

    if module_key and module_key != "ALL":
        query = query.filter(TenantFormTemplate.module_key == module_key)
    if process_step_code:
        query = query.filter(TenantFormTemplate.process_step_code == process_step_code)
    if status_filter and status_filter != "ALL":
        query = query.filter(TenantFormTemplate.status == status_filter)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                TenantFormTemplate.form_code.ilike(like),
                TenantFormTemplate.title.ilike(like),
                TenantFormTemplate.process_step_code.ilike(like),
            )
        )

    templates = query.all()
    counts = get_submission_counts_by_template(db, [t.template_id for t in templates])
    return [_to_template_out(t, counts.get(t.template_id, 0)) for t in templates]


@router.post(
    "/templates",
    response_model=TenantFormTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
def create_form_template(
    payload: TenantFormTemplateCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "document:create", "tenant:manage")),
):
    tid = parse_tenant_uuid(ctx)
    tpl = TenantFormTemplate(
        tenant_id=tid,
        module_key=payload.module_key.strip().lower(),
        process_step_code=payload.process_step_code.strip() if payload.process_step_code else None,
        form_code=payload.form_code.strip(),
        title=payload.title.strip(),
        description=payload.description,
        version=payload.version.strip() or "1.0",
        issue_date=payload.issue_date,
        schema_json=payload.schema_json or {},
        bridge_target=(payload.bridge_target or "NONE").upper(),
        status=(payload.status or "ACTIVE").upper(),
        created_by_id=uuid.UUID(str(ctx.user.user_id)) if getattr(ctx.user, "user_id", None) else None,
        created_by_name=getattr(ctx.user, "full_name", None) or getattr(ctx.user, "username", None),
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return _to_template_out(tpl, 0)


@router.put("/templates/{template_id}", response_model=TenantFormTemplateOut)
def update_form_template(
    template_id: UUID,
    payload: TenantFormTemplateUpdate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "document:create", "tenant:manage")),
):
    repo = TenantRepository(db, TenantFormTemplate, ctx)
    tpl = repo.get_or_404("template_id", template_id, "Không tìm thấy biểu mẫu.")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k in ("module_key",) and isinstance(v, str):
            v = v.strip().lower()
        elif k in ("bridge_target", "status") and isinstance(v, str):
            v = v.strip().upper()
        elif k in ("form_code", "title", "version") and isinstance(v, str):
            v = v.strip()
        setattr(tpl, k, v)

    db.commit()
    db.refresh(tpl)
    counts = get_submission_counts_by_template(db, [tpl.template_id])
    return _to_template_out(tpl, counts.get(tpl.template_id, 0))


@router.post("/templates/{template_id}/duplicate", response_model=TenantFormTemplateOut)
def duplicate_form_template(
    template_id: UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "document:create", "tenant:manage")),
):
    repo = TenantRepository(db, TenantFormTemplate, ctx)
    src = repo.get_or_404("template_id", template_id, "Không tìm thấy biểu mẫu nguồn.")
    clone = TenantFormTemplate(
        tenant_id=parse_tenant_uuid(ctx) or src.tenant_id,
        module_key=src.module_key,
        process_step_code=src.process_step_code,
        form_code=f"{src.form_code}-COPY",
        title=f"{src.title} (Bản sao)",
        description=src.description,
        version="1.0",
        issue_date=src.issue_date,
        schema_json=src.schema_json,
        bridge_target=src.bridge_target,
        status="DRAFT",
        created_by_id=uuid.UUID(str(ctx.user.user_id)) if getattr(ctx.user, "user_id", None) else None,
        created_by_name=getattr(ctx.user, "full_name", None) or getattr(ctx.user, "username", None),
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return _to_template_out(clone, 0)


@router.delete("/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_form_template(
    template_id: UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "document:create", "tenant:manage")),
):
    repo = TenantRepository(db, TenantFormTemplate, ctx)
    tpl = repo.get_or_404("template_id", template_id, "Không tìm thấy biểu mẫu.")
    db.delete(tpl)
    db.commit()
    return None


@router.get("/submissions", response_model=List[TenantFormSubmissionOut])
def list_form_submissions(
    template_id: Optional[UUID] = None,
    module_key: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    query = scope_query_by_tenant(
        db.query(TenantFormSubmission), TenantFormSubmission, ctx
    )
    if template_id:
        query = query.filter(TenantFormSubmission.template_id == template_id)
    if module_key and module_key != "ALL":
        query = query.join(
            TenantFormTemplate,
            TenantFormTemplate.template_id == TenantFormSubmission.template_id,
        ).filter(TenantFormTemplate.module_key == module_key)
    if status_filter and status_filter != "ALL":
        query = query.filter(TenantFormSubmission.overall_status == status_filter)

    return query.order_by(TenantFormSubmission.submitted_at.desc()).limit(200).all()


@router.post(
    "/submissions",
    response_model=TenantFormSubmissionOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_form_record(
    payload: TenantFormSubmissionCreate,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_auth_context),
):
    repo = TenantRepository(db, TenantFormTemplate, ctx)
    tpl = repo.get_or_404("template_id", payload.template_id, "Không tìm thấy biểu mẫu để nộp.")

    computed_status = evaluate_submission_status(
        tpl.schema_json or {},
        payload.values_json or {},
        payload.overall_status,
    )
    sub = TenantFormSubmission(
        tenant_id=parse_tenant_uuid(ctx) or tpl.tenant_id,
        template_id=tpl.template_id,
        form_code=tpl.form_code,
        template_title=tpl.title,
        template_version=tpl.version,
        schema_snapshot_json=tpl.schema_json or {},
        values_json=payload.values_json or {},
        overall_status=computed_status,
        notes=payload.notes,
        submitted_by_id=uuid.UUID(str(ctx.user.user_id)) if getattr(ctx.user, "user_id", None) else None,
        submitted_by_name=getattr(ctx.user, "full_name", None) or getattr(ctx.user, "username", None),
    )
    db.add(sub)
    db.flush()

    bridged_id = bridge_submission_to_core(db, ctx, tpl, sub)
    if bridged_id:
        sub.bridged_record_id = bridged_id

    db.commit()
    db.refresh(sub)
    return sub


@router.delete("/submissions/{submission_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_form_submission(
    submission_id: UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "document:create", "tenant:manage")),
):
    repo = TenantRepository(db, TenantFormSubmission, ctx)
    sub = repo.get_or_404("submission_id", submission_id, "Không tìm thấy phiếu đã nộp.")
    db.delete(sub)
    db.commit()
    return None


@router.post("/seed-enterprise-forms")
def trigger_seed_enterprise_forms(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(require_permissions("haccp:manage", "tenant:manage")),
):
    counts = seed_enterprise_forms(db)
    return {"status": "ok", "imported": counts}
