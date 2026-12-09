"""Pydantic schemas for dynamic Tenant Form Builder templates & submissions."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class TenantFormTemplateCreate(BaseModel):
    module_key: str = Field(..., min_length=2, max_length=40)
    process_step_code: Optional[str] = Field(default=None, max_length=120)
    form_code: str = Field(..., min_length=1, max_length=60)
    title: str = Field(..., min_length=2, max_length=255)
    description: Optional[str] = None
    version: str = Field(default="1.0", max_length=20)
    issue_date: Optional[str] = Field(default=None, max_length=30)
    schema_json: Dict[str, Any] = Field(default_factory=dict)
    bridge_target: str = Field(default="NONE", max_length=40)
    status: str = Field(default="ACTIVE", max_length=20)


class TenantFormTemplateUpdate(BaseModel):
    module_key: Optional[str] = Field(default=None, max_length=40)
    process_step_code: Optional[str] = Field(default=None, max_length=120)
    form_code: Optional[str] = Field(default=None, max_length=60)
    title: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = None
    version: Optional[str] = Field(default=None, max_length=20)
    issue_date: Optional[str] = Field(default=None, max_length=30)
    schema_json: Optional[Dict[str, Any]] = None
    bridge_target: Optional[str] = Field(default=None, max_length=40)
    status: Optional[str] = Field(default=None, max_length=20)


class TenantFormTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    template_id: UUID
    tenant_id: Optional[UUID] = None
    module_key: str
    process_step_code: Optional[str] = None
    form_code: str
    title: str
    description: Optional[str] = None
    version: str
    issue_date: Optional[str] = None
    schema_json: Dict[str, Any]
    bridge_target: str
    status: str
    created_by_name: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    submission_count: int = 0


class TenantFormSubmissionCreate(BaseModel):
    template_id: UUID
    values_json: Dict[str, Any] = Field(default_factory=dict)
    overall_status: Optional[str] = Field(default=None, max_length=30)
    notes: Optional[str] = None


class TenantFormSubmissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    submission_id: UUID
    tenant_id: Optional[UUID] = None
    template_id: UUID
    form_code: str
    template_title: str
    template_version: str
    schema_snapshot_json: Dict[str, Any]
    values_json: Dict[str, Any]
    overall_status: str
    notes: Optional[str] = None
    bridged_record_id: Optional[str] = None
    submitted_by_name: Optional[str] = None
    submitted_at: Optional[datetime] = None
