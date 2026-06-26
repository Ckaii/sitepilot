"""
M3 — Prioritization Agent
Converts detected deviations into quantified business impact:
  - Estimated delay (days)
  - Affected payment milestone
  - Financial exposure (MYR)

Formula (documented for judging):
  delay_days = base_delay[type] * severity_multiplier[severity]
  exposure_myr = delay_days * daily_delay_cost_myr
  milestone = lookup from deviation type + severity
"""
from __future__ import annotations
import json, sys
from pathlib import Path


# ── Impact tables ─────────────────────────────────────────────────────────────

BASE_DELAY_DAYS: dict[str, int] = {
    "pile_offset":           3,   # re-drive pile, re-compact
    "panel_count_shortfall": 2,   # procurement + re-installation per 4 panels
    "missing_cable":         4,   # trench, pull, terminate, test
}

SEVERITY_MULTIPLIER: dict[str, float] = {
    "low":    0.5,
    "medium": 1.0,
    "high":   2.0,
}

# Which milestone is at risk given a deviation type + severity
MILESTONE_AT_RISK: dict[tuple[str, str], str] = {
    ("pile_offset",           "low"):    "MS-1",
    ("pile_offset",           "medium"): "MS-1",
    ("pile_offset",           "high"):   "MS-2",
    ("panel_count_shortfall", "low"):    "MS-2",
    ("panel_count_shortfall", "medium"): "MS-2",
    ("panel_count_shortfall", "high"):   "MS-3",
    ("missing_cable",         "low"):    "MS-3",
    ("missing_cable",         "medium"): "MS-3",
    ("missing_cable",         "high"):   "MS-3",
}


def prioritize(deviations: list[dict], plan: dict) -> list[dict]:
    """
    Add impact fields to each deviation and return sorted by exposure descending.
    """
    daily_cost = plan.get("daily_delay_cost_myr", 8500)
    contract   = plan.get("contract_value_myr",   2_500_000)
    milestones = plan.get("milestone_definitions", {})

    prioritized = []
    for dev in deviations:
        dev_type = dev["type"]
        severity = dev["severity"]

        base   = BASE_DELAY_DAYS.get(dev_type, 1)
        mult   = SEVERITY_MULTIPLIER.get(severity, 1.0)
        delay  = round(base * mult, 1)
        exposure = round(delay * daily_cost)

        ms_key    = MILESTONE_AT_RISK.get((dev_type, severity), "MS-4")
        milestone = milestones.get(ms_key, {})

        # Payment value at risk = contract × milestone payment pct
        payment_at_risk = round(contract * milestone.get("payment_pct", 0) / 100)

        prioritized.append({
            **dev,
            "delay_days":       delay,
            "exposure_myr":     exposure,
            "milestone_at_risk": ms_key,
            "milestone_name":   milestone.get("name", ms_key),
            "payment_at_risk_myr": payment_at_risk,
        })

    # Sort: high severity first, then by exposure descending
    severity_order = {"high": 0, "medium": 1, "low": 2}
    prioritized.sort(key=lambda d: (severity_order.get(d["severity"], 9), -d["exposure_myr"]))
    return prioritized


def main():
    if len(sys.argv) < 2:
        print("Usage: python -m src.prioritize <deviations.json> [--plan <plan.json>] [--out <out.json>]")
        sys.exit(1)

    dev_path  = Path(sys.argv[1])
    plan_path = Path(sys.argv[sys.argv.index("--plan") + 1]) if "--plan" in sys.argv else Path("data/design_plan.json")
    out_path  = Path(sys.argv[sys.argv.index("--out")  + 1]) if "--out"  in sys.argv else Path("output/prioritized.json")

    deviations = json.loads(dev_path.read_text())
    plan       = json.loads(plan_path.read_text())

    result = prioritize(deviations, plan)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, indent=2))

    total_exposure = sum(r["exposure_myr"] for r in result)
    print(f"Prioritization complete: {len(result)} deviation(s), total exposure MYR {total_exposure:,}")
    for r in result:
        print(f"  [{r['severity'].upper():6}] {r['type']:28} {r['delay_days']}d  MYR {r['exposure_myr']:>8,}  -> {r['milestone_name']}")

    return result


if __name__ == "__main__":
    main()
