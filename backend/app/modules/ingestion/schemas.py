from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class OcrJobCreate(BaseModel):
    ccp_id: UUID
    image_url: Optional[str] = None
    raw_text: Optional[str] = None
    batch_number_hint: Optional[str] = None


class OcrJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    job_id: UUID
    ccp_id: UUID
    status: str
    extracted_fields: Optional[Dict[str, Any]] = None
    suspect_fields: Optional[List[str]] = None
    confidence: Optional[float] = None
    confirmed_log_id: Optional[UUID] = None
    error_message: Optional[str] = None
    created_at: Optional[datetime] = None


class OcrJobConfirmRequest(BaseModel):
    batch_number: str
    measured_value: float
    unit: str = "°C"
    test_time: Optional[datetime] = None
    reason: Optional[str] = None
    deviation_action: Optional[str] = None


class AdapterMeasurementIn(BaseModel):
    source_code: str = Field(..., max_length=50)
    source_record_id: str = Field(..., max_length=128)
    ccp_id: Optional[UUID] = None
    ccp_code: Optional[str] = None
    batch_number: str
    measured_value: float
    unit: str = "°C"
    test_time: Optional[datetime] = None
    material_source: Optional[str] = None
    material_lot_code: Optional[str] = None
    device_code: Optional[str] = None
    dataset_tag: str = "PRODUCTION"


class PredictionReplayPoint(BaseModel):
    test_time: datetime
    measured_value: float
    actual_breach: bool = False


class PredictionReplayRequest(BaseModel):
    points: List[PredictionReplayPoint]
    horizon_minutes: int = 60
    dataset_tag: str = "SIMULATION"


class PredictionReplayResponse(BaseModel):
    ccp_id: UUID
    model_version: str
    total_points: int
    true_positives: int
    false_positives: int
    false_negatives: int
    early_warning_rate: float
    avg_lead_time_minutes: Optional[float] = None


class DocumentIndexRequest(BaseModel):
    doc_code: str
    doc_title: str
    version: str
    content: str
    is_effective: bool = True


class AISuggestionRequest(BaseModel):
    prompt: str = Field(..., min_length=2)
    task_type: str = "SOP_QA"
    target_entity_type: Optional[str] = None
    target_entity_id: Optional[str] = None


class AISuggestionOut(BaseModel):
    suggestion_id: UUID
    answer: str
    citations: List[Dict[str, Any]]
    model_version: str
    has_sufficient_evidence: bool
    is_suggestion: bool = True


class AIDecisionRequest(BaseModel):
    decision: str  # ACCEPT | EDIT | REJECT
    target_version: Optional[str] = None
    edited_text: Optional[str] = None
    reason: Optional[str] = None
