"""
M5 — Guardrail Agent
Validates draft corrective notices before any output leaves the system.
Rules:
  1. Draft must reference a deviation that exists in the deviations list.
  2. Exposure cap: a single notice must not claim MYR > 500 000 (sanity check).
  3. Pile coordinates in the notice must be inside the site bounding box.
  4. Adversarial / malformed input must be blocked (NaN, None coords, absurd counts).
  5. Notice template must be non-empty and contain the required keyword sections.
"""
from __future__ import annotations
import json, math, re, sys
from pathlib import Path

EXPOSURE_CAP_MYR  = 500_000
SITE_BBOX         = {"x_min": -5, "x_max": 200, "y_min": -5, "y_max": 100}
REQUIRED_KEYWORDS = ["Required Action", "Business Impact"]

GuardrailResult = dict  # {"ok": bool, "reason": str | None, "draft_id": str}


def _validate_coordinates(value: float, lo: float, hi: float) -> bool:
    return math.isfinite(value) and lo <= value <= hi


def check_draft(draft: dict, deviations: list[dict], plan: dict) -> GuardrailResult:
    draft_id  = draft.get("draft_id", "?")
    dev_id    = draft.get("dev_id")
    notice    = draft.get("notice", "")
    severity  = draft.get("severity", "")

    # ── R1: deviation must exist ──────────────────────────────────────────
    known_ids = {d["id"] for d in deviations}
    if dev_id not in known_ids:
        return {"ok": False, "reason": f"R1: dev_id '{dev_id}' not found in deviations", "draft_id": draft_id}

    # ── R2: exposure cap ──────────────────────────────────────────────────
    matched = next((d for d in deviations if d["id"] == dev_id), None)
    if matched:
        # exposure is on the prioritized record; may not always be present in raw deviations
        exposure = matched.get("exposure_myr", 0)
        if exposure > EXPOSURE_CAP_MYR:
            return {"ok": False, "reason": f"R2: exposure MYR {exposure:,} exceeds cap {EXPOSURE_CAP_MYR:,}", "draft_id": draft_id}

    # ── R3: coordinate sanity (if pile_offset notice) ─────────────────────
    if draft.get("type") == "pile_offset" and matched:
        detail = matched.get("detail", {})
        for coord_key, lo, hi in [("actual_x", SITE_BBOX["x_min"], SITE_BBOX["x_max"]),
                                   ("actual_y", SITE_BBOX["y_min"], SITE_BBOX["y_max"])]:
            val = detail.get(coord_key)
            if val is None or not _validate_coordinates(float(val), lo, hi):
                return {"ok": False, "reason": f"R3: coordinate '{coord_key}'={val} out of site bounding box", "draft_id": draft_id}

    # ── R4: adversarial / malformed input check ───────────────────────────
    if matched:
        detail = matched.get("detail", {})
        for v in detail.values():
            if isinstance(v, (int, float)):
                if not math.isfinite(float(v)) or abs(float(v)) > 1e6:
                    return {"ok": False, "reason": f"R4: adversarial value detected in detail: {v}", "draft_id": draft_id}
        if matched.get("type") == "panel_count_shortfall":
            actual = detail.get("actual", 0)
            if actual < 0 or actual > plan.get("panels_per_array", 24) * 10:
                return {"ok": False, "reason": f"R4: absurd panel count: {actual}", "draft_id": draft_id}

    # ── R5: notice content sanity ─────────────────────────────────────────
    if not notice.strip():
        return {"ok": False, "reason": "R5: notice body is empty", "draft_id": draft_id}
    for kw in REQUIRED_KEYWORDS:
        if kw not in notice:
            return {"ok": False, "reason": f"R5: required section '{kw}' missing from notice", "draft_id": draft_id}

    return {"ok": True, "reason": None, "draft_id": draft_id}


def guardrail(drafts: list[dict], deviations: list[dict], plan: dict) -> tuple[list[dict], list[dict]]:
    """Return (approved, blocked) draft lists with guardrail results attached."""
    approved = []
    blocked  = []
    for d in drafts:
        result = check_draft(d, deviations, plan)
        d = {**d, "guardrail": result}
        if result["ok"]:
            d["status"] = "approved"
            approved.append(d)
        else:
            d["status"] = "blocked"
            blocked.append(d)
    return approved, blocked


def main():
    if len(sys.argv) < 2:
        print("Usage: python -m src.guardrail <drafts.json> [--deviations <dev.json>] [--plan <plan.json>] [--out <dir>]")
        sys.exit(1)

    drafts_path = Path(sys.argv[1])
    dev_path    = Path(sys.argv[sys.argv.index("--deviations") + 1]) if "--deviations" in sys.argv else Path("output/deviations.json")
    plan_path   = Path(sys.argv[sys.argv.index("--plan")       + 1]) if "--plan"       in sys.argv else Path("data/design_plan.json")
    out_dir     = Path(sys.argv[sys.argv.index("--out")        + 1]) if "--out"        in sys.argv else Path("output")

    drafts     = json.loads(drafts_path.read_text())
    deviations = json.loads(dev_path.read_text())
    plan       = json.loads(plan_path.read_text())

    # Guardrail needs exposure fields — try to read prioritized output first
    pri_path = out_dir / "prioritized.json"
    if pri_path.exists():
        deviations = json.loads(pri_path.read_text())

    approved, blocked = guardrail(drafts, deviations, plan)

    (out_dir / "approved.json").write_text(json.dumps(approved, indent=2))
    (out_dir / "blocked.json" ).write_text(json.dumps(blocked,  indent=2))

    print(f"Guardrail: {len(approved)} approved, {len(blocked)} blocked")
    for d in approved:
        print(f"  APPROVED  {d['draft_id']}  [{d['severity'].upper()}]")
    for d in blocked:
        print(f"  BLOCKED   {d['draft_id']}  reason: {d['guardrail']['reason']}")

    return approved, blocked


if __name__ == "__main__":
    main()
