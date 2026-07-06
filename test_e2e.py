"""
SitePilot — End-to-End Test Script
Run: python test_e2e.py

Tests every layer in order:
  1. Python modules (M2-M5) — no server needed
  2. FastAPI endpoints (need: uvicorn api.main:app --reload --port 8000)
  3. Roboflow vision model (need: pip install inference-sdk)
  4. Full upload-scan flow

Usage:
  python test_e2e.py          # all tests
  python test_e2e.py --quick  # skip Roboflow (offline mode)
"""
from __future__ import annotations
import sys, json, time, io, os
from pathlib import Path

BASE_URL = "http://localhost:8000"
PLAN_PATH = Path("data/design_plan.json")
QUICK = "--quick" in sys.argv

# ── Colours ──────────────────────────────────────────────────────────────────
GREEN  = "\033[92m"
RED    = "\033[91m"
YELLOW = "\033[93m"
BLUE   = "\033[94m"
BOLD   = "\033[1m"
RESET  = "\033[0m"

passed = failed = skipped = 0

def ok(msg: str):
    global passed; passed += 1
    print(f"  {GREEN}✓{RESET}  {msg}")

def fail(msg: str, detail: str = ""):
    global failed; failed += 1
    print(f"  {RED}✗{RESET}  {msg}")
    if detail: print(f"     {RED}{detail}{RESET}")

def skip(msg: str):
    global skipped; skipped += 1
    print(f"  {YELLOW}~{RESET}  {msg} (skipped)")

def section(title: str):
    print(f"\n{BOLD}{BLUE}── {title} {'─'*(50-len(title))}{RESET}")


# ════════════════════════════════════════════════════════════════════════════
# 1. MODULE TESTS — no server required
# ════════════════════════════════════════════════════════════════════════════
section("1. Python Pipeline Modules (M2–M5)")

# M2 — detect.py
try:
    from src.detect import detect
    plan = json.loads(PLAN_PATH.read_text())
    scan = json.loads(Path("data/week2.json").read_text())
    devs = detect(scan, plan)
    assert isinstance(devs, list), "detect() must return list"
    assert len(devs) > 0,          "week2 should have deviations"
    ok(f"M2 detect()  →  {len(devs)} deviation(s) found")
except Exception as e:
    fail("M2 detect()", str(e))

# M3 — prioritize.py
try:
    from src.prioritize import prioritize
    prio = prioritize(devs, plan)
    assert isinstance(prio, list)
    assert all("exposure_myr" in d for d in prio), "missing exposure_myr"
    ok(f"M3 prioritize()  →  top severity: {prio[0]['severity'] if prio else 'n/a'}")
except Exception as e:
    fail("M3 prioritize()", str(e))

# M4 — draft.py
try:
    from src.draft import draft
    drafts = draft(prio, plan)
    assert isinstance(drafts, list)
    assert all("notice" in d for d in drafts), "missing notice field"
    ok(f"M4 draft()  →  {len(drafts)} notice(s) drafted")
except Exception as e:
    fail("M4 draft()", str(e))

# M5 — guardrail.py
try:
    from src.guardrail import guardrail
    approved, blocked = guardrail(drafts, prio, plan)
    assert isinstance(approved, list)
    assert isinstance(blocked, list)
    ok(f"M5 guardrail()  →  {len(approved)} approved, {len(blocked)} blocked")
except Exception as e:
    fail("M5 guardrail()", str(e))

# M6A — pipeline_local.py
try:
    from src.pipeline_local import run as run_pipeline
    result = run_pipeline(
        scan_path=Path("data/week2.json"),
        plan_path=PLAN_PATH,
        output_dir=Path("output"),
    )
    summary = result.get("summary", result)
    assert summary.get("total_deviations", 0) >= 0
    ok(f"M6A pipeline_local()  →  {summary['total_deviations']} deviation(s), "
       f"{summary.get('approved_notices',0)} notices approved")
except Exception as e:
    fail("M6A pipeline_local()", str(e))


# ════════════════════════════════════════════════════════════════════════════
# 2. FASTAPI ENDPOINT TESTS
# ════════════════════════════════════════════════════════════════════════════
section("2. FastAPI Endpoints  (http://localhost:8000)")

try:
    import requests
except ImportError:
    print(f"  {YELLOW}  requests not installed — pip install requests{RESET}")
    requests = None  # type: ignore

