"""
Vision detection via teammate's Roboflow model (aerial-solar-panels/6).
Wraps detect_roboflow() and converts output → SitePilot deviation format.

Install: pip install inference-sdk
"""
from __future__ import annotations

import os
ROBOFLOW_API_KEY    = os.getenv("ROBOFLOW_API_KEY", "")
ROBOFLOW_MODEL_ID   = os.getenv("ROBOFLOW_MODEL_ID", "aerial-solar-panels/6")
ROBOFLOW_CONFIDENCE = float(os.getenv("ROBOFLOW_CONFIDENCE", "0.25"))


# ── Teammate's detector function (from detector.py:109) ───────────────────────

def detect_roboflow(image_path: str,
                    api_key: str = ROBOFLOW_API_KEY,
                    model_id: str = ROBOFLOW_MODEL_ID,
                    confidence: float = ROBOFLOW_CONFIDENCE) -> list[dict]:
    """
    Calls Roboflow hosted inference (no local weights needed).
    Returns sorted list of panel detections with bbox, centroid, conf.
    """
    from inference_sdk import InferenceHTTPClient, InferenceConfiguration

    client = InferenceHTTPClient(
        api_url="https://detect.roboflow.com",
        api_key=api_key,
    )
    client.configure(InferenceConfiguration(confidence_threshold=confidence))
    result = client.infer(image_path, model_id=model_id)

    dets = []
    for p in result.get("predictions", []):
        cx, cy = p["x"], p["y"]
        bw, bh = p["width"], p["height"]
        x, y   = cx - bw / 2, cy - bh / 2
        box    = [[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]]
        dets.append({
            "bbox":           [int(x), int(y), int(bw), int(bh)],
            "polygon":        [[int(px), int(py)] for px, py in box],
            "angle":          0.0,
            "centroid":       [float(cx), float(cy)],
            "area":           float(bw * bh),
            "mean_brightness": 0.0,
            "conf":           float(p.get("confidence", 0.0)),
        })

    # Sort top-to-bottom, left-to-right (row-major)
    dets.sort(key=lambda d: (round(d["centroid"][1] / 40), d["centroid"][0]))
    return dets


# ── Adapter: convert raw detections → pipeline deviation format ───────────────

def detect_from_image(image_path: str, design_plan: dict) -> list[dict]:
    """
    Entry point for the pipeline.
    Runs Roboflow model, compares to design plan, returns deviation list
    in the same format as src/detect.py so M3→M4→M5 work unchanged.
    """
    raw = detect_roboflow(image_path)
    detected = len(raw)

    # Expected panel count from design plan
    plan_total = sum(
        arr.get("panels_count", 24)
        for arr in design_plan.get("arrays", [])
    )

    missing      = max(0, plan_total - detected)
    completion   = round(detected / plan_total * 100, 1) if plan_total > 0 else 0.0
    # RM 1,200 per missing panel unit; adjust once teammate confirms unit
    exposure_per = 1_200

    deviations: list[dict] = []

    # ── Panel shortfall ───────────────────────────────────────────────────────
    if missing > 0:
        sev = (
            "high"   if missing > plan_total * 0.15 else
            "medium" if missing > 0 else
            "low"
        )
        deviations.append({
            "id":               "DEV-VIS-001",
            "type":             "panel_count_shortfall",
            "location":         "site-wide",
            "severity":         sev,
            "magnitude":        float(missing),
            "delay_impact_days": round(missing * 0.3, 1),
            "exposure_myr":     missing * exposure_per,
            "milestone_at_risk": "MS-2",
            "milestone_name":   "Structural Complete",
            "detail": {
                "plan_count":      plan_total,
                "detected_count":  detected,
                "missing_count":   missing,
                "completion_pct":  completion,
                "source":          f"roboflow:{ROBOFLOW_MODEL_ID}",
            },
        })

    # ── All panels present but low confidence detections ─────────────────────
    # Flag any detections below 0.45 conf as potentially misaligned
    low_conf = [d for d in raw if d["conf"] < 0.45]
    if low_conf and missing == 0:
        deviations.append({
            "id":               "DEV-VIS-002",
            "type":             "pile_offset",
            "location":         f"{len(low_conf)} panel(s) — low confidence",
            "severity":         "low",
            "magnitude":        float(len(low_conf)),
            "delay_impact_days": 0.5,
            "exposure_myr":     len(low_conf) * 500,
            "milestone_at_risk": "MS-2",
            "milestone_name":   "Structural Complete",
            "detail": {
                "low_conf_count": len(low_conf),
                "threshold":      0.45,
                "note":           "Panel detected but alignment uncertain — verify on-site",
                "source":         f"roboflow:{ROBOFLOW_MODEL_ID}",
            },
        })

    return deviations
