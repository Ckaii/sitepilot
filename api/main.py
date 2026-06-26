"""
M7 — FastAPI bridge
Exposes the SitePilot pipeline over HTTP for the React dashboard.
"""
from __future__ import annotations
import json, copy, time
from pathlib import Path
from typing import Literal
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Make sure parent src/ is importable when running from project root
import sys
sys.path.insert(0, str(Path(__file__).parent.parent))

from src.pipeline_local import run as run_pipeline
from src.detect          import detect
from src.guardrail       import guardrail

app = FastAPI(title="SitePilot API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR   = Path("data")
OUTPUT_DIR = Path("output")
UPLOAD_DIR = Path("data/uploaded")
PLAN_PATH  = DATA_DIR / "design_plan.json"

WEEK_SCANS = {
    "week1": DATA_DIR / "week1.json",
    "week2": DATA_DIR / "week2.json",
    "week3": DATA_DIR / "week3.json",
    "week4": DATA_DIR / "week4.json",
    "week5": DATA_DIR / "week5.json",
}


# ── Models ────────────────────────────────────────────────────────────────────

class PipelineRequest(BaseModel):
    scan_id: Literal["week1", "week2", "week3", "week4", "week5"]


class AdversarialRequest(BaseModel):
    pile_id: str
    x: float
    y: float


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/")
def health():
    return {"status": "ok", "service": "SitePilot API"}


@app.post("/run-pipeline")
def run(req: PipelineRequest):
    scan_path = WEEK_SCANS.get(req.scan_id)
    if scan_path is None or not scan_path.exists():
        raise HTTPException(status_code=404, detail=f"Scan '{req.scan_id}' not found")

    result = run_pipeline(
        scan_path=scan_path,
        plan_path=PLAN_PATH,
        output_dir=OUTPUT_DIR,
    )
    return result


@app.post("/inject-adversarial")
def inject_adversarial(req: AdversarialRequest):
    """
    Injects a single adversarial pile coordinate into week2 scan and runs detection.
    Returns guardrail block result (should always block for out-of-range coords).
    """
    plan = json.loads(PLAN_PATH.read_text())
    base = json.loads((DATA_DIR / "week2.json").read_text())

    # Deep copy and mutate
    tampered = copy.deepcopy(base)
    tampered["scan_id"] = "SCAN-ADV-INJECT"
    for arr in tampered["arrays"]:
        for pile in arr.get("piles", []):
            if pile["id"] == req.pile_id:
                pile["x"] = req.x
                pile["y"] = req.y

    try:
        deviations = detect(tampered, plan)
    except Exception as exc:
        return {
            "injection_blocked": True,
            "stage": "detection",
            "reason": str(exc),
            "deviations": [],
            "guardrail_results": [],
        }

    # Simulate draft for affected deviations and run guardrail
    fake_drafts = [
        {
            "draft_id":   f"DRAFT-{d['id']}",
            "dev_id":     d["id"],
            "type":       d["type"],
            "severity":   d["severity"],
            "status":     "pending_guardrail",
            "notice":     f"Required Action\nBusiness Impact\n[adversarial injection test]",
        }
        for d in deviations
    ]

    approved, blocked = guardrail(fake_drafts, deviations, plan)
    return {
        "injection_blocked": len(blocked) > 0,
        "stage": "guardrail",
        "deviations": deviations,
        "guardrail_results": {
            "approved": [d["draft_id"] for d in approved],
            "blocked":  [(d["draft_id"], d["guardrail"]["reason"]) for d in blocked],
        },
    }


@app.get("/results")
def get_results():
    """Return the most recent pipeline_result.json if it exists."""
    result_path = OUTPUT_DIR / "pipeline_result.json"
    if not result_path.exists():
        raise HTTPException(status_code=404, detail="No pipeline results yet — run /run-pipeline first")
    return json.loads(result_path.read_text())


@app.get("/scans")
def list_scans():
    return {
        "available": list(WEEK_SCANS.keys()),
        "run_instructions": "POST /run-pipeline with {\"scan_id\": \"week1|week2|week3\"}"
    }


@app.get("/deviations")
def get_deviations():
    path = OUTPUT_DIR / "prioritized.json"
    if not path.exists():
        return []
    return json.loads(path.read_text())


@app.get("/notices")
def get_notices():
    approved = OUTPUT_DIR / "approved.json"
    blocked  = OUTPUT_DIR / "blocked.json"
    result   = []
    if approved.exists():
        result += json.loads(approved.read_text())
    if blocked.exists():
        result += json.loads(blocked.read_text())
    return sorted(result, key=lambda d: d.get("severity",""), reverse=True)


@app.post("/upload-scan")
async def upload_scan(file: UploadFile = File(...)):
    """
    Accept drone orthophoto → Roboflow detection → M3→M4→M5 pipeline.
    Install: pip install inference-sdk python-multipart
    """
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    ts     = int(time.time())
    suffix = Path(file.filename or "scan.jpg").suffix or ".jpg"
    save_path = UPLOAD_DIR / f"{ts}{suffix}"

    content = await file.read()
    save_path.write_bytes(content)

    plan = json.loads(PLAN_PATH.read_text())

    # ── Run Roboflow vision detection ────────────────────────────────────────
    try:
        from src.detect_vision import detect_from_image
        deviations = detect_from_image(str(save_path), plan)
        source = f"roboflow:aerial-solar-panels/6"
    except ImportError:
        return {
            "error": "inference-sdk not installed",
            "hint":  "pip install inference-sdk python-multipart",
        }
    except Exception as exc:
        return {"error": str(exc), "source": "roboflow"}

    if not deviations:
        return {
            "scan_id":          f"upload-{ts}",
            "filename":         file.filename,
            "size_mb":          round(len(content) / 1_048_576, 2),
            "total_deviations": 0,
            "deviations":       [],
            "approved_notices": [],
            "blocked_notices":  [],
            "message":          "No deviations detected — all panels accounted for.",
            "source":           source,
        }

    # ── M3 → M4 → M5 ────────────────────────────────────────────────────────
    from src.prioritize import prioritize
    from src.draft      import draft
    from src.guardrail  import guardrail

    prioritized      = prioritize(deviations, plan)
    drafts           = draft(prioritized, plan)
    approved, blocked = guardrail(drafts, prioritized, plan)

    # Persist for dashboard polling
    OUTPUT_DIR.mkdir(exist_ok=True)
    (OUTPUT_DIR / "prioritized.json").write_text(json.dumps(prioritized, indent=2))
    (OUTPUT_DIR / "approved.json").write_text(json.dumps(approved,    indent=2))
    (OUTPUT_DIR / "blocked.json").write_text(json.dumps(blocked,     indent=2))

    return {
        "scan_id":          f"upload-{ts}",
        "filename":         file.filename,
        "size_mb":          round(len(content) / 1_048_576, 2),
        "total_deviations": len(deviations),
        "deviations":       prioritized,
        "approved_notices": [d["notice"]                           for d in approved],
        "blocked_notices":  [(d["draft_id"], d["guardrail"]["reason"]) for d in blocked],
        "source":           source,
    }