def get(path: str):
    assert requests, "requests not installed"
    r = requests.get(f"{BASE_URL}{path}", timeout=8)
    r.raise_for_status()
    return r.json()

def post(path: str, **kwargs):
    assert requests, "requests not installed"
    r = requests.post(f"{BASE_URL}{path}", timeout=30, **kwargs)
    r.raise_for_status()
    return r.json()

if not requests:
    skip("All API tests (requests not installed)")
else:
    # Health check
    try:
        data = get("/")
        assert data.get("status") == "ok"
        ok("GET /  →  API online")
    except Exception as e:
        fail("GET /  →  API offline", f"{e}\n     Start with: uvicorn api.main:app --reload --port 8000")

    # List scans
    try:
        data = get("/scans")
        assert "available" in data
        ok(f"GET /scans  →  {data['available']}")
    except Exception as e:
        fail("GET /scans", str(e))

    # Run pipeline (week1 — fast)
    try:
        data = post("/run-pipeline", json={"scan_id": "week1"})
        s = data.get("summary", data)
        ok(f"POST /run-pipeline week1  →  {s.get('total_deviations','?')} deviation(s)")
    except Exception as e:
        fail("POST /run-pipeline", str(e))

    # Run pipeline (week2 — should have deviations)
    try:
        data = post("/run-pipeline", json={"scan_id": "week2"})
        s = data.get("summary", data)
        assert s.get("total_deviations", 0) > 0, "week2 should have deviations"
        ok(f"POST /run-pipeline week2  →  {s['total_deviations']} deviation(s), "
           f"{s.get('approved_notices',0)} notices approved")
    except Exception as e:
        fail("POST /run-pipeline week2", str(e))

    # GET results
    try:
        data = get("/results")
        s = data.get("summary", data)
        ok(f"GET /results  →  {s.get('total_deviations','?')} deviation(s) cached")
    except Exception as e:
        fail("GET /results", str(e))

    # Notices
    try:
        data = get("/notices")
        assert isinstance(data, list)
        ok(f"GET /notices  →  {len(data)} notice(s)")
    except Exception as e:
        fail("GET /notices", str(e))

    # Adversarial injection
    try:
        data = post("/inject-adversarial", json={"pile_id": "A1-P3", "x": 9999.0, "y": 9999.0})
        assert "injection_blocked" in data
        blocked_adv = data["injection_blocked"]
        ok(f"POST /inject-adversarial  →  blocked={blocked_adv} ({'✓ guardrail works' if blocked_adv else '⚠ check guardrail'})")
    except Exception as e:
        fail("POST /inject-adversarial", str(e))


# ════════════════════════════════════════════════════════════════════════════
# 2b. ENTERPRISE ENDPOINTS — auth, catalog, telemetry, work orders
# ════════════════════════════════════════════════════════════════════════════
section("2b. Enterprise Endpoints")

if not requests:
    skip("Enterprise endpoint tests (requests not installed)")
