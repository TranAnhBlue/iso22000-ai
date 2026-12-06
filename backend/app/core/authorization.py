"""Action-based RBAC, tenant isolation, and independence helpers."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable, Optional
from fastapi import HTTPException, status

# 8 modules in the An Giang scope
KEPT_MODULES: tuple[str, ...] = (
    "AUTH",
    "ORG",
    "DOCS",
    "PRP",
    "HACCP",
    "CAPA",
    "AUDIT",
    "DASHBOARD",
)

# 8 canonical roles from spec Section 2
CANONICAL_ROLES: tuple[str, ...] = (
    "platform_admin",
    "tenant_admin",
    "management",
    "qa_lead",
    "qc",
    "operator",
    "internal_auditor",
    "trainer",
)

# Action-based permission matrix (spec Section 2)
ROLE_PERMISSIONS: dict[str, set[str]] = {
    "platform_admin": {
        "tenant:create",
        "tenant:manage",
        "tenant_admin:assign",
        "org:manage",
        "user:manage",
        "shift:manage",
        "line:manage",
        "integration:configure",
        "notification:configure",
        "infra:ops",
        "audit_log:read_platform",
        "sop:read",
        "sop:draft",
        "sop:review",
        "sop:approve",
        "prp:manage",
        "prp:record",
        "haccp:draft",
        "haccp:approve",
        "ccp:record",
        "ocr:verify",
        "alert:ack",
        "alert:resolve",
        "alert:escalate_receive",
        "nc:report",
        "nc:manage",
        "capa:draft",
        "capa:review",
        "capa:execute",
        "capa:approve",
        "capa:verify",
        "audit:plan",
        "audit:conduct",
        "audit:finding",
        "training:manage",
        "training:attendance",
        "training:evaluate",
        "dashboard:read",
        "kpi:read",
        "report:export_approve",
        "ai:ask",
        "ai:decide",
    },
    "tenant_admin": {
        "org:manage",
        "user:manage",
        "shift:manage",
        "line:manage",
        "integration:configure",
        "notification:configure",
        "audit_log:read_tenant",
        "sop:read",
        "sop:draft",
        "sop:review",
        "sop:approve",
        "prp:manage",
        "prp:record",
        "haccp:draft",
        "haccp:approve",
        "ccp:record",
        "ocr:verify",
        "alert:ack",
        "alert:resolve",
        "alert:escalate_receive",
        "nc:report",
        "nc:manage",
        "capa:draft",
        "capa:review",
        "capa:execute",
        "capa:approve",
        "capa:verify",
        "audit:plan",
        "audit:conduct",
        "audit:finding",
        "training:manage",
        "training:attendance",
        "training:evaluate",
        "dashboard:read",
        "kpi:read",
        "report:export_approve",
        "ai:ask",
        "ai:decide",
    },
    "management": {
        "sop:read",
        "sop:approve",
        "capa:approve",
        "alert:ack",
        "alert:escalate_receive",
        "dashboard:read",
        "kpi:read",
        "report:export_approve",
        "ai:ask",
    },
    "qa_lead": {
        "sop:read",
        "sop:draft",
        "sop:review",
        "sop:approve",  # Requires delegation & independence from author
        "prp:manage",
        "prp:record",
        "haccp:draft",
        "haccp:approve",  # Requires independence from author
        "ccp:record",
        "ocr:verify",
        "alert:ack",
        "alert:resolve",
        "alert:escalate_receive",
        "nc:report",
        "nc:manage",
        "capa:draft",
        "capa:review",
        "capa:verify",  # Requires independence from executor
        "audit:plan",
        "training:manage",
        "ai:ask",
        "ai:decide",
        "dashboard:read",
        "kpi:read",
    },
    "qc": {
        "sop:read",
        "sop:draft",
        "prp:manage",
        "prp:record",
        "haccp:draft",
        "ccp:record",
        "ocr:verify",
        "alert:ack",
        "alert:resolve",
        "nc:report",
        "nc:manage",
        "capa:draft",
        "ai:ask",
        "ai:decide",
        "dashboard:read",
        "kpi:read_scope",
    },
    "operator": {
        "sop:read",
        "prp:record",
        "ccp:record",
        "alert:ack",
        "nc:report",
        "capa:execute",
        "ai:ask",
        "dashboard:read",
    },
    "internal_auditor": {
        "sop:read",
        "audit:plan",
        "audit:conduct",
        "audit:finding",
        "capa:verify",  # When assigned & independent
        "kpi:read_audit",
        "ai:ask",
        "dashboard:read",
    },
    "trainer": {
        "sop:read",
        "training:manage",
        "training:attendance",
        "training:evaluate",
        "ai:ask",
        "dashboard:read",
    },
    "pending_assignment": set(),
}

LEGACY_ROLE_MAPPING: dict[str, str] = {
    "admin": "platform_admin",
    "management": "management",
    "executive": "management",
    "qa_qc_manager": "qa_lead",
    "iso_manager": "qa_lead",
    "fst_leader": "qa_lead",
    "fs_team_leader": "qa_lead",
    "qa": "qa_lead",
    "qc": "qc",
    "production": "operator",
    "operator": "operator",
    "internal_auditor": "internal_auditor",
    "auditor": "internal_auditor",
    "trainer": "trainer",
    # Removed-module / non-FSMS roles require explicit assignment
    "purchasing": "pending_assignment",
    "pur": "pending_assignment",
    "warehouse": "pending_assignment",
    "maintenance": "pending_assignment",
    "equipment": "pending_assignment",
    "hr_accounting": "pending_assignment",
    "admin_acct": "pending_assignment",
    "sales_logistics": "pending_assignment",
    "sales": "pending_assignment",
    "staff": "pending_assignment",
    "user": "pending_assignment",
}


@dataclass
class AuthContext:
    """Resolved authentication, tenant membership, roles, and action permissions."""

    user: Any
    user_id: str
    username: str
    tenant_id: Optional[str] = None
    membership_status: str = "PENDING_ASSIGNMENT"
    roles: list[str] = field(default_factory=list)
    permissions: set[str] = field(default_factory=set)
    site_ids: list[str] = field(default_factory=list)
    line_ids: list[str] = field(default_factory=list)
    shift_ids: list[str] = field(default_factory=list)
    is_platform_admin: bool = False

    def has_permission(self, action: str) -> bool:
        return action in self.permissions

    def has_any_permission(self, actions: Iterable[str]) -> bool:
        return any(a in self.permissions for a in actions)

    def has_role(self, *allowed: str) -> bool:
        allowed_set = {r.lower().strip() for r in allowed if r and r.strip()}
        return bool(set(self.roles) & allowed_set)


def map_legacy_role(role_code: str) -> str:
    """Map legacy role code to canonical An Giang role without fuzzy matching."""
    normalized = str(role_code or "").lower().strip()
    if normalized in CANONICAL_ROLES:
        return normalized
    return LEGACY_ROLE_MAPPING.get(normalized, "pending_assignment")


def get_permissions_for_roles(roles: Iterable[str]) -> set[str]:
    """Compute union of action permissions for exact canonical role codes."""
    perms: set[str] = set()
    for role in roles:
        code = str(role or "").lower().strip()
        perms.update(ROLE_PERMISSIONS.get(code, set()))
    return perms


def role_codes(user: Any, *, include_department: bool = False) -> set[str]:
    """Return exact normalized role codes for a user (never matches department)."""
    codes: set[str] = set()
    for role in getattr(user, "roles", None) or []:
        rc = getattr(role, "role_code", None)
        if rc:
            codes.add(str(rc).lower().strip())
    if getattr(user, "role", None):
        codes.add(str(user.role).lower().strip())
    return codes


def has_any_role(
    user: Any,
    allowed_roles: Iterable[str],
    *,
    include_department: bool = False,
    fuzzy_match: bool = False,
) -> bool:
    """Exact role check without admin blanket bypass."""
    if isinstance(user, AuthContext):
        actual_roles = set(user.roles)
    else:
        raw_codes = role_codes(user, include_department=False)
        actual_roles = raw_codes | {map_legacy_role(c) for c in raw_codes}

    allowed = {str(role).lower().strip() for role in allowed_roles if str(role).strip()}
    return bool(actual_roles & allowed)


def ensure_independent(
    actor_id: Any,
    *excluded_actor_ids: Any,
    detail: str = "Người thực hiện hoặc người soạn không được tự phê duyệt/thẩm tra hồ sơ của chính mình.",
) -> None:
    """Enforce maker-checker / auditor independence (BR-SEC-101)."""
    actor_str = str(actor_id) if actor_id is not None else ""
    if not actor_str:
        return
    for other in excluded_actor_ids:
        if other is not None and str(other) == actor_str:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=detail,
            )
