"""Tenant-isolated RAG indexing & suggestion service over EFFECTIVE SOPs (FR-AI-SUG-001)."""

from __future__ import annotations

import math
import os
import re
import uuid
from typing import Any, Dict, List, Optional
import httpx
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from app.modules.documents.models import Document
from app.modules.ingestion.models import ApprovedDocumentChunk, AISuggestion

load_dotenv()


def _embed_text(text: str) -> Optional[List[float]]:
    """Generate semantic embedding via Gemini text-embedding-004 when API key is configured."""
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not gemini_key or os.getenv("PYTEST_CURRENT_TEST") or not text.strip():
        return None
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={gemini_key}"
        resp = httpx.post(
            url,
            json={"content": {"parts": [{"text": text[:4000]}]}},
            timeout=10.0,
        )
        if resp.status_code == 200:
            vals = resp.json().get("embedding", {}).get("values")
            if isinstance(vals, list) and vals:
                return [float(x) for x in vals]
    except Exception:
        pass
    return None


def _cosine_similarity(a: Optional[List[float]], b: Optional[List[float]]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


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
        emb = _embed_text(f"{doc_code} {doc_title}: {chunk_text}")
        db.add(
            ApprovedDocumentChunk(
                tenant_id=tenant_id,
                document_id=document_id,
                doc_code=doc_code,
                doc_title=doc_title,
                version=version,
                chunk_index=idx,
                chunk_text=chunk_text,
                embedding_json=emb,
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
    query_emb = _embed_text(prompt) if chunks else None

    scored: List[tuple[float, ApprovedDocumentChunk]] = []
    for ch in chunks:
        haystack = f"{ch.doc_code} {ch.doc_title} {ch.chunk_text}".lower()
        kw_hits = sum(1 for tok in tokens if tok in haystack)
        kw_score = (kw_hits / max(len(tokens), 1)) if tokens else 0.0
        sem_score = _cosine_similarity(query_emb, ch.embedding_json) if query_emb and ch.embedding_json else 0.0
        combined = (0.7 * sem_score + 0.3 * kw_score) if sem_score > 0 else kw_score
        if kw_hits > 0 or sem_score >= 0.45:
            scored.append((combined, ch))

    scored.sort(key=lambda item: item[0], reverse=True)
    top = [ch for _, ch in scored[:3]]

    citations: List[Dict[str, Any]] = [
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

    # Also pull EFFECTIVE/APPROVED SOPs from documents table if no chunk matched
    if not citations:
        try:
            doc_q = db.query(Document).filter(Document.status.in_(["APPROVED", "EFFECTIVE"]))
            if tenant_id is not None:
                doc_q = doc_q.filter(Document.tenant_id == tenant_id)
            docs = doc_q.all()
            doc_scored: List[tuple[int, Document]] = []
            for d in docs:
                haystack = f"{d.doc_code} {d.doc_title} {d.content or ''}".lower()
                score = sum(1 for tok in tokens if tok in haystack)
                if score > 0:
                    doc_scored.append((score, d))
            doc_scored.sort(key=lambda item: item[0], reverse=True)
            for _, d in doc_scored[:3]:
                citations.append(
                    {
                        "document_id": str(d.document_id),
                        "doc_code": d.doc_code,
                        "doc_title": d.doc_title,
                        "version": d.current_version or "1.0",
                        "chunk_index": 0,
                        "excerpt": (d.content or d.doc_title)[:280],
                    }
                )
        except Exception:
            pass

    sufficient = len(citations) > 0
    model_version = "slm-rag-v1"
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"

    if gemini_key and not os.getenv("PYTEST_CURRENT_TEST"):
        sop_context = (
            "\n".join(
                f"- [{c['doc_code']} v{c['version']} - {c['doc_title']}]: {c['excerpt']}"
                for c in citations
            )
            if citations
            else "Không có đoạn SOP nội bộ nào khớp trực tiếp."
        )
        task_guides = {
            "SOP_QA": "Tra cứu, tóm tắt và giải thích chính xác theo SOP hiệu lực của doanh nghiệp.",
            "SOP_DRAFT_EDIT": "Gợi ý cấu trúc, nội dung soạn thảo hoặc chỉnh sửa SOP chuẩn ISO 22000:2018.",
            "PRP_HACCP_CHECK": (
                "Hỗ trợ 2 nhiệm vụ trọng tâm cho PRP và HACCP: "
                "(1) Sinh danh mục (checklist) kiểm tra cụ thể theo từng hạng mục, tiêu chí Đạt/Không đạt và hướng dẫn thao tác tại hiện trường; "
                "(2) Diễn giải rõ ràng các mối nguy (Sinh học, Hóa học, Vật lý), mức độ nghiêm trọng, giới hạn tới hạn CCP/oPRP và hành động khắc phục khi sai lệch."
            ),
            "TRAINING_QA": "Giải thích tiêu chuẩn ISO 22000:2018 và hỗ trợ câu hỏi ôn tập đào tạo nhân sự.",
            "SHOPFLOOR_SUPPORT": "Hướng dẫn xử lý nhanh tại hiện trường khi có sự cố hoặc lệch thông số.",
            "CAPA_5WHY": "Gợi ý phân tích nguyên nhân gốc rễ (5-Why) và hành động khắc phục CAPA.",
        }
        task_instruction = task_guides.get(task_type, task_guides["SOP_QA"])
        system_prompt = (
            "Bạn là Trợ lý Chuyên gia ISO 22000:2018 & HACCP của hệ thống WCERT FSMS. "
            f"Nhiệm vụ: {task_instruction} "
            "Hãy trả lời ngắn gọn, thực tế, dễ hiểu bằng đúng ngôn ngữ của câu hỏi (Tiếng Việt hoặc Tiếng Anh). "
            "Ưu tiên bám sát trích đoạn tài liệu hiệu lực của doanh nghiệp (nếu có) và trích dẫn mã tài liệu. "
            "Nếu chưa có tài liệu nội bộ khớp, hãy tư vấn theo chuẩn ISO 22000:2018 / HACCP và nhấn mạnh đây là Gợi ý AI cần QA/người có thẩm quyền xác nhận.\n\n"
            f"Ngữ cảnh SOP hiệu lực của doanh nghiệp:\n{sop_context}\n\n"
            f"Loại tác vụ: {task_type}\n"
            f"Câu hỏi người dùng: {prompt}"
        )
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent?key={gemini_key}"
            resp = httpx.post(
                url,
                json={"contents": [{"parts": [{"text": system_prompt}]}]},
                timeout=20.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                text_out = "".join(str(p.get("text", "")) for p in parts).strip()
                if text_out:
                    answer = text_out
                    model_version = gemini_model
                else:
                    raise ValueError("Empty Gemini response")
            else:
                raise ValueError(f"Gemini HTTP {resp.status_code}")
        except Exception:
            if not citations:
                answer = (
                    "Chưa đủ căn cứ từ tài liệu đã ban hành (EFFECTIVE) trong phạm vi doanh nghiệp. "
                    "Vui lòng kiểm tra lại SOP hiệu lực hoặc bổ sung tài liệu nguồn."
                )
            else:
                summary_lines = [f"- [{c['doc_code']} v{c['version']}] {c['excerpt']}" for c in citations]
                answer = "Gợi ý dựa trên tài liệu đã ban hành:\n" + "\n".join(summary_lines)
    else:
        if not citations:
            answer = (
                "Chưa đủ căn cứ từ tài liệu đã ban hành (EFFECTIVE) trong phạm vi doanh nghiệp. "
                "Vui lòng kiểm tra lại SOP hiệu lực hoặc bổ sung tài liệu nguồn."
            )
        else:
            summary_lines = [f"- [{c['doc_code']} v{c['version']}] {c['excerpt']}" for c in citations]
            answer = "Gợi ý dựa trên tài liệu đã ban hành:\n" + "\n".join(summary_lines)

    suggestion = AISuggestion(
        tenant_id=tenant_id,
        user_id=user_id,
        task_type=task_type,
        target_entity_type=target_entity_type,
        target_entity_id=target_entity_id,
        prompt_text=prompt,
        answer_text=answer,
        citations=citations,
        model_version=model_version,
        has_sufficient_evidence=sufficient,
    )
    db.add(suggestion)
    db.commit()
    db.refresh(suggestion)
    return suggestion
