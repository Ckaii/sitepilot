"""
Site catalog — single source of truth served by the API.
Everything the frontend previously hardcoded lives here: site geometry,
scan metadata, geo-located deviations, schedule activities, milestones.
"""
from __future__ import annotations

SITE = {
    "site_id":   "SEN-EPCC-2026-01",
    "site_name": "Senawang Solar Farm — Negeri Sembilan Block A",
    "location":  "Senawang, Negeri Sembilan, Malaysia",
    "capacity_mwp": 43,
    "contract_myr": 2_500_000,
    "daily_delay_cost_myr": 8_500,
    "schedule_weeks": 14,
    "center": [2.7280, 101.9670],
    "boundary": [[2.7302, 101.9648], [2.7302, 101.9692], [2.7258, 101.9692], [2.7258, 101.9648]],
    "array_zones": {
        "A1": [[2.7300, 101.9650], [2.7300, 101.9669], [2.7282, 101.9669], [2.7282, 101.9650]],
        "A2": [[2.7300, 101.9671], [2.7300, 101.9690], [2.7282, 101.9690], [2.7282, 101.9671]],
        "B1": [[2.7280, 101.9650], [2.7280, 101.9669], [2.7260, 101.9669], [2.7260, 101.9650]],
        "B2": [[2.7280, 101.9671], [2.7280, 101.9690], [2.7260, 101.9690], [2.7260, 101.9671]],
    },
}

MILESTONES = [
    {"id": "MS-1", "name": "Foundation Complete",  "name_bm": "Asas Siap",     "week": 3,  "payment_pct": 20, "status": "complete"},
    {"id": "MS-2", "name": "Structural Complete",  "name_bm": "Struktur Siap", "week": 6,  "payment_pct": 30, "status": "complete"},
    {"id": "MS-3", "name": "Electrical Complete",  "name_bm": "Elektrik Siap", "week": 9,  "payment_pct": 30, "status": "partial"},
    {"id": "MS-4", "name": "Commissioning",        "name_bm": "Pentauliahan",  "week": 14, "payment_pct": 20, "status": "upcoming"},
]

# Per-scan array completion (panels installed / piles within spec)
ARRAY_STATUS = {
    "week1": {"A1": {"panels": 24, "pilesOk": 2}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 24, "pilesOk": 3}},
    "week2": {"A1": {"panels": 24, "pilesOk": 2}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 20, "pilesOk": 3}},
    "week3": {"A1": {"panels": 24, "pilesOk": 3}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 22, "pilesOk": 3}},
    "week4": {"A1": {"panels": 24, "pilesOk": 3}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 24, "pilesOk": 3}},
    "week5": {"A1": {"panels": 24, "pilesOk": 3}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 24, "pilesOk": 3}},
    "week6": {"A1": {"panels": 24, "pilesOk": 3}, "A2": {"panels": 24, "pilesOk": 3}, "B1": {"panels": 24, "pilesOk": 3}, "B2": {"panels": 24, "pilesOk": 3}},
}

SCANS = {
    "week1": {
        "label": "S1 — Foundation Piling", "label_bm": "S1 — Pemancangan Asas",
        "date": "May 20, 2026", "date_bm": "20 Mei 2026",
        "desc": "Piling in progress. 53/60 piles complete. A1-P3 lateral offset detected.",
        "desc_bm": "Pemancangan dalam kemajuan. 53/60 cerucuk siap. Offset A1-P3 dikesan.",
        "panels": 96, "cables": 4, "piles_ok": 11,
        "gsd": "2.1 cm/px", "area": "4.3 ha", "drone": "DJI Matrice 350 RTK",
        "deviations": [
            {"id": "D01", "lat": 2.7295, "lon": 101.9658, "type": "Pile Offset", "severity": "medium",
             "label": "A1-P3: +1.8m lateral deviation", "inv_id": "A1-INV3",
             "action": "Survey & re-drive pile A1-P3. Recheck top-of-pile alignment within ±50mm tolerance before structural steel erection."},
        ],
    },
    "week2": {
        "label": "S2 — Structural Install", "label_bm": "S2 — Pemasangan Struktur",
        "date": "May 27, 2026", "date_bm": "27 Mei 2026",
        "desc": "3 deviations detected. A1-P3 worsened. B2 panel shortfall and missing cable C-04.",
        "desc_bm": "3 sisihan dikesan. A1-P3 bertambah teruk. Kekurangan panel B2 dan kabel C-04 hilang.",
        "panels": 92, "cables": 3, "piles_ok": 11,
        "gsd": "2.1 cm/px", "area": "4.3 ha", "drone": "DJI Matrice 350 RTK",
        "deviations": [
            {"id": "D01", "lat": 2.7295, "lon": 101.9658, "type": "Pile Offset", "severity": "high",
             "label": "A1-P3: +2.1m — exceeds 2.0m threshold", "inv_id": "A1-INV3",
             "action": "STOP structural work on A1-STR3. Re-survey A1-P3 immediately. Deviation exceeds MS-1 acceptance threshold. Initiate corrective notice to civil subcontractor."},
            {"id": "D02", "lat": 2.7268, "lon": 101.9681, "type": "Panel Shortfall", "severity": "high",
             "label": "B2: 20/24 panels installed", "inv_id": "B2-INV1",
             "action": "Expedite 4 remaining panels for B2. Current shortfall risks MS-2 payment milestone. Coordinate with logistics — ETA required within 48h."},
            {"id": "D03", "lat": 2.7291, "lon": 101.9669, "type": "Missing Cable", "severity": "medium",
             "label": "DC cable C-04 absent at B1-INV4", "inv_id": "B1-INV4",
             "action": "Verify cable schedule for C-04. If omission, install DC string cable before energisation. Mark B1-INV4 as incomplete in commissioning checklist."},
        ],
    },
    "week3": {
        "label": "S3 — Pre-Electrical", "label_bm": "S3 — Pra-Elektrik",
        "date": "Jun 3, 2026", "date_bm": "3 Jun 2026",
        "desc": "Most deviations resolved. A1-P3 residual 0.22m — within tolerance.",
        "desc_bm": "Kebanyakan sisihan diselesaikan. Sisa A1-P3 0.22m — dalam toleransi.",
        "panels": 94, "cables": 4, "piles_ok": 12,
        "gsd": "2.1 cm/px", "area": "4.3 ha", "drone": "DJI Matrice 350 RTK",
        "deviations": [
            {"id": "D01", "lat": 2.7295, "lon": 101.9658, "type": "Pile Offset", "severity": "low",
             "label": "A1-P3: residual +0.22m (monitoring)", "inv_id": "A1-INV3",
             "action": "Residual within tolerance. Continue monitoring in S4. No immediate action required. Flag for final as-built record."},
        ],
    },
    "week4": {
        "label": "S4 — Structural Complete", "label_bm": "S4 — Struktur Siap",
        "date": "Jun 10, 2026", "date_bm": "10 Jun 2026",
        "desc": "All structural work complete. 96/96 panels. No deviations.",
        "desc_bm": "Semua kerja struktur siap. 96/96 panel. Tiada sisihan.",
        "panels": 96, "cables": 4, "piles_ok": 12,
        "gsd": "2.1 cm/px", "area": "4.3 ha", "drone": "DJI Matrice 350 RTK",
        "deviations": [],
    },
    "week5": {
        "label": "S5 — Electrical Start", "label_bm": "S5 — Mula Elektrik",
        "date": "Jun 17, 2026", "date_bm": "17 Jun 2026",
        "desc": "Structural sign-off complete. Electrical works at 22%. No structural deviations.",
        "desc_bm": "Pengesahan struktur siap. Kerja elektrik 22%. Tiada sisihan struktur.",
        "panels": 96, "cables": 4, "piles_ok": 12,
        "gsd": "2.1 cm/px", "area": "4.3 ha", "drone": "DJI Matrice 350 RTK",
        "deviations": [],
    },
}