else:
    token = None

    # Auth
    try:
        data = post("/auth/login", json={"username": "demo", "password": "sitepilot2026"})
        token = data["token"]
        ok("POST /auth/login  →  token issued")
        r = requests.post(f"{BASE_URL}/auth/login", json={"username": "x", "password": "y"}, timeout=8)
        assert r.status_code == 401
        ok("POST /auth/login (bad creds)  →  401 rejected")
    except Exception as e:
        fail("POST /auth/login", str(e))

    # Catalog
    try:
        data = get("/site")
        assert data["site_id"] and data["array_zones"] and data["milestones"]
        ok(f"GET /site  →  {data['site_id']} · {len(data['array_zones'])} arrays · {len(data['milestones'])} milestones")
    except Exception as e:
        fail("GET /site", str(e))

    try:
        data = get("/scans/week2")
        assert len(data["deviations"]) == 3
        ok(f"GET /scans/week2  →  {data['label']} · {len(data['deviations'])} deviations")
    except Exception as e:
        fail("GET /scans/{id}", str(e))

    try:
        data = get("/schedule")
        assert len(data["activities"]) == 6 and len(data["milestones"]) == 4
        ok(f"GET /schedule  →  {len(data['activities'])} activities · contract RM {data['contract_myr']:,}")
    except Exception as e:
        fail("GET /schedule", str(e))

    # Live telemetry
    try:
        data = get("/sensors")
        k = data["kpis"]
        assert k["irradiance_wm2"] >= 0 and len(data["gen_planned"]) == 13
        ok(f"GET /sensors  →  {k['irradiance_wm2']} W/m² · PR {k['pr_pct']}% · demo_clock={data['demo_clock']}")
    except Exception as e:
        fail("GET /sensors", str(e))

    # Work orders CRUD (auth-gated)
    try:
        r = requests.post(f"{BASE_URL}/work-orders", json={
            "devId": "E2E-NOAUTH", "scan": "week2", "type": "t", "location": "l", "severity": "low"},
            timeout=8)
        assert r.status_code == 401
        ok("POST /work-orders (no token)  →  401 rejected")
    except Exception as e:
        fail("work-orders auth gate", str(e))

    if token:
        H = {"Authorization": f"Bearer {token}"}
        try:
            wo = post("/work-orders", json={
                "devId": f"E2E-{int(time.time())}", "scan": "week2", "type": "pile_offset",
                "location": "A1-P3", "severity": "high", "priority": "urgent",
                "exposure_myr": 1000, "milestone": "MS-1"}, headers=H)
            patched = requests.patch(f"{BASE_URL}/work-orders/{wo['id']}",
                                     json={"status": "resolved"}, headers=H, timeout=8).json()
            assert patched["status"] == "resolved"
            listed = get("/work-orders")
            ok(f"WO create/patch/list  →  {wo['id']} resolved · {len(listed)} total on server")
        except Exception as e:
            fail("work-orders CRUD", str(e))
    else:
        skip("work-orders CRUD (no token)")


# ════════════════════════════════════════════════════════════════════════════
# 3. ROBOFLOW VISION MODEL
# ════════════════════════════════════════════════════════════════════════════
section("3. Roboflow Vision Model  (aerial-solar-panels/6)")

if QUICK:
    skip("Roboflow (--quick flag)")
else:
    # Test 3a: SDK import
    try:
        from inference_sdk import InferenceHTTPClient, InferenceConfiguration
        ok("inference-sdk import")
    except ImportError:
        fail("inference-sdk not installed", "pip install inference-sdk")

    # Test 3b: API connection (with a tiny synthetic image)
    try:
        from inference_sdk import InferenceHTTPClient, InferenceConfiguration
        from PIL import Image

        # Create a tiny 64×64 green image (solar-field-ish colour)
        img = Image.new("RGB", (64, 64), color=(34, 85, 34))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        buf.seek(0)

        test_img = Path("data/uploaded/_test_probe.jpg")
        test_img.parent.mkdir(parents=True, exist_ok=True)
        test_img.write_bytes(buf.getvalue())

        client = InferenceHTTPClient(
            api_url="https://detect.roboflow.com",
            api_key="RVOtEiYwLqZ7oAF3YMcr",
        )
        client.configure(InferenceConfiguration(confidence_threshold=0.25))
        result = client.infer(str(test_img), model_id="aerial-solar-panels/6")
        preds = result.get("predictions", [])
        ok(f"Roboflow API connection  →  {len(preds)} panel(s) in test image (expected 0)")
        test_img.unlink(missing_ok=True)
    except ImportError:
        skip("Roboflow API (PIL not installed — pip install Pillow)")
    except Exception as e:
        fail("Roboflow API connection", str(e))

    # Test 3c: detect_vision.py adapter
    try:
        from src.detect_vision import detect_from_image
        plan = json.loads(PLAN_PATH.read_text())

        # Use a real-ish test: send the same tiny image
        test_img2 = Path("data/uploaded/_test2.jpg")
        try:
            from PIL import Image
            img2 = Image.new("RGB", (128, 128), color=(34, 85, 34))
            buf2 = io.BytesIO(); img2.save(buf2, format="JPEG"); buf2.seek(0)
            test_img2.write_bytes(buf2.getvalue())
        except ImportError:
            # Fallback: copy any jpg from uploads
            existing = list(Path("data/uploaded").glob("*.jpg"))
            if existing:
                import shutil; shutil.copy(existing[0], test_img2)
            else:
                raise FileNotFoundError("No test image available and PIL not installed")

        devs_vis = detect_from_image(str(test_img2), plan)
        ok(f"detect_vision.detect_from_image()  →  {len(devs_vis)} deviation(s)")
        test_img2.unlink(missing_ok=True)
    except Exception as e:
        fail("detect_vision.detect_from_image()", str(e))


