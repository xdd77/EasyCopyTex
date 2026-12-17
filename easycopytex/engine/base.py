"""Shared types and helpers for EasyCopyTex recognition engines."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol


@dataclass
class Prediction:
    latex: str
    raw: str
    confidence: float | None
    tokens: int
    elapsed_ms: float
    engine: str = ""
    warnings: list[str] = field(default_factory=list)


class FormulaEngine(Protocol):
    engine_id: str
    encoder_file: str
    decoder_file: str
    providers: list[str]

    def predict(
        self,
        images: list,
        *,
        num_beams: int = 1,
        max_tokens: int = 1024,
        keep_style: bool = False,
        enhance: bool = False,
    ) -> list[Prediction]: ...


def first_not_none(*vals, default: int) -> int:
    for v in vals:
        if v is not None:
            return int(v)
    return default


def log_softmax(x: "np.ndarray") -> "np.ndarray":  # type: ignore[name-defined]
    import numpy as np

    x = x.astype(np.float32, copy=False)
    m = x.max(axis=-1, keepdims=True)
    y = x - m
    return y - np.log(np.exp(y).sum(axis=-1, keepdims=True))


def repetition_cut(tokens: list[int]) -> int | None:
    """Detect a degenerate loop at the end of ``tokens``; return the cut position or None."""
    n = len(tokens)
    if n < 80:
        return None
    for p in range(1, 33):
        reps = max(12, 160 // p) if p <= 16 else max(8, 200 // p)
        win = p * reps
        if win > n:
            continue
        tail = tokens[n - win :]
        unit = tail[:p]
        if all(tail[i] == unit[i % p] for i in range(win)):
            return n - win + p
    return None
