"""Reusable multi-tenant Repository & Query-Scoping helpers (Repository Pattern)."""

from __future__ import annotations

import uuid
from typing import Any, Generic, Optional, Type, TypeVar

from fastapi import HTTPException, status
from sqlalchemy import Select
from sqlalchemy.orm import Query, Session

from app.core.authorization import AuthContext

ModelT = TypeVar("ModelT")


def parse_tenant_uuid(ctx: AuthContext) -> Optional[uuid.UUID]:
    """Safely convert ctx.tenant_id to a UUID when present."""
    if not ctx.tenant_id:
        return None
    return uuid.UUID(str(ctx.tenant_id))


def scope_stmt_by_tenant(stmt: Select[Any], model: Type[Any], ctx: AuthContext) -> Select[Any]:
    """Apply tenant_id WHERE clause to a SQLAlchemy 2.0 Select statement if ctx.tenant_id is set."""
    tid = parse_tenant_uuid(ctx)
    if tid is not None and hasattr(model, "tenant_id"):
        return stmt.where(getattr(model, "tenant_id") == tid)
    return stmt


def scope_query_by_tenant(query: Query[Any], model: Type[Any], ctx: AuthContext) -> Query[Any]:
    """Apply tenant_id filter to a SQLAlchemy 1.x Query if ctx.tenant_id is set."""
    tid = parse_tenant_uuid(ctx)
    if tid is not None and hasattr(model, "tenant_id"):
        return query.filter(getattr(model, "tenant_id") == tid)
    return query


class TenantRepository(Generic[ModelT]):
    """Generic tenant-scoped repository for CRUD & isolation-safe lookups."""

    def __init__(self, db: Session, model: Type[ModelT], ctx: AuthContext):
        self.db = db
        self.model = model
        self.ctx = ctx

    def query(self) -> Query[ModelT]:
        return scope_query_by_tenant(self.db.query(self.model), self.model, self.ctx)

    def get_or_404(
        self,
        id_attr: str,
        record_id: Any,
        detail: str = "Không tìm thấy bản ghi.",
    ) -> ModelT:
        col = getattr(self.model, id_attr)
        obj = self.query().filter(col == record_id).first()
        if not obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        return obj
