import uuid
from datetime import datetime
from typing import Any, Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func
from app.core.database import Base


class OcrJob(Base):
    """Tác vụ OCR bóc tách số liệu từ ảnh chụp sổ nhật ký hiện trường."""
    __tablename__ = "ocr_jobs"

    job_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    ccp_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ccp_definitions.ccp_id", ondelete="CASCADE"), nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    raw_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="EXTRACTED", nullable=False)  # QUEUED, EXTRACTED, CONFIRMED, FAILED
    extracted_fields: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    suspect_fields: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    confidence: Mapped[Optional[float]] = mapped_column(Numeric(5, 4), nullable=True)
    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    verified_by: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    confirmed_log_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SourceConnector(Base):
    """Cấu hình adapter đồng bộ dữ liệu từ phần mềm / cảm biến của DN."""
    __tablename__ = "source_connectors"

    connector_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    source_code: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    source_name: Mapped[str] = mapped_column(String(255), nullable=False)
    endpoint_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    unit_mapping: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    last_checkpoint: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="ACTIVE", nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ModelVersion(Base):
    """Phiên bản mô hình dự báo xu hướng CCP."""
    __tablename__ = "model_versions"

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    version: Mapped[str] = mapped_column(String(30), nullable=False)
    dataset_tag: Mapped[str] = mapped_column(String(30), default="PRODUCTION", nullable=False)
    metrics: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PredictionRecord(Base):
    """Kết quả dự báo sớm xu hướng vượt ngưỡng CCP (FR-HCP-PRED-003)."""
    __tablename__ = "predictions"

    prediction_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    ccp_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ccp_definitions.ccp_id", ondelete="CASCADE"), nullable=False)
    model_version: Mapped[str] = mapped_column(String(30), nullable=False)
    input_last_time: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    predicted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())
    predicted_breach: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    predicted_value: Mapped[Optional[float]] = mapped_column(Numeric(8, 2), nullable=True)
    lead_time_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    dataset_tag: Mapped[str] = mapped_column(String(30), default="PRODUCTION", nullable=False)


class ApprovedDocumentChunk(Base):
    """Chỉ mục RAG chỉ chứa các đoạn từ SOP/tài liệu đang EFFECTIVE của đúng DN."""
    __tablename__ = "approved_document_chunks"

    chunk_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True, nullable=False)
    doc_code: Mapped[str] = mapped_column(String(50), nullable=False)
    doc_title: Mapped[str] = mapped_column(String(255), nullable=False)
    version: Mapped[str] = mapped_column(String(20), nullable=False)
    chunk_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    chunk_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding_json: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AISuggestion(Base):
    """Nhật ký gợi ý từ SLM + RAG (BR-AI-101)."""
    __tablename__ = "ai_suggestions"

    suggestion_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    task_type: Mapped[str] = mapped_column(String(50), default="SOP_QA", nullable=False)
    target_entity_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    target_entity_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    prompt_text: Mapped[str] = mapped_column(Text, nullable=False)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)
    citations: Mapped[Optional[Any]] = mapped_column(JSONB, nullable=True)
    model_version: Mapped[str] = mapped_column(String(50), default="slm-rag-v1", nullable=False)
    has_sufficient_evidence: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AIDecision(Base):
    """Nhật ký quyết định của người dùng đối với gợi ý AI (ACCEPT / EDIT / REJECT)."""
    __tablename__ = "ai_decisions"

    decision_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), index=True, nullable=True)
    suggestion_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ai_suggestions.suggestion_id", ondelete="CASCADE"), nullable=False)
    decision: Mapped[str] = mapped_column(String(20), nullable=False)  # ACCEPT, EDIT, REJECT
    target_version: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    edited_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decided_by: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), nullable=True)
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())
