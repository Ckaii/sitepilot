"""
M6A — Local Pipeline
Supervisor that chains Detection → Prioritization → Execution → Guardrail.
Produces a single pipeline_result.json per run.
"""
from __future__ import annotations
import json, sys, traceback
from datetime import datetime, timezone
from pathlib import Path

from src.detect    import detect
from src.prioritize import prioritize
from src.draft      import draft
from src.guardrail  import guardrail


def run(scan_path: str | Path, plan_path: str | Path = "data/design_plan.json",
        output_dir: str | Path = "output") -> dict:

    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    scan = json.loads(Path(scan_path).read_text())
    plan = json.loads(Path(plan_path).read_text())

    pipeline_id = f"PIPELINE-{scan['scan_id']}-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S')}"
    result: dict = {
        "pipeline_id": pipeline_id,
        "scan_id":     scan["scan_id"],
        "started_at":  datetime.now(timezone.utc).isoformat(),
        "stages":      {},
        "summary":     {},
        "error":       None,
    }

    try:
        # ── Stage 1: Detection ───────────────────────────────────────────
        deviations = detect(scan, plan)
        (out / "deviations.json").write_text(json.dumps(deviations, indent=2))
        result["stages"]["detection"] = {"status": "ok", "count": len(deviations)}
        _log(f"[1/4] Detection: {len(deviations)} deviation(s)")

        if not deviations:
            result["stages"]["prioritization"] = {"status": "skipped"}
            result["stages"]["execution"]      = {"status": "skipped"}
            result["stages"]["guardrail"]      = {"status": "skipped"}
            result["summary"] = {"total_deviations": 0, "approved_notices": 0, "blocked_notices": 0}
            _log("No deviations — pipeline complete")
            _finalize(result, out)
            return result

        # ── Stage 2: Prioritization ──────────────────────────────────────
        prioritized = prioritize(deviations, plan)
        (out / "prioritized.json").write_text(json.dumps(prioritized, indent=2))
        total_exposure = sum(p["exposure_myr"] for p in prioritized)
        result["stages"]["prioritization"] = {
            "status": "ok",
            "total_exposure_myr": total_exposure,
        }
        _log(f"[2/4] Prioritization: total exposure MYR {total_exposure:,}")

        # ── Stage 3: Execution (Draft) ───────────────────────────────────
        drafts = draft(prioritized, plan)
        (out / "drafts.json").write_text(json.dumps(drafts, indent=2))
        result["stages"]["execution"] = {"status": "ok", "drafts": len(drafts)}
        _log(f"[3/4] Execution: {len(drafts)} notice(s) drafted")

        # ── Stage 4: Guardrail ───────────────────────────────────────────
        approved, blocked = guardrail(drafts, prioritized, plan)
        (out / "approved.json").write_text(json.dumps(approved, indent=2))
        (out / "blocked.json" ).write_text(json.dumps(blocked,  indent=2))
        result["stages"]["guardrail"] = {
            "status":   "ok",
            "approved": len(approved),
            "blocked":  len(blocked),
        }
        _log(f"[4/4] Guardrail: {len(approved)} approved, {len(blocked)} blocked")

        result["summary"] = {
            "total_deviations":  len(deviations),
            "total_exposure_myr": total_exposure,
            "approved_notices":  len(approved),
            "blocked_notices":   len(blocked),
            "approved_ids":      [d["draft_id"] for d in approved],
        }

    except Exception as exc:
        result["error"] = {
            "message": str(exc),
            "traceback": traceback.format_exc(),
        }
        _log(f"ERROR: {exc}")

    _finalize(result, out)
    return result


def _finalize(result: dict, out: Path) -> None:
    result["finished_at"] = datetime.now(timezone.utc).isoformat()
    (out / "pipeline_result.json").write_text(json.dumps(result, indent=2))


def _log(msg: str) -> None:
    print(f"  {msg}")


def main():
    if len(sys.argv) < 2:
        print("Usage: python -m src.pipeline_local <scan.json> [--plan <plan.json>] [--out <dir>]")
        sys.exit(1)

    scan_path = sys.argv[1]
    plan_path = sys.argv[sys.argv.index("--plan") + 1] if "--plan" in sys.argv else "data/design_plan.json"
    out_dir   = sys.argv[sys.argv.index("--out")  + 1] if "--out"  in sys.argv else "output"

    print(f"SitePilot Pipeline — scan: {scan_path}")
    result = run(scan_path, plan_path, out_dir)

    print()
    if result.get("error"):
        print(f"PIPELINE ERROR: {result['error']['message']}")
        sys.exit(1)
    else:
        s = result["summary"]
        print(f"Pipeline complete: {s['total_deviations']} deviation(s) detected")
        if s["total_deviations"]:
            print(f"  Exposure: MYR {s.get('total_exposure_myr', 0):,}")
            print(f"  Notices:  {s['approved_notices']} approved / {s['blocked_notices']} blocked")


if __name__ == "__main__":
    main()
