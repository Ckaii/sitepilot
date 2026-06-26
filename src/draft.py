"""
M4 — Execution Agent
Drafts corrective notices for deviations above a severity threshold.
DRY-RUN ONLY — nothing is transmitted externally.
"""
from __future__ import annotations
import json, sys
from datetime import datetime, timezone
from pathlib import Path

THRESHOLD_SEVERITIES = {"medium", "high"}

NOTICE_TEMPLATES: dict[str, str] = {
    "pile_offset": """\
CORRECTIVE NOTICE — FOUNDATION DEVIATION
Site: {site_id}
Date: {date}
Ref:  {dev_id}

Dear Subcontractor (Foundation Works),

During the site scan on {timestamp}, pile {location} was recorded at position
({actual_x} m, {actual_y} m), deviating {offset_m} m from the approved design
position ({expected_x} m, {expected_y} m). The maximum permitted tolerance is
0.5 m per the project specification.

Business Impact:
  Estimated delay : {delay_days} days
  Financial exposure : MYR {exposure_myr:,}
  Milestone at risk  : {milestone_name}

Required Action:
  1. Halt any further works on the affected structure.
  2. Submit a remediation proposal within 48 hours.
  3. Re-drive pile to within specification tolerance before structural works resume.

This notice is issued in dry-run mode. No external transmission has occurred.
""",

    "panel_count_shortfall": """\
CORRECTIVE NOTICE — PANEL COUNT SHORTFALL
Site: {site_id}
Date: {date}
Ref:  {dev_id}

Dear Subcontractor (PV Installation),

The scan on {timestamp} recorded {actual} panels installed in array {location},
against a required count of {expected} panels ({shortfall} panels short).

Business Impact:
  Estimated delay : {delay_days} days
  Financial exposure : MYR {exposure_myr:,}
  Milestone at risk  : {milestone_name}

Required Action:
  1. Submit a procurement schedule for the {shortfall} missing panels by next site meeting.
  2. Installation must be completed before the Structural Complete milestone inspection.

This notice is issued in dry-run mode. No external transmission has occurred.
""",

    "missing_cable": """\
CORRECTIVE NOTICE — MISSING CABLE SEGMENT
Site: {site_id}
Date: {date}
Ref:  {dev_id}

Dear Subcontractor (Electrical Works),

Cable segment {location} was not detected during the scan on {timestamp}.
This segment is required for the Electrical Complete milestone.

Business Impact:
  Estimated delay : {delay_days} days
  Financial exposure : MYR {exposure_myr:,}
  Milestone at risk  : {milestone_name}

Required Action:
  1. Confirm cable routing status immediately.
  2. Complete installation, termination, and continuity test within 5 working days.
  3. Submit as-built drawings upon completion.

This notice is issued in dry-run mode. No external transmission has occurred.
""",
}


def draft(prioritized: list[dict], plan: dict, threshold: set[str] | None = None) -> list[dict]:
    if threshold is None:
        threshold = THRESHOLD_SEVERITIES

    site_id = plan.get("site_id", "UNKNOWN")
    date    = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    drafts  = []

    for dev in prioritized:
        if dev["severity"] not in threshold:
            continue

        template = NOTICE_TEMPLATES.get(dev["type"])
        if template is None:
            continue

        ctx = {
            "site_id":       site_id,
            "date":          date,
            "dev_id":        dev["id"],
            "timestamp":     dev["snapshot_timestamp"],
            "location":      dev["location"],
            "delay_days":    dev["delay_days"],
            "exposure_myr":  dev["exposure_myr"],
            "milestone_name": dev["milestone_name"],
            **dev.get("detail", {}),
        }

        try:
            body = template.format(**ctx)
        except KeyError:
            body = template  # fallback if a field is missing

        drafts.append({
            "draft_id":   f"DRAFT-{dev['id']}",
            "dev_id":     dev["id"],
            "type":       dev["type"],
            "severity":   dev["severity"],
            "status":     "pending_guardrail",
            "notice":     body,
        })

    return drafts


def main():
    if len(sys.argv) < 2:
        print("Usage: python -m src.draft <prioritized.json> [--plan <plan.json>] [--out <dir>]")
        sys.exit(1)

    pri_path  = Path(sys.argv[1])
    plan_path = Path(sys.argv[sys.argv.index("--plan") + 1]) if "--plan" in sys.argv else Path("data/design_plan.json")
    out_dir   = Path(sys.argv[sys.argv.index("--out")  + 1]) if "--out"  in sys.argv else Path("output/drafts")

    prioritized = json.loads(pri_path.read_text())
    plan        = json.loads(plan_path.read_text())

    drafts = draft(prioritized, plan)
    out_dir.mkdir(parents=True, exist_ok=True)
    for d in drafts:
        (out_dir / f"{d['draft_id']}.json").write_text(json.dumps(d, indent=2))

    # Also write combined
    (out_dir.parent / "drafts.json").write_text(json.dumps(drafts, indent=2))
    print(f"Drafted {len(drafts)} notice(s) (threshold: {THRESHOLD_SEVERITIES})")
    for d in drafts:
        print(f"  {d['draft_id']}  [{d['severity'].upper()}]  {d['type']}")

    return drafts


if __name__ == "__main__":
    main()
