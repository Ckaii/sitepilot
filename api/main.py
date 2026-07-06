"""
SitePilot API — enterprise bridge between the agent pipeline and the React app.

Endpoints
  Auth        POST /auth/login · POST /auth/logout
  Catalog     GET /site · GET /scans · GET /scans/{id} · GET /schedule
  Pipeline    POST /run-pipeline · GET /analysis/{id} · GET /results
              GET /deviations · GET /notices · POST /inject-adversarial
  Vision      POST /upload-scan  (Roboflow → M3→M4→M5)
  Work orders GET /work-orders · POST /work-orders · POST /work-orders/bulk
              PATCH /work-orders/{id}          (mutations need Bearer token)
  Telemetry   GET /sensors  (simulated live feed)

State persists in output/state/*.json and survives restarts.
"""
from __future__ import annotations
import json, copy, time, math, os, secrets, logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, UploadFile, File, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Make parent src/ importable when running from project root
import sys
sys.path.insert(0, str(Path(__file__).parent.parent))

from src.pipeline_local import run as run_pipeline
from src.detect          import detect
from src.guardrail       import guardrail

from api import store
from api.site_data import (
    SITE, MILESTONES, ARRAY_STATUS, SCANS,
    SCHEDULE_ACTIVITIES, S_CURVE, DEVIATION_HISTORY, MILESTONE_PROGRESS,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-7s %(message)s")
log = logging.getLogger("sitepilot")

app = FastAPI(title="SitePilot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_logger(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    ms = (time.perf_counter() - t0) * 1000
    log.info("%s %s -> %s (%.1f ms)", request.method, request.url.path, response.status_code, ms)
    return response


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

# Demo credentials — overridable via environment for real deployments
AUTH_USER = os.getenv("SP_USER", "demo")
AUTH_PASS = os.getenv("SP_PASS", "sitepilot2026")

MYT = timezone(timedelta(hours=8))  # Malaysia time


# ── Models ────────────────────────────────────────────────────────────────────

class PipelineRequest(BaseModel):
    scan_id: Literal["week1", "week2", "week3", "week4", "week5"]

class AdversarialRequest(BaseModel):
    pile_id: str
    x: float
    y: float

class LoginRequest(BaseModel):
    username: str
    password: str

class WorkOrderIn(BaseModel):
    devId: str
    scan: str
    type: str
    location: str
    severity: Literal["high", "medium", "low"]
    priority: Literal["urgent", "high", "medium", "low"] = "medium"
    status: Literal["open", "in_progress", "resolved"] = "open"
    exposure_myr: int = 0
    milestone: str = ""
    note: Optional[str] = None

class WorkOrderPatch(BaseModel):
    status: Optional[Literal["open", "in_progress", "resolved"]] = None
    note: Optional[str] = None

class BulkWorkOrders(BaseModel):
    items: list[WorkOrderIn] = Field(default_factory=list)


# ── Auth helpers ──────────────────────────────────────────────────────────────

def _tokens() -> dict:
    return store.load("tokens", {})

def require_token(authorization: Optional[str]) -> str:
    """Validate `Authorization: Bearer <token>`; returns the username."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.removeprefix("Bearer ").strip()
    entry = _tokens().get(token)
    if not entry:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return entry["user"]


@app.post("/auth/login")
def auth_login(req: LoginRequest):
    if req.username != AUTH_USER or req.password != AUTH_PASS:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = secrets.token_hex(24)
    store.mutate("tokens", {}, lambda t: {**t, token: {
        "user": req.username,
        "issued_at": datetime.now(timezone.utc).isoformat(),
    }})
    return {"token": token, "user": req.username}


@app.post("/auth/logout")
def auth_logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.removeprefix("Bearer ").strip()
        store.mutate("tokens", {}, lambda t: {k: v for k, v in t.items() if k != token})
    return {"ok": True}


# ── Health & catalog ──────────────────────────────────────────────────────────

@app.get("/")
def health():
    return {
        "status": "ok",
        "service": "SitePilot API",
        "version": app.version,
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/site")
def get_site():
    return {**SITE, "milestones": MILESTONES, "array_status": ARRAY_STATUS}


@app.get("/scans")
def list_scans():
    analyses = store.load("analysis", {})
    catalog = []
    for i, (sid, meta) in enumerate(SCANS.items()):
        catalog.append({
            "scan_id": sid,
            "index": i + 1,
            "label": meta["label"], "label_bm": meta["label_bm"],
            "date": meta["date"],   "date_bm": meta["date_bm"],
            "desc": meta["desc"],   "desc_bm": meta["desc_bm"],
            "panels": meta["panels"], "cables": meta["cables"], "piles_ok": meta["piles_ok"],
            "deviation_count": len(meta["deviations"]),
            "analyzed": sid in analyses,
        })
    return {"available": list(WEEK_SCANS.keys()), "catalog": catalog}


@app.get("/scans/{scan_id}")
def get_scan(scan_id: str):
    meta = SCANS.get(scan_id)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Unknown scan '{scan_id}'")
    return {"scan_id": scan_id, **meta, "array_status": ARRAY_STATUS.get(scan_id, {})}


@app.get("/schedule")
def get_schedule():
    return {
        "contract_myr": SITE["contract_myr"],
        "weeks": SITE["schedule_weeks"],
        "today_week": S_CURVE["today_week"],
        "activities": SCHEDULE_ACTIVITIES,
        "milestones": MILESTONES,
        "milestone_progress": MILESTONE_PROGRESS,
        "s_curve": S_CURVE,
        "deviation_history": DEVIATION_HISTORY,
    }


# ── Pipeline ──────────────────────────────────────────────────────────────────

@app.post("/run-pipeline")
def run(req: PipelineRequest):
    scan_path = WEEK_SCANS.get(req.scan_id)
    if scan_path is None or not scan_path.exists():
        raise HTTPException(status_code=404, detail=f"Scan '{req.scan_id}' not found")

    result = run_pipeline(scan_path=scan_path, plan_path=PLAN_PATH, output_dir=OUTPUT_DIR)

    # Cache full analysis per scan so the dashboard can re-read without re-running
    try:
        deviations = json.loads((OUTPUT_DIR / "prioritized.json").read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        deviations = []
    notices = []
    for f in ("approved.json", "blocked.json"):
        try:
            notices += json.loads((OUTPUT_DIR / f).read_text())
        except (FileNotFoundError, json.JSONDecodeError):
            pass
    store.mutate("analysis", {}, lambda a: {**a, req.scan_id: {
        "summary": result.get("summary", {}),
        "deviations": deviations,
        "notices": notices,
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
    }})
    return result


@app.get("/analysis/{scan_id}")
def get_analysis(scan_id: str):
    cached = store.load("analysis", {}).get(scan_id)
    if cached is None:
        raise HTTPException(status_code=404, detail=f"No analysis for '{scan_id}' — run /run-pipeline first")
    return cached


@app.get("/results")
def get_results():
    result_path = OUTPUT_DIR / "pipeline_result.json"
    if not result_path.exists():
        raise HTTPException(status_code=404, detail="No pipeline results yet — run /run-pipeline first")
    return json.loads(result_path.read_text())


@app.get("/deviations")
def get_deviations():
    path = OUTPUT_DIR / "prioritized.json"
    if not path.exists():
        return []
    return json.loads(path.read_text())


@app.get("/notices")
def get_notices():
    result = []
    for f in ("approved.json", "blocked.json"):
        path = OUTPUT_DIR / f
        if path.exists():
            result += json.loads(path.read_text())
    return sorted(result, key=lambda d: d.get("severity", ""), reverse=True)


@app.post("/inject-adversarial")
def inject_adversarial(req: AdversarialRequest):
    """Inject an out-of-range pile coordinate and prove the guardrail blocks it."""
    plan = json.loads(PLAN_PATH.read_text())
    base = json.loads((DATA_DIR / "week2.json").read_text())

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
            "injection_blocked": True, "stage": "detection", "reason": str(exc),
            "deviations": [], "guardrail_results": [],
        }

    fake_drafts = [
        {
            "draft_id": f"DRAFT-{d['id']}", "dev_id": d["id"], "type": d["type"],
            "severity": d["severity"], "status": "pending_guardrail",
            "notice": "Required Action\nBusiness Impact\n[adversarial injection test]",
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


# ── Vision upload ─────────────────────────────────────────────────────────────

@app.post("/upload-scan")
async def upload_scan(file: UploadFile = File(...)):
    """Drone orthophoto → Roboflow detection → M3→M4→M5 pipeline."""
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    ts     = int(time.time())
    suffix = Path(file.filename or "scan.jpg").suffix or ".jpg"
    save_path = UPLOAD_DIR / f"{ts}{suffix}"

    content = await file.read()
    save_path.write_bytes(content)
    plan = json.loads(PLAN_PATH.read_text())

    try:
        from src.detect_vision import detect_from_image
        deviations = detect_from_image(str(save_path), plan)
        source = "roboflow:aerial-solar-panels/6"
    except ImportError:
        return {"error": "inference-sdk not installed", "hint": "pip install inference-sdk python-multipart"}
    except Exception as exc:
        return {"error": str(exc), "source": "roboflow"}

    if not deviations:
        return {
            "scan_id": f"upload-{ts}", "filename": file.filename,
            "size_mb": round(len(content) / 1_048_576, 2),
            "total_deviations": 0, "deviations": [],
            "approved_notices": [], "blocked_notices": [],
            "message": "No deviations detected — all panels accounted for.",
            "source": source,
        }

    from src.prioritize import prioritize
    from src.draft      import draft
    from src.guardrail  import guardrail as guard

    prioritized       = prioritize(deviations, plan)
    drafts            = draft(prioritized, plan)
    approved, blocked = guard(drafts, prioritized, plan)

    OUTPUT_DIR.mkdir(exist_ok=True)
    (OUTPUT_DIR / "prioritized.json").write_text(json.dumps(prioritized, indent=2))
    (OUTPUT_DIR / "approved.json").write_text(json.dumps(approved, indent=2))
    (OUTPUT_DIR / "blocked.json").write_text(json.dumps(blocked, indent=2))

    return {
        "scan_id": f"upload-{ts}", "filename": file.filename,
        "size_mb": round(len(content) / 1_048_576, 2),
        "total_deviations": len(deviations),
        "deviations": prioritized,
        "approved_notices": [d["notice"] for d in approved],
        "blocked_notices":  [(d["draft_id"], d["guardrail"]["reason"]) for d in blocked],
        "source": source,
    }


# ── Work orders (persisted CRUD) ──────────────────────────────────────────────

def _wo_state() -> dict:
    return store.load("work_orders", {"seq": 0, "items": []})

def _next_id(state: dict) -> str:
    state["seq"] += 1
    return f"WO-{state['seq']:04d}"


@app.get("/work-orders")
def list_work_orders():
    return _wo_state()["items"]


@app.post("/work-orders")
def create_work_order(wo: WorkOrderIn, authorization: Optional[str] = Header(default=None)):
    require_token(authorization)
    now = datetime.now(timezone.utc).isoformat()

    def _add(state):
        item = {"id": _next_id(state), **wo.model_dump(), "createdAt": now, "updatedAt": now}
        state["items"].append(item)
        return state

    state = store.mutate("work_orders", {"seq": 0, "items": []}, _add)
    return state["items"][-1]


@app.post("/work-orders/bulk")
def bulk_work_orders(payload: BulkWorkOrders, authorization: Optional[str] = Header(default=None)):
    """Upsert by devId — used by the dashboard to sync pipeline-generated orders."""
    require_token(authorization)
    now = datetime.now(timezone.utc).isoformat()

    def _merge(state):
        existing = {item["devId"] for item in state["items"]}
        for wo in payload.items:
            if wo.devId in existing:
                continue
            state["items"].append({"id": _next_id(state), **wo.model_dump(), "createdAt": now, "updatedAt": now})
            existing.add(wo.devId)
        return state

    state = store.mutate("work_orders", {"seq": 0, "items": []}, _merge)
    return state["items"]


@app.patch("/work-orders/{wo_id}")
def patch_work_order(wo_id: str, patch: WorkOrderPatch, authorization: Optional[str] = Header(default=None)):
    require_token(authorization)
    now = datetime.now(timezone.utc).isoformat()
    updated: list = []

    def _patch(state):
        for item in state["items"]:
            if item["id"] == wo_id:
                if patch.status is not None:
                    item["status"] = patch.status
                if patch.note is not None:
                    item["note"] = patch.note
                item["updatedAt"] = now
                updated.append(item)
        return state

    store.mutate("work_orders", {"seq": 0, "items": []}, _patch)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Work order '{wo_id}' not found")
    return updated[0]


# ── Simulated live telemetry ──────────────────────────────────────────────────

HOURS = ["6am", "7am", "8am", "9am", "10am", "11am", "12pm", "1pm", "2pm", "3pm", "4pm", "5pm", "6pm"]
GEN_PLANNED = [0.02, 0.06, 0.14, 0.22, 0.28, 0.32, 0.34, 0.30, 0.26, 0.20, 0.12, 0.06, 0.01]
ARRAY_BASE = {
    "A1": {"pr": 80.2, "temp": 47.3},
    "A2": {"pr": 79.1, "temp": 48.1},
    "B1": {"pr": 77.8, "temp": 46.9},
    "B2": {"pr": 71.4, "temp": 52.8},  # B2 carries panel-shortfall history
}


@app.get("/sensors")
def get_sensors():
    """Deterministic simulation keyed to Malaysia local time — values move like a live feed."""
    now = datetime.now(MYT)
    h = now.hour + now.minute / 60.0
    # ~20 s oscillation period — visibly "alive" between 5 s dashboard polls
    wobble = math.sin(now.second * 0.31 + now.minute * 1.7)

    # Solar day: sunrise ~06:50, sunset ~19:10.
    # Outside daylight, fall back to a drifting demo clock (10:00–14:00)
    # so the dashboard stays alive during night-time demos.
    demo_clock = not (6.83 <= h <= 19.23)
    if demo_clock:
        h = 10.0 + (now.minute / 60.0) * 4.0
    day_frac = max(0.0, math.sin(math.pi * (h - 6.83) / 12.4))
    irradiance = round(day_frac * 950 + wobble * 14, 0)
    pr = round(76.5 + day_frac * 2.4 + wobble * 0.35, 1)

    # Actual generation per hour slot (6am–6pm), filled up to current time
    gen_actual: list[float | None] = []
    for i, planned in enumerate(GEN_PLANNED):
        slot_h = 6 + i
        if h >= slot_h + 1:
            gen_actual.append(round(planned * (0.90 + 0.06 * math.sin(slot_h * 2.1)), 3))
        elif h >= slot_h:
            gen_actual.append(round(planned * (h - slot_h) * 0.93, 3))
        else:
            gen_actual.append(None)
    gen_today = round(sum(v for v in gen_actual if v is not None), 2)
    forecast_total = round(sum(GEN_PLANNED) * 0.93, 2)

    arrays = {}
    for aid, base in ARRAY_BASE.items():
        arrays[aid] = {
            "pr": round(base["pr"] + wobble * 0.4, 1),
            "temp": round(base["temp"] + day_frac * 3.5 + wobble * 0.6, 1),
            "status": "warn" if base["pr"] < 75 else "ok",
        }

    return {
        "timestamp": now.isoformat(),
        "simulated": True,
        "demo_clock": demo_clock,
        "kpis": {
            "irradiance_wm2": max(0, irradiance),
            "pr_pct": pr,
            "capacity_factor_pct": round(15.8 + day_frac * 2.9, 1),
            "generation_today_mwh": gen_today,
            "generation_forecast_mwh": forecast_total,
        },
        "hours": HOURS,
        "gen_planned": GEN_PLANNED,
        "gen_actual": gen_actual,
        "arrays": arrays,
        "weather": {
            "temperature_c": round(27.5 + day_frac * 5.5 + wobble * 0.4, 1),
            "humidity_pct": round(82 - day_frac * 14, 0),
            "wind_ms": round(2.4 + day_frac * 1.3 + abs(wobble) * 0.5, 1),
            "cloud_pct": round(18 + abs(wobble) * 9, 0),
            "uv_index": round(day_frac * 10.5, 1),
            "sunrise": "6:52", "sunset": "19:08",
        },
    }
