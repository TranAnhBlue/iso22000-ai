from types import SimpleNamespace

from app.modules.haccp.measurement_service import evaluate_ccp_limits
from app.modules.haccp.router import evaluate_ccp_measurement


def test_negative_threshold_with_explicit_warning_max():
    cl = {"max_val": -18.0, "warning_max": -19.0, "unit": "°C"}
    ccp = SimpleNamespace(critical_limit=cl)

    # measurement_service.evaluate_ccp_limits
    assert evaluate_ccp_limits(-20.0, cl) == ("NORMAL", False)
    assert evaluate_ccp_limits(-18.5, cl) == ("WARNING", False)
    assert evaluate_ccp_limits(-17.9, cl) == ("CRITICAL", True)

    # haccp.router.evaluate_ccp_measurement
    assert evaluate_ccp_measurement(ccp, -20.0) == (False, "NORMAL")
    assert evaluate_ccp_measurement(ccp, -18.5) == (False, "WARNING")
    assert evaluate_ccp_measurement(ccp, -17.9) == (True, "CRITICAL")


def test_negative_threshold_without_explicit_warning_max():
    cl = {"max_val": -18.0, "unit": "°C"}
    ccp = SimpleNamespace(critical_limit=cl)
    # Fallback 5% margin on -18.0 is -18.0 - 0.9 = -18.9
    assert evaluate_ccp_measurement(ccp, -20.0) == (False, "NORMAL")
    assert evaluate_ccp_measurement(ccp, -18.5) == (False, "WARNING")
    assert evaluate_ccp_measurement(ccp, -17.5) == (True, "CRITICAL")
