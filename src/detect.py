"""
M2 — Detection Agent
Geometric + count comparison of a scan snapshot against the design plan.
Outputs: list of deviation dicts {id, type, location, severity, detail, snapshot_timestamp}
"""
from __future__ import annotations
import json, math, sys
from pathlib import Path


SEVERITY_THRESHOLDS = {
    "pile_offset": {          # metres
        "low":    (0.5, 1.0),
        "medium": (1.0, 2.0),
        "high":   (2.0, float("inf")),
    },
    "panel_count_shortfall": {  # panels missing
        "low":    (1, 3),
        "medium": (3, 6),
        "high":   (6, float("inf")),
    },
    "missing_cable": "high",
}


def _pile_offset(actual: dict, expected: dict) -> float:
    return math.hypot(actual["x"] - expected["x"], actual["y"] - expected["y"])


def _severity_for(dev_type: str, magnitude: float) -> str:
    thresholds = SEVERITY_THRESHOLDS.get(dev_type)
    if isinstance(thresholds, str):
        return thresholds
    for label, (lo, hi) in thresholds.items():
        if lo <= magnitude < hi:
            return label
    return "low"


def detect(scan: dict, plan: dict) -> list[dict]:
    """Return a list of deviations found in *scan* relative to *plan*."""
    timestamp = scan.get("timestamp", "unknown")
    scan_id   = scan.get("scan_id", "unknown")
    deviations: list[dict] = []

    # Build plan lookup structures
    plan_arrays = {a["id"]: a for a in plan["arrays"]}
    plan_piles  = {p["id"]: p for a in plan["arrays"] for p in a["piles"]}
    plan_cables = {c["id"] for c in plan["cable_segments"] if c.get("required")}
    panels_expected = plan["panels_per_array"]
    max_offset      = plan["max_pile_offset_m"]

    scanned_cables = set(scan.get("cable_segments_present") or [])

    for arr in scan.get("arrays", []):
        arr_id     = arr["id"]
        plan_array = plan_arrays.get(arr_id)
        if plan_array is None:
            continue  # unknown array — skip

        # ── Panel count check ─────────────────────────────────────────────
        actual_panels = arr.get("panels_count", 0)
        shortfall     = panels_expected - actual_panels
        if shortfall > 0:
            deviations.append({
                "id":       f"{scan_id}-{arr_id}-panels",
                "type":     "panel_count_shortfall",
                "location": arr_id,
                "severity": _severity_for("panel_count_shortfall", shortfall),
                "detail": {
                    "expected": panels_expected,
                    "actual":   actual_panels,
                    "shortfall": shortfall,
                },
                "snapshot_timestamp": timestamp,
            })

        # ── Pile offset check ─────────────────────────────────────────────
        plan_pile_map = {p["id"]: p for p in plan_array["piles"]}
        for pile in arr.get("piles", []):
            plan_pile = plan_pile_map.get(pile.get("id"))
            if plan_pile is None:
                continue
            offset = _pile_offset(pile, plan_pile)
            if offset > max_offset:
                deviations.append({
                    "id":       f"{scan_id}-{pile['id']}-offset",
                    "type":     "pile_offset",
                    "location": pile["id"],
                    "severity": _severity_for("pile_offset", offset),
                    "detail": {
                        "offset_m":   round(offset, 3),
                        "actual_x":   pile["x"],
                        "actual_y":   pile["y"],
                        "expected_x": plan_pile["x"],
                        "expected_y": plan_pile["y"],
                    },
                    "snapshot_timestamp": timestamp,
                })

    # ── Missing cable check ───────────────────────────────────────────────
    for cable_id in plan_cables:
        if cable_id not in scanned_cables:
            deviations.append({
                "id":       f"{scan_id}-{cable_id}-missing",
                "type":     "missing_cable",
                "location": cable_id,
                "severity": "high",
                "detail":   {"cable_id": cable_id},
                "snapshot_timestamp": timestamp,
            })

    return deviations


def main():
    if len(sys.argv) < 3:
        print("Usage: python -m src.detect <scan.json> --plan <plan.json> [--out <out.json>]")
        sys.exit(1)

    scan_path = Path(sys.argv[1])
    plan_path = Path(sys.argv[sys.argv.index("--plan") + 1]) if "--plan" in sys.argv else Path("data/design_plan.json")
    out_path  = Path(sys.argv[sys.argv.index("--out")  + 1]) if "--out"  in sys.argv else Path("output/deviations.json")

    scan = json.loads(scan_path.read_text())
    plan = json.loads(plan_path.read_text())

    devs = detect(scan, plan)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(devs, indent=2))

    print(f"Detection complete: {len(devs)} deviation(s) found in {scan['scan_id']}")
    for d in devs:
        print(f"  [{d['severity'].upper():6}] {d['type']:28} @ {d['location']}")

    return devs


if __name__ == "__main__":
    main()
