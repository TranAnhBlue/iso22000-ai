"""Lightweight time-series ML trend predictor for CCP early warning (FR-HCP-PRED-003)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple


def predict_trend_breach(
    points: List[Tuple[datetime, float]],
    critical_limit: Any,
    horizon_minutes: int = 60,
) -> Dict[str, Any]:
    """
    Analyze a chronological series of (timestamp, value) measurements using
    weighted linear trend (OLS slope) and evaluate against two-sided limits
    (including negative thresholds such as -18.0 °C).
    """
    if len(points) < 3 or not isinstance(critical_limit, dict):
        return {
            "predicted_breach": False,
            "predicted_value": points[-1][1] if points else None,
            "lead_time_minutes": None,
            "reason": "Chưa đủ chuỗi số đo (tối thiểu 3 điểm) để dự báo xu hướng.",
        }

    ordered = sorted(points, key=lambda p: p[0])
    t0 = ordered[0][0]
    xs = [(p[0] - t0).total_seconds() / 60.0 for p in ordered]
    ys = [float(p[1]) for p in ordered]

    n = len(xs)
    x_mean = sum(xs) / n
    y_mean = sum(ys) / n
    denom = sum((x - x_mean) ** 2 for x in xs)
    slope = sum((x - x_mean) * (y - y_mean) for x, y in zip(xs, ys)) / denom if denom > 1e-9 else 0.0

    last_x = xs[-1]
    last_y = ys[-1]
    projected_y = round(last_y + slope * horizon_minutes, 2)

    min_val = critical_limit.get("min_val")
    max_val = critical_limit.get("max_val")
    warn_min = critical_limit.get("warning_min")
    warn_max = critical_limit.get("warning_max")

    predicted_breach = False
    lead_time: Optional[int] = None
    reason = "Xu hướng ổn định trong ngưỡng kiểm soát."

    # Check upper threshold (including negative max_val e.g. -18.0 °C)
    if max_val is not None and slope > 0.001:
        max_f = float(max_val)
        if last_y <= max_f and projected_y > max_f:
            predicted_breach = True
            mins_to_breach = max(1, int(round((max_f - last_y) / slope)))
            lead_time = min(horizon_minutes, mins_to_breach)
            reason = f"Xu hướng tăng (+{slope:.3f}/phút), dự báo vượt ngưỡng trên ({max_f}) sau ~{lead_time} phút."

    # Check lower threshold
    if not predicted_breach and min_val is not None and slope < -0.001:
        min_f = float(min_val)
        if last_y >= min_f and projected_y < min_f:
            predicted_breach = True
            mins_to_breach = max(1, int(round((last_y - min_f) / abs(slope))))
            lead_time = min(horizon_minutes, mins_to_breach)
            reason = f"Xu hướng giảm ({slope:.3f}/phút), dự báo dưới ngưỡng dưới ({min_f}) sau ~{lead_time} phút."

    # Near-boundary warning check even if slope is mild
    if not predicted_breach:
        if warn_max is not None and last_y >= float(warn_max) and slope > 0:
            predicted_breach = True
            lead_time = horizon_minutes
            reason = f"Giá trị ({last_y}) đã chạm vùng cảnh báo trên ({warn_max}) và vẫn đang tăng."
        elif warn_min is not None and last_y <= float(warn_min) and slope < 0:
            predicted_breach = True
            lead_time = horizon_minutes
            reason = f"Giá trị ({last_y}) đã chạm vùng cảnh báo dưới ({warn_min}) và vẫn đang giảm."

    return {
        "predicted_breach": predicted_breach,
        "predicted_value": projected_y,
        "lead_time_minutes": lead_time,
        "reason": reason,
    }


def replay_trend_predictions(
    points: List[Tuple[datetime, float, bool]],
    critical_limit: Any,
    horizon_minutes: int = 60,
    window_size: int = 4,
) -> Dict[str, Any]:
    """
    Replay chronological points against independent ground-truth breach labels
    and report true positives, false positives, false negatives, and lead time (TC-AG-07).
    """
    ordered = sorted(points, key=lambda p: p[0])
    tp = fp = fn = 0
    lead_times: List[int] = []

    for idx in range(window_size - 1, len(ordered)):
        window = [(p[0], p[1]) for p in ordered[max(0, idx - window_size + 1) : idx + 1]]
        actual_breach = bool(ordered[idx][2])
        res = predict_trend_breach(window, critical_limit, horizon_minutes=horizon_minutes)
        pred = bool(res["predicted_breach"])

        if pred and actual_breach:
            tp += 1
            if res["lead_time_minutes"] is not None:
                lead_times.append(int(res["lead_time_minutes"]))
        elif pred and not actual_breach:
            fp += 1
        elif not pred and actual_breach:
            fn += 1

    total_actual = tp + fn
    rate = round((tp / total_actual) * 100.0, 1) if total_actual > 0 else 0.0
    avg_lead = round(sum(lead_times) / len(lead_times), 1) if lead_times else None
    return {
        "total_points": len(ordered),
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "early_warning_rate": rate,
        "avg_lead_time_minutes": avg_lead,
    }
