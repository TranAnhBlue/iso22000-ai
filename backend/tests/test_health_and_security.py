from fastapi.testclient import TestClient
from app.core.security import get_password_hash, verify_password, validate_password_strength
from app.core.demo_data import demo_seed_enabled

def test_health_check(client: TestClient):
    """Health check endpoint should always respond 200 OK without auth."""
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data.get("status") == "healthy" or "status" in data

def test_unauthenticated_protected_route_rejected(unauth_client: TestClient):
    """Any kept business router without JWT must return 401 Unauthorized."""
    endpoints_to_test = [
        "/api/v1/haccp/plans",
        "/api/v1/documents",
        "/api/v1/capa/records",
        "/api/v1/audits/audits",
        "/api/v1/dashboard/overview-stats",
        "/api/v1/organization/food-safety-team",
    ]
    for ep in endpoints_to_test:
        resp = unauth_client.get(ep)
        assert resp.status_code == 401, f"Endpoint {ep} should require JWT auth but returned {resp.status_code}"


def test_removed_modules_return_404(client: TestClient):
    """All 7 removed standalone modules and aliases must return 404 Not Found."""
    removed_endpoints = [
        "/api/v1/purchasing/suppliers",
        "/api/v1/inventory/stock",
        "/api/v1/traceability/backward",
        "/api/v1/equipment/devices",
        "/api/v1/emergency/contacts",
        "/api/v1/change-management/requests",
        "/api/v1/changes/requests",
        "/api/v1/builders/forms",
        "/api/v1/builder/forms",
    ]
    for ep in removed_endpoints:
        resp = client.get(ep)
        assert resp.status_code == 404, f"Removed endpoint {ep} should return 404 but returned {resp.status_code}"

def test_security_password_hashing():
    """Verify that bcrypt password hashing and verification work as expected."""
    pwd = "StrongPassword@2026!"
    hashed = get_password_hash(pwd)
    assert hashed != pwd
    assert verify_password(pwd, hashed) is True
    assert verify_password("WrongPassword123", hashed) is False

def test_security_password_strength_validator():
    """Verify two-tier password policy enforcement (Admin strong vs User 6+ chars)."""
    # Regular user accounts: < 6 chars fails, >= 6 chars passes
    assert validate_password_strength("123") != ""
    assert validate_password_strength("12345") != ""
    assert validate_password_strength("user12") == ""
    # Admin accounts: must satisfy 10+ chars + complexity
    assert validate_password_strength("weakpass", role="tenant_admin") != ""
    assert validate_password_strength("AnGiang@FSMS2026", role="tenant_admin") == ""

def test_demo_seed_disabled_by_default(client: TestClient):
    """Verify that demo seeding endpoints are locked (404/403) when ENABLE_DEMO_SEED is false."""
    assert demo_seed_enabled() is False, "demo_seed_enabled should default to False in production"

    seed_endpoints = [
        "/api/v1/capa/seed-demo",
        "/api/v1/audits/seed-demo",
    ]
    for ep in seed_endpoints:
        resp = client.post(ep)
        assert resp.status_code in [403, 404], f"Seed endpoint {ep} should be blocked (403/404) but returned {resp.status_code}"
