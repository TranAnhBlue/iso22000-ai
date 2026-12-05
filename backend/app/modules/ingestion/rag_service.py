"""Tenant-isolated RAG indexing & suggestion service over EFFECTIVE SOPs (FR-AI-SUG-001)."""

from __future__ import annotations

import re
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.modules.ingestion.models import ApprovedDocumentChunk, AISuggestion


def index_document_chunks(
    db: Session,
    *,
    tenant_id: Optional[uuid.UUID],
    document_id: uuid.UUID,
    doc_code: str,
    doc_title: str,
    version: str,
    content: str,
    is_effective: bool = True,
) -> int:
    """
    Update RAG index for a document. If is_effective is False (e.g. SUPERSEDED/OBSOLETE),
    deactivate all chunks for that document so stale SOPs are never cited.
    """
    db.query(ApprovedDocumentChunk).filter(
        ApprovedDocumentChunk.document_id == document_id
    ).update({"is_active": False})

    if not is_effective or not content or not content.strip():
        db.commit()
        return 0

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", content.strip()) if p.strip()]
    if not paragraphs:
        paragraphs = [content.strip()]

    for idx, chunk_text in enumerate(paragraphs):
        db.add(
            ApprovedDocumentChunk(
                tenant_id=tenant_id,
                document_id=document_id,
                doc_code=doc_code,
                doc_title=doc_title,
                version=version,
                chunk_index=idx,
                chunk_text=chunk_text,
                is_active=True,
            )
        )
    db.commit()
    return len(paragraphs)


def query_rag_suggestion(
    db: Session,
    *,
    tenant_id: Optional[uuid.UUID],
    user_id: Optional[uuid.UUID],
    prompt: str,
    task_type: str = "SOP_QA",
    target_entity_type: Optional[str] = None,
    target_entity_id: Optional[str] = None,
) -> AISuggestion:
    """
    Retrieve only active EFFECTIVE chunks belonging to the current tenant.
    Never fabricates citations when no approved chunk matches.
    """
    q = db.query(ApprovedDocumentChunk).filter(ApprovedDocumentChunk.is_active.is_(True))
    if tenant_id is not None:
        q = q.filter(ApprovedDocumentChunk.tenant_id == tenant_id)

    chunks = q.all()
    tokens = [t for t in re.findall(r"\w+", prompt.lower()) if len(t) >= 2]

    scored: List[tuple[int, ApprovedDocumentChunk]] = []
    for ch in chunks:
        haystack = f"{ch.doc_code} {ch.doc_title} {ch.chunk_text}".lower()
        score = sum(1 for tok in tokens if tok in haystack)
        if score > 0:
            scored.append((score, ch))

    scored.sort(key=lambda item: item[0], reverse=True)
    top = [ch for _, ch in scored[:3]]

    if not top:
        answer = (
            "Chưa đủ căn cứ từ tài liệu đã ban hành (EFFECTIVE) trong phạm vi doanh nghiệp. "
            "Vui lòng kiểm tra lại SOP hiệu lực hoặc bổ sung tài liệu nguồn."
        )
        citations: List[Dict[str, Any]] = []
        sufficient = False
    else:
        citations = [
            {
                "document_id": str(ch.document_id),
                "doc_code": ch.doc_code,
                "doc_title": ch.doc_title,
                "version": ch.version,
                "chunk_index": ch.chunk_index,
                "excerpt": ch.chunk_text[:280],
            }
            for ch in top
        ]
        summary_lines = [f"- [{c['doc_code']} v{c['version']}] {c['excerpt']}" for c in citations]
        answer = "Gợi ý dựa trên tài liệu đã ban hành:\n" + "\n".join(summary_lines)
        sufficient = True

    suggestion = AISuggestion(
        tenant_id=tenant_id,
        user_id=user_id,
        task_type=task_type,
        target_entity_type=target_entity_type,
        target_entity_id=target_entity_id,
        prompt_text=prompt,
        answer_text=answer,
        citations=citations,
        model_version="slm-rag-v1",
        has_sufficient_evidence=sufficient,
    )
    db.add(suggestion)
    db.commit()
    db.refresh(suggestion)
    return suggestion
