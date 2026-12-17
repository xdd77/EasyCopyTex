"""Accuracy / speed benchmark.

Dataset format: a folder with images and a ``labels.jsonl`` file of ``{"image": "...", "latex": "..."}`` lines.

    python scripts/benchmark.py bench_data/printed_small --beams 1
    python scripts/benchmark.py bench_data/handwritten --beams 3 --precision int8

Metrics (both computed on whitespace-free normalised strings):
  * exact  – exact string match rate
  * 1-NED  – 1 - normalised edit distance (character level), higher is better
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from easycopytex.engine import PPFormulaNetOnnx, TexTellerOnnx  # noqa: E402


def normalize(s: str) -> str:
    s = s.replace("\n", " ")
    s = re.sub(r"\\(left|right|big|Big|bigg|Bigg)(?![a-zA-Z])", "", s)
    s = re.sub(r"\\(displaystyle|textstyle|scriptstyle|mathrm|rm|operatorname)(?![a-zA-Z])", "", s)
    s = re.sub(r"\\[,;:!]|\\quad|\\qquad|~|\\ ", "", s)
    s = s.replace("{", "").replace("}", "")
    s = re.sub(r"\s+", "", s)
    return s


def edit_distance(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="+")
    ap.add_argument("--engine", default="texteller", choices=["pp_formulanet", "texteller"])
    ap.add_argument("--model-dir", default="")
    ap.add_argument("--beams", type=int, default=1)
    ap.add_argument("--enhance", action="store_true")
    ap.add_argument("--precision", default="auto", choices=["auto", "fp32", "int8"])
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--dump", default="", help="write per-sample predictions to this jsonl file")
    args = ap.parse_args()

    os.environ["ECT_PRECISION"] = args.precision
    mdir = args.model_dir or f"models/{args.engine}"
    model = PPFormulaNetOnnx(mdir, threads=args.threads) if args.engine == "pp_formulanet" else TexTellerOnnx(mdir, threads=args.threads)
    print(f"engine={args.engine} model: {model.encoder_file} + {model.decoder_file} | beams={args.beams} enhance={args.enhance}")
    dump = open(args.dump, "w", encoding="utf-8") if args.dump else None

    for data in args.data:
        root = Path(data)
        rows = [json.loads(line) for line in (root / "labels.jsonl").read_text(encoding="utf-8").splitlines() if line]
        if args.limit:
            rows = rows[: args.limit]
        exact = 0
        ned_sum = 0.0
        t_total = 0.0
        for r in rows:
            img = (root / r["image"]).read_bytes()
            t0 = time.perf_counter()
            pred = model.predict([img], num_beams=args.beams, enhance=args.enhance)[0]
            t_total += time.perf_counter() - t0
            a, b = normalize(pred.latex), normalize(r["latex"])
            ned = edit_distance(a, b) / max(len(a), len(b), 1)
            exact += a == b
            ned_sum += ned
            if dump:
                dump.write(json.dumps({"set": root.name, "image": r["image"], "gt": r["latex"], "pred": pred.latex,
                                       "ned": round(ned, 4), "conf": pred.confidence}, ensure_ascii=False) + "\n")
        n = len(rows)
        print(f"{root.name:16s} n={n:4d}  exact={exact / n * 100:5.1f}%  1-NED={(1 - ned_sum / n) * 100:5.1f}%  "
              f"avg={t_total / n * 1000:6.0f} ms/img")
    if dump:
        dump.close()


if __name__ == "__main__":
    main()
