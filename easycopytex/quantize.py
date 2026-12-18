"""Dynamic INT8 quantization for EasyCopyTex ONNX models (PP-FormulaNet+ L & TexTeller).

Usage:
    python -m easycopytex quantize
    python -m easycopytex quantize --model-dir models/pp_formulanet
"""

from __future__ import annotations

import logging
from pathlib import Path

from .config import detect_model_kind

log = logging.getLogger(__name__)


def quantization_targets(model_dir: Path) -> list[tuple[str, str]]:
    """Return `(source_onnx, int8_onnx)` filename pairs matching the model family."""
    kind = detect_model_kind(model_dir)
    if kind == "pp_formulanet" or (model_dir / "encoder.onnx").is_file():
        return [
            ("encoder.onnx", "encoder.int8.onnx"),
            ("decoder_model_merged.onnx", "decoder_model_merged.int8.onnx"),
        ]
    return [
        ("encoder_model.onnx", "encoder_model.int8.onnx"),
        ("decoder_model_merged.onnx", "decoder_model_merged.int8.onnx"),
    ]


def quantize_models(model_dir: str | Path, *, force: bool = False) -> list[Path]:
    """Quantize encoder and decoder ONNX models to dynamic INT8 (QUInt8 MatMul)."""
    from onnxruntime.quantization import QuantType, quantize_dynamic

    model_dir = Path(model_dir)
    outputs: list[Path] = []
    targets = quantization_targets(model_dir)
    for src_name, dst_name in targets:
        src = model_dir / src_name
        dst = model_dir / dst_name
        if not src.exists():
            raise FileNotFoundError(f"Source model not found: {src}")
        if dst.exists() and not force:
            print(f"  ✓ {dst.name} (exists, skipping; pass --force to overwrite)")
            outputs.append(dst)
            continue
        tmp = dst.with_suffix(".onnx.tmp")
        print(f"  Quantizing {src.name} -> {dst.name} ...")
        quantize_dynamic(
            model_input=str(src),
            model_output=str(tmp),
            op_types_to_quantize=["MatMul"],
            weight_type=QuantType.QUInt8,
        )
        if tmp.stat().st_size >= src.stat().st_size * 0.95:
            tmp.unlink(missing_ok=True)
            print(f"  - Skipped {dst.name} (graph uses control-flow subgraphs; FP32 decoder kept)")
            continue
        tmp.replace(dst)
        print(f"  ✓ {dst.name} ({src.stat().st_size / 1e6:.0f} MB -> {dst.stat().st_size / 1e6:.0f} MB)")
        outputs.append(dst)
    return outputs
