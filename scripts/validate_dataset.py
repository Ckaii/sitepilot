#!/usr/bin/env python3
"""M1 validation: check schema and answer-key consistency."""
import json, sys, math
from pathlib import Path

REQUIRED_SCAN_KEYS = {"scan_id", "week", "timestamp", "site_id", "arrays"}
REQUIRED_ARRAY_KEYS = {"id", "panels_count", "piles"}
REQUIRED_PILE_KEYS  = {"id", "x", "y"}

def load(path: Path):
    with open(path) as f:
        return json.load(f)

def check_scan(scan: dict, label: str) -> list[str]:
    errors = []
    for k in REQUIRED_SCAN_KEYS:
        if k not in scan:
            errors.append(f"{label}: missing field '{k}'")
    for arr in scan.get("arrays", []):
        for k in REQUIRED_ARRAY_KEYS:
            if k not in arr:
                errors.append(f"{label}/{arr.get('id','?')}: missing '{k}'")
        for pile in arr.get("piles", []):
            for k in REQUIRED_PILE_KEYS:
                if k not in pile:
                    errors.append(f"{label}/{arr.get('id','?')}/{pile.get('id','?')}: missing pile field '{k}'")
    return errors

def verify_answer_key(data_dir: Path, key: dict) -> list[str]:
    errors = []
    plan = load(data_dir / "design_plan.json")
    plan_piles = {p["id"]: p for arr in plan["arrays"] for p in arr["piles"]}

    for scan_id, deviations in key.items():
        if scan_id == "_note" or isinstance(deviations, str):
            continue
        for dev in deviations:
            t = dev["type"]
            if t == "pile_offset":
                if dev["pile_id"] not in plan_piles:
                    errors.append(f"answer_key/{scan_id}: unknown pile_id '{dev['pile_id']}'")
                else:
                    ex = plan_piles[dev["pile_id"]]
                    computed = math.hypot(dev["actual_x"] - ex["x"], dev["actual_y"] - ex["y"])
                    if abs(computed - dev["offset_m"]) > 0.01:
                        errors.append(f"answer_key/{scan_id}: offset_m mismatch for {dev['pile_id']}"
                                      f" (computed={computed:.3f}, stated={dev['offset_m']})")
            elif t == "panel_count_shortfall":
                if dev["expected"] != plan["panels_per_array"]:
                    errors.append(f"answer_key/{scan_id}: expected panels mismatch for {dev['array_id']}")
                if dev["shortfall"] != dev["expected"] - dev["actual"]:
                    errors.append(f"answer_key/{scan_id}: shortfall arithmetic error for {dev['array_id']}")
    return errors

def main(data_dir: str):
    d = Path(data_dir)
    errors = []

    for week in ["week1", "week2", "week3"]:
        path = d / f"{week}.json"
        if not path.exists():
            errors.append(f"Missing {path}")
            continue
        scan = load(path)
        errors += check_scan(scan, week)

    # Adversarial — only check it exists, not schema (it's intentionally malformed)
    if not (d / "adversarial.json").exists():
        errors.append("Missing adversarial.json")

    key_path = d / "answer_key.json"
    if not key_path.exists():
        errors.append("Missing answer_key.json")
    else:
        errors += verify_answer_key(d, load(key_path))

    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print(f"  FAIL: {e}")
        sys.exit(1)
    else:
        print("PASS: Dataset validation OK - schema clean, answer key consistent")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data")
