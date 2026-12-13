"""Writes scripts/fixture_py.json: random daily bars + what edge-scanner scanner/top12.py analyze() says about them.
verify_top12.ts runs the TypeScript port on the same bars and must match every field and math line (1:1 port check).
Run with the edge-scanner venv:  ..\\edge-scanner\\.venv\\Scripts\\python scripts\\make_fixture.py
"""
import json, random, sys
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "edge-scanner"))
import pandas as pd
from scanner.top12 import ET, analyze

out = []
for seed, n, mode, now in [(1, 300, "live", datetime(2027, 1, 1, tzinfo=ET)), (2, 260, "friday", datetime(2026, 12, 16, 12, 0, tzinfo=ET)),
                            (3, 60, "live", datetime(2027, 1, 1, tzinfo=ET)), (4, 16, "live", datetime(2027, 1, 1, tzinfo=ET)),
                            (5, 230, "friday", datetime(2026, 12, 19, 9, 0, tzinfo=ET))]:
    rnd = random.Random(seed)
    idx = pd.bdate_range(end="2026-12-18", periods=n)
    p, rows = 100.0, []
    for d in idx:
        o = p; c = max(1.0, p * (1 + rnd.gauss(0.001, 0.025)))
        h = max(o, c) * (1 + abs(rnd.gauss(0, 0.01))); l = min(o, c) * (1 - abs(rnd.gauss(0, 0.01)))
        rows.append([round(o, 2), round(h, 2), round(l, 2), round(c, 2), float(rnd.randint(1, 50) * 1e6)]); p = c
    df = pd.DataFrame(rows, index=idx, columns=["open", "high", "low", "close", "volume"])
    res = analyze(df, mode, now)
    out.append({"mode": mode, "now": now.isoformat(), "bars": [{"d": d.date().isoformat(), "o": r[0], "h": r[1], "l": r[2], "c": r[3], "v": r[4]} for d, r in zip(idx, rows)],
                "py": res})
Path(__file__).with_name("fixture_py.json").write_text(json.dumps(out, default=float), encoding="utf-8")
print("wrote", len(out), "cases")