# ════════════════════════════════════════════════════════════════════════════
# 4. UPLOAD-SCAN END-TO-END
# ════════════════════════════════════════════════════════════════════════════
section("4. Full Upload-Scan Flow  (POST /upload-scan)")

if QUICK or not requests:
    skip("Upload-scan test (--quick or requests missing)")
else:
    try:
        # Generate a minimal test JPEG
        try:
            from PIL import Image
            img = Image.new("RGB", (256, 256), color=(34, 85, 34))
            buf = io.BytesIO(); img.save(buf, format="JPEG"); buf.seek(0)
            img_bytes = buf.getvalue()
        except ImportError:
            # 1×1 pixel white JPEG (minimal valid JPEG)
            img_bytes = bytes([
                0xFF,0xD8,0xFF,0xE0,0x00,0x10,0x4A,0x46,0x49,0x46,0x00,0x01,
                0x01,0x00,0x00,0x01,0x00,0x01,0x00,0x00,0xFF,0xDB,0x00,0x43,
                0x00,0x08,0x06,0x06,0x07,0x06,0x05,0x08,0x07,0x07,0x07,0x09,
                0x09,0x08,0x0A,0x0C,0x14,0x0D,0x0C,0x0B,0x0B,0x0C,0x19,0x12,
                0x13,0x0F,0x14,0x1D,0x1A,0x1F,0x1E,0x1D,0x1A,0x1C,0x1C,0x20,
                0x24,0x2E,0x27,0x20,0x22,0x2C,0x23,0x1C,0x1C,0x28,0x37,0x29,
                0x2C,0x30,0x31,0x34,0x34,0x34,0x1F,0x27,0x39,0x3D,0x38,0x32,
                0x3C,0x2E,0x33,0x34,0x32,0xFF,0xC0,0x00,0x0B,0x08,0x00,0x01,
                0x00,0x01,0x01,0x01,0x11,0x00,0xFF,0xC4,0x00,0x1F,0x00,0x00,
                0x01,0x05,0x01,0x01,0x01,0x01,0x01,0x01,0x00,0x00,0x00,0x00,
                0x00,0x00,0x00,0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,
                0x09,0x0A,0x0B,0xFF,0xC4,0x00,0xB5,0x10,0x00,0x02,0x01,0x03,
                0x03,0x02,0x04,0x03,0x05,0x05,0x04,0x04,0x00,0x00,0x01,0x7D,
                0xFF,0xDA,0x00,0x08,0x01,0x01,0x00,0x00,0x3F,0x00,0xFB,0xD2,
                0x8A,0x28,0x03,0xFF,0xD9
            ])

        files = {"file": ("test_drone.jpg", img_bytes, "image/jpeg")}
        t0 = time.time()
        data = post("/upload-scan", files=files)
        elapsed = round(time.time() - t0, 2)

        assert "scan_id" in data, f"missing scan_id: {data}"
        devcount = data.get("total_deviations", 0)
        source   = data.get("source", "unknown")
        ok(f"POST /upload-scan  →  {devcount} deviation(s) · source: {source} · {elapsed}s")

        if devcount > 0:
            notices = data.get("approved_notices", [])
            ok(f"  Pipeline ran  →  {len(notices)} approved notice(s)")
    except Exception as e:
        fail("POST /upload-scan", str(e))


# ════════════════════════════════════════════════════════════════════════════
# SUMMARY
# ════════════════════════════════════════════════════════════════════════════
total = passed + failed + skipped
print(f"\n{'═'*55}")
print(f"{BOLD}  Result: {GREEN}{passed} passed{RESET}{BOLD}  {RED}{failed} failed{RESET}{BOLD}  {YELLOW}{skipped} skipped{RESET}{BOLD}  / {total} total{RESET}")
print(f"{'═'*55}")

if failed == 0:
    print(f"\n{GREEN}{BOLD}  ✓ All systems go — demo ready!{RESET}")
else:
    print(f"\n{RED}{BOLD}  Fix the {failed} failing test(s) above before demo.{RESET}")
    if not requests:
        print(f"\n  {YELLOW}  pip install requests{RESET}")
    print(f"\n  Make sure FastAPI is running:")
    print(f"  {BLUE}  uvicorn api.main:app --reload --port 8000{RESET}")

sys.exit(0 if failed == 0 else 1)