SCHEDULE_ACTIVITIES = [
    {"id": "A1", "label": "Pile Ramming",       "label_bm": "Pemancangan",           "start": 1,  "end": 3,  "color": "#1D4ED8",
     "actual": {"week1": 88, "week2": 92, "week3": 100, "week4": 100, "week5": 100}},
    {"id": "A2", "label": "Structure Assembly", "label_bm": "Pemasangan Struktur",   "start": 2,  "end": 5,  "color": "#7C3AED",
     "actual": {"week1": 40, "week2": 76, "week3": 90,  "week4": 97,  "week5": 100}},
    {"id": "A3", "label": "Module Install",     "label_bm": "Pemasangan Modul",      "start": 4,  "end": 7,  "color": "#059669",
     "actual": {"week1": 0,  "week2": 92, "week3": 94,  "week4": 100, "week5": 100}},
    {"id": "A4", "label": "DC Cabling",         "label_bm": "Pendawaian DC",         "start": 5,  "end": 9,  "color": "#D97706",
     "actual": {"week1": 0,  "week2": 75, "week3": 100, "week4": 100, "week5": 100}},
    {"id": "A5", "label": "HV/LV Wiring",       "label_bm": "Pendawaian HV/LV",      "start": 8,  "end": 12, "color": "#EA580C",
     "actual": {"week1": 0,  "week2": 0,  "week3": 0,   "week4": 0,   "week5": 22}},
    {"id": "A6", "label": "Testing & Comm.",    "label_bm": "Ujian & Pentauliahan",  "start": 11, "end": 14, "color": "#DC2626",
     "actual": {"week1": 0,  "week2": 0,  "week3": 0,   "week4": 0,   "week5": 0}},
]

S_CURVE = {
    "planned":  [0, 5, 12, 20, 28, 37, 47, 55, 63, 72, 80, 88, 94, 98, 100],
    "actual":   [0, 4, 10, 16, 24, 33, 43, None, None, None, None, None, None, None, None],
    "forecast": [None, None, None, None, None, None, 43, 52, 62, 71, 80, 88, 94, 97, 100],
    "dates": ["May 6", "May 13", "May 20", "May 27", "Jun 3", "Jun 10", "Jun 17", "Jun 24",
              "Jul 1", "Jul 8", "Jul 15", "Jul 22", "Jul 29", "Aug 5", "Aug 12"],
    "today_week": 6.8,
}

DEVIATION_HISTORY = [
    {"scan": "week1", "label": "S1 · May 20", "high": 0, "medium": 1, "low": 0},
    {"scan": "week2", "label": "S2 · May 27", "high": 2, "medium": 1, "low": 0},
    {"scan": "week3", "label": "S3 · Jun 3",  "high": 0, "medium": 0, "low": 1},
    {"scan": "week4", "label": "S4 · Jun 10", "high": 0, "medium": 0, "low": 0},
    {"scan": "week5", "label": "S5 · Jun 17", "high": 0, "medium": 0, "low": 0},
]

MILESTONE_PROGRESS = {
    "week1": {"MS-1": 55,  "MS-2": 20, "MS-3": 10, "MS-4": 0},
    "week2": {"MS-1": 62,  "MS-2": 35, "MS-3": 20, "MS-4": 0},
    "week3": {"MS-1": 75,  "MS-2": 50, "MS-3": 30, "MS-4": 0},
    "week4": {"MS-1": 95,  "MS-2": 70, "MS-3": 45, "MS-4": 0},
    "week5": {"MS-1": 100, "MS-2": 88, "MS-3": 62, "MS-4": 0},
}
