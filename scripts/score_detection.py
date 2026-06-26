#!/usr/bin/env python3
"""Score detection output against the answer key and print precision/recall."""
import json, sys
from pathlib import Path


def score(detected: list[dict], truth: list[dict]) -> dict:
    """
    Match by (type, location). Returns precision, recall, and per-deviation breakdown.
    """
    def key(d: dict) -> tuple:
        loc = d.get("location") or d.get("pile_id") or d.get("array_id") or d.get("cable_id", "")
        return (d["type"], loc)

    truth_keys = {key(t) for t in truth}
    det_keys   = {key(d) for d in detected}

    tp = truth_keys & det_keys
    fp = det_keys - truth_keys
    fn = truth_keys - det_keys

    precision = len(tp) / len(det_keys) if det_keys else 0.0
    recall    = len(tp) / len(truth_keys) if truth_keys else 0.0

    return {
        "precision": round(precision, 3),
        "recall":    round(recall,    3),
        "tp": sorted(tp), "fp": sorted(fp), "fn": sorted(fn),
    }


def main():
    detected_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("output/deviations.json")
    key_path      = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("data/answer_key.json")
    scan_id       = sys.argv[3]       if len(sys.argv) > 3 else None

    detected = json.loads(detected_path.read_text())
    full_key = json.loads(key_path.read_text())

    # Infer scan_id from detected list if not provided
    if scan_id is None and detected:
        scan_id = detected[0].get("snapshot_timestamp", "")
        # Try to recover scan_id from deviation ids
        first_id = detected[0].get("id", "")
        parts = first_id.split("-")
        if len(parts) >= 2:
            scan_id = "-".join(parts[:2])  # e.g. SCAN-W2

    truth = full_key.get(scan_id, [])
    if isinstance(truth, str):
        print(f"Scan {scan_id} is marked adversarial — not scored")
        return

    result = score(detected, truth)

    print(f"\nScoring: {scan_id}")
    print(f"  Precision : {result['precision']:.1%}")
    print(f"  Recall    : {result['recall']:.1%}")
    print(f"  TP: {result['tp']}")
    if result['fp']:
        print(f"  FP: {result['fp']}")
    if result['fn']:
        print(f"  FN (missed): {result['fn']}")

    if result["recall"] < 0.9:
        print("WARN: recall below 90% target")
        sys.exit(1)
    else:
        print("PASS: recall >= 90%")


if __name__ == "__main__":
    main()
