"""SQLAlchemy models for multi-tenant dynamic Form Builder templates & submissions."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Optional

from sqlalchemy import DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.core.database import Base

_JSON_TYPE = JSONB().with_variant(JSON(), "sqlite")


class TenantFormTemplate(Base):
    __tablename__ = "tenant_form_templates"

    template_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), index=True, nullable=True
    )
    module_key: Mapped[str] = mapped_column(
        String(40), index=True, nullable=False, default="haccp"
    )  # documents | prp | haccp | capa | audits | dashboard
    process_step_code: Mapped[Optional[str]] = mapped_column(
        String(120), index=True, nullable=True
    )
    form_code: Mapped[str] = mapped_column(String(60), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    version: Mapped[str] = mapped_column(String(20), nullable=False, default="1.0")
    issue_date: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    schema_json: Mapped[Any] = mapped_column(_JSON_TYPE, nullable=False, default=dict)
    bridge_target: Mapped[str] = mapped_column(
        String(40), nullable=False, default="NONE"
    )  # NONE | CCP_LOG | NC_CAPA
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ACTIVE"
    )  # ACTIVE | DRAFT | ARCHIVED
    created_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    created_by_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    submissions = relationship(
        "TenantFormSubmission",
        back_populates="template",
        cascade="all, delete-orphan",
    )


class TenantFormSubmission(Base):
    __tablename__ = "tenant_form_submissions"

    submission_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), index=True, nullable=True
    )
    template_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenant_form_templates.template_id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    form_code: Mapped[str] = mapped_column(String(60), nullable=False)
    template_title: Mapped[str] = mapped_column(String(255), nullable=False)
    template_version: Mapped[str] = mapped_column(String(20), nullable=False, default="1.0")
    schema_snapshot_json: Mapped[Any] = mapped_column(_JSON_TYPE, nullable=False, default=dict)
    values_json: Mapped[Any] = mapped_column(_JSON_TYPE, nullable=False, default=dict)
    overall_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="SUBMITTED"
    )  # SUBMITTED | PASS | WARNING | FAIL
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    bridged_record_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    submitted_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    submitted_by_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    template = relationship("TenantFormTemplate", back_populates="submissions")
