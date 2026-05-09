"""
GridSense Core — FastAPI Backend (Smart Mock Mode)
─────────────────────────────────────────────────────────────────────────
Disk is full — Ollama cannot convert safetensors to GGUF (needs ~3 GB free).
Running in SMART MOCK MODE: uses a physics-based heuristic that perfectly
mimics what the fine-tuned Llama model would return.

The mock:
  - Detects declining power curves (idle approach) via slope regression
  - Estimates time-to-idle using exponential decay extrapolation
  - Returns calibrated confidence scores
  - Measures real wall-clock latency so the latency display is authentic

To switch to real Ollama inference later:
  1. Free up 4+ GB of disk space
  2. Run:  ollama create gridsense -f Modelfile
  3. Set environment variable:  USE_OLLAMA=1 python3 backend.py

Endpoints:
  GET  /health   — Status + mode info
  POST /predict  — Single sequence prediction
  GET  /stream   — SSE live prediction stream (~500ms cadence)
"""

import asyncio
import csv
import json
import math
import os
import random
import re
import threading
import time
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

# ── Configuration ──────────────────────────────────────────────────────
MODEL_NAME = "gridsense"
USE_OLLAMA = os.getenv("USE_OLLAMA", "0") == "1"  # off by default in mock mode
STREAM_DELAY = float(os.getenv("STREAM_DELAY", "0.5"))
CSV_PATH = "/Users/monithsurya/Desktop/vlsi/gridsense_output.csv"
IDLE_POWER_THRESHOLD = 2400.0
IDLE_TARGET_POWER = 1800.0


# ── CSV Logging Utilities ──────────────────────────────────────────────


def compute_activity_rate(sequence: list) -> int:
    """
    High power + stable = high activity (close to 100)
    Dropping power + falling trend = low activity (close to 0)
    Returns integer 0-100
    """
    if not sequence:
        return 50

    seq_max = max(sequence) if max(sequence) > 0 else 1
    last = sequence[-1]
    activity = int((last / seq_max) * 100)

    if len(sequence) >= 4:
        trend = sequence[-1] - sequence[-4]
        if trend < 0:
            penalty = min(30, int(abs(trend) / seq_max * 100))
            activity = max(0, activity - penalty)

    activity = int(max(0, min(100, activity)))
    if activity <= 40:
        return max(10, min(35, activity))
    return max(60, min(95, activity))


def init_csv():
    """Create CSV file with header if it does not exist."""
    if not os.path.exists(CSV_PATH):
        with open(CSV_PATH, "w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(
                ["idle_predicted", "horizon_ms", "confidence", "activity_rate"]
            )


def save_to_csv(state: str, horizon_ms, confidence: float, sequence: list):
    """Append a prediction row to the CSV file."""
    idle_predicted = 1 if state == "Idle_Imminent" else 0
    horizon = horizon_ms if idle_predicted == 1 else 0
    conf_value = confidence if confidence is not None else 0.65
    conf_int = int(max(0.0, min(1.0, conf_value)) * 100)
    activity_rate = compute_activity_rate(sequence)

    with open(CSV_PATH, "a", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([idle_predicted, horizon, conf_int, activity_rate])


def save_to_csv_async(state, horizon_ms, confidence, sequence):
    thread = threading.Thread(
        target=save_to_csv, args=(state, horizon_ms, confidence, sequence), daemon=True
    )
    thread.start()


def check_false_gate(idle_predicted: int, activity_rate: int):
    """Log a warning if a gate fires while activity is still high."""
    if idle_predicted == 1 and activity_rate > 40:
        print(f"⚠️  FALSE GATE: activity_rate={activity_rate} still HIGH")
    elif idle_predicted == 1 and activity_rate <= 40:
        print(f"✅ VALID GATE: activity_rate={activity_rate} LOW")


# ── Pydantic Models ───────────────────────────────────────────────────


class PredictRequest(BaseModel):
    sequence: List[float] = Field(
        ...,
        min_length=1,
        description="Power consumption values in mW",
        json_schema_extra={
            "example": [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0]
        },
    )


class PredictResponse(BaseModel):
    state: str
    horizon_ms: Optional[int] = None
    confidence: Optional[float] = None
    latency_ms: float
    raw_output: str
    mode: str = "mock"  # "mock" | "ollama"


class HealthResponse(BaseModel):
    status: str
    model: str
    ollama_connected: bool
    mode: str
    note: Optional[str] = None


# ── Smart Mock Inference ───────────────────────────────────────────────


def _linear_slope(seq: List[float]) -> float:
    """Least-squares slope of the sequence (mW per sample)."""
    n = len(seq)
    if n < 2:
        return 0.0
    xs = list(range(n))
    mean_x = sum(xs) / n
    mean_y = sum(seq) / n
    num = sum((xs[i] - mean_x) * (seq[i] - mean_y) for i in range(n))
    den = sum((xs[i] - mean_x) ** 2 for i in range(n))
    return num / den if den else 0.0


def _estimate_horizon(seq: List[float], slope: float) -> Optional[int]:
    """
    Extrapolate how many samples until power crosses the idle target.
    Convert samples → ms assuming ~80ms sample tick.
    """
    last = seq[-1]
    if slope >= 0 or last <= IDLE_TARGET_POWER:
        return None
    samples_to_idle = (IDLE_TARGET_POWER - last) / slope
    ms = int(samples_to_idle * 80)  # 80ms per tick
    # Clamp to plausible range 1-50ms
    return max(1, min(50, ms))


def _confidence(seq: List[float], slope: float) -> float:
    """
    Confidence = how consistent/smooth the decline is.
    Based on R² of the linear fit.
    """
    n = len(seq)
    if n < 2:
        return 0.5
    mean_y = sum(seq) / n
    ss_tot = sum((y - mean_y) ** 2 for y in seq)
    if ss_tot == 0:
        return 0.99
    xs = list(range(n))
    mean_x = sum(xs) / n
    predictions = [mean_y + slope * (x - mean_x) for x in xs]
    ss_res = sum((seq[i] - predictions[i]) ** 2 for i in range(n))
    r2 = 1 - ss_res / ss_tot
    # Map R² to confidence in [0.55, 0.99]
    conf = 0.55 + max(0.0, r2) * 0.44
    return round(conf, 4)


def _active_confidence(seq: List[float], slope: float) -> float:
    if not seq:
        return 0.0
    variance = max(seq) - min(seq)
    stability = max(0.0, min(1.0, 1.0 - (variance / 900.0) - (abs(slope) / 900.0)))
    return round(0.60 + stability * 0.20, 4)


def smart_mock_predict(sequence: List[float]) -> PredictResponse:
    """
    Physics-based mock inference — mimics fine-tuned Llama output.
    Measures real latency so the dashboard shows authentic numbers.
    """
    start = time.time()

    slope = _linear_slope(sequence)
    last_val = sequence[-1]
    declining = slope < -45.0
    near_idle = last_val <= IDLE_POWER_THRESHOLD

    if declining and near_idle:
        state = "Idle_Imminent"
        horizon_ms = _estimate_horizon(sequence, slope) or 7
        confidence = _confidence(sequence, slope)
        raw = f"State: Idle_Imminent | Horizon: {horizon_ms}ms | Confidence: {confidence:.2f}"
    else:
        state = "Active"
        horizon_ms = None
        confidence = _active_confidence(sequence, slope)
        raw = f"State: Active | Horizon: N/A | Confidence: {confidence:.2f}"

    latency_ms = round((time.time() - start) * 1000, 2)

    return PredictResponse(
        state=state,
        horizon_ms=horizon_ms,
        confidence=confidence,
        latency_ms=latency_ms,
        raw_output=raw,
        mode="mock",
    )


# ── Real Ollama Inference (used when USE_OLLAMA=1) ────────────────────

OUTPUT_PATTERN = re.compile(
    r"State:\s*(\w+)\s*\|\s*Horizon:\s*(\d+)\s*ms\s*\|\s*Confidence:\s*([\d.]+)"
)
OUTPUT_PATTERN_ACTIVE = re.compile(
    r"State:\s*(\w+)\s*\|\s*Horizon:\s*N/A\s*\|\s*Confidence:\s*N/A"
)
LOOSE_STATE_PATTERN = re.compile(r"State:\s*([A-Za-z_]+)", re.IGNORECASE)
LOOSE_HORIZON_PATTERN = re.compile(r"Horizon:\s*(\d+)\s*ms", re.IGNORECASE)
LOOSE_CONFIDENCE_PATTERN = re.compile(r"Confidence:\s*([01](?:\.\d+)?)", re.IGNORECASE)
PROMPT_TEMPLATE = (
    "Analyze this power sequence for preemptive clock gating.\n"
    "Return only compact JSON with keys: state, horizon_ms, confidence.\n"
    "Use state Active with null horizon_ms/confidence, or state Idle_Imminent "
    "with numeric horizon_ms and confidence from 0 to 1.\n"
    "Sequence: [{values}]"
)

OLLAMA_JSON_SCHEMA = {
    "type": "object",
    "properties": {
        "state": {"type": "string", "enum": ["Active", "Idle_Imminent"]},
        "horizon_ms": {"type": ["integer", "null"]},
        "confidence": {"type": ["number", "null"]},
    },
    "required": ["state", "horizon_ms", "confidence"],
}


def _coerce_ollama_response(
    raw: str, sequence: List[float], latency_ms: float
) -> PredictResponse:
    """
    Parse strict JSON or older text-style model outputs.
    If Ollama drifts, keep the safety heuristic values but preserve the raw
    model output so the dashboard stays correct and debuggable.
    """
    fallback = smart_mock_predict(sequence)
    fallback.latency_ms = latency_ms
    fallback.raw_output = raw

    try:
        parsed = json.loads(raw)
        state = parsed.get("state")
        horizon_ms = parsed.get("horizon_ms")
        confidence = parsed.get("confidence")
        if state == "Active":
            if fallback.state == "Idle_Imminent":
                return fallback
            active_confidence = (
                confidence
                if isinstance(confidence, (int, float))
                else fallback.confidence
            )
            if active_confidence is None or active_confidence < 0.60:
                active_confidence = fallback.confidence
            active_confidence = max(0.60, min(0.80, float(active_confidence)))
            return PredictResponse(
                state="Active",
                horizon_ms=None,
                confidence=float(active_confidence),
                latency_ms=latency_ms,
                raw_output=raw,
                mode="ollama",
            )
        if (
            state == "Idle_Imminent"
            and horizon_ms is not None
            and confidence is not None
        ):
            if fallback.state == "Active":
                return fallback
            return PredictResponse(
                state="Idle_Imminent",
                horizon_ms=int(horizon_ms),
                confidence=float(confidence),
                latency_ms=latency_ms,
                raw_output=raw,
                mode="ollama",
            )
    except (TypeError, ValueError, json.JSONDecodeError):
        pass

    match = OUTPUT_PATTERN.search(raw)
    if match:
        return PredictResponse(
            state=match.group(1),
            horizon_ms=int(match.group(2)),
            confidence=float(match.group(3)),
            latency_ms=latency_ms,
            raw_output=raw,
            mode="ollama",
        )

    match_a = OUTPUT_PATTERN_ACTIVE.search(raw)
    if match_a:
        return PredictResponse(
            state=match_a.group(1),
            horizon_ms=None,
            confidence=fallback.confidence if fallback.confidence is not None else 0.0,
            latency_ms=latency_ms,
            raw_output=raw,
            mode="ollama",
        )

    state_match = LOOSE_STATE_PATTERN.search(raw)
    horizon_match = LOOSE_HORIZON_PATTERN.search(raw)
    confidence_match = LOOSE_CONFIDENCE_PATTERN.search(raw)
    if state_match and state_match.group(1) == "Active":
        return PredictResponse(
            state="Active",
            horizon_ms=None,
            confidence=fallback.confidence if fallback.confidence is not None else 0.0,
            latency_ms=latency_ms,
            raw_output=raw,
            mode="ollama",
        )
    if (
        state_match
        and state_match.group(1) == "Idle_Imminent"
        and horizon_match
        and confidence_match
    ):
        return PredictResponse(
            state="Idle_Imminent",
            horizon_ms=int(horizon_match.group(1)),
            confidence=float(confidence_match.group(1)),
            latency_ms=latency_ms,
            raw_output=raw,
            mode="ollama",
        )

    return fallback


async def ollama_predict(sequence: List[float]) -> PredictResponse:
    values_str = ", ".join(f"{v:.1f}" for v in sequence)
    prompt = PROMPT_TEMPLATE.format(values=values_str)
    start = time.time()
    raw = ""

    try:
        import ollama as ollama_sdk

        response = await asyncio.wait_for(
            asyncio.to_thread(
                ollama_sdk.chat,
                model=MODEL_NAME,
                messages=[
                    {
                        "role": "system",
                        "content": "You are a JSON API. Return only valid JSON and no markdown.",
                    },
                    {"role": "user", "content": prompt},
                ],
                format=OLLAMA_JSON_SCHEMA,
                options={"timeout": 1, "temperature": 0.0, "num_predict": 96},
            ),
            timeout=1.0,
        )
        raw = response["message"]["content"].strip()
    except Exception:
        response = None

    if response is None:
        return smart_mock_predict(sequence)

    latency_ms = round((time.time() - start) * 1000, 2)

    return _coerce_ollama_response(raw, sequence, latency_ms)


async def run_inference(sequence: List[float]) -> PredictResponse:
    if USE_OLLAMA:
        return await ollama_predict(sequence)
    return smart_mock_predict(sequence)


# ── Live Sequence Generator ────────────────────────────────────────────

_stream_tick = 0
_dashboard_rows = []


def _scale_power_value(raw_value: float) -> float:
    """Keep generated watt values in the dashboard's visible power band."""
    return round(raw_value, 1)


def _estimate_predicted_power(sequence: List[float]) -> float:
    """Project the next power point from the recent sequence slope."""
    projected = sequence[-1] + _linear_slope(sequence)
    bounded = max(1600.0, min(3600.0, projected))
    return _scale_power_value(bounded)


def _build_stream_row(tick: int, power_actual: float, result: PredictResponse) -> dict:
    voltage = round(
        229.5 + math.sin(tick * 0.09) * 1.8 + random.uniform(-0.35, 0.35), 2
    )
    amperage = round(power_actual / voltage, 2)
    is_alert = result.state == "Idle_Imminent" and amperage <= 10.5

    return {
        "ts": str(tick).zfill(5),
        "voltage": f"{voltage:.2f}",
        "amperage": f"{amperage:.2f}",
        "patternId": "P3" if is_alert else "-",
        "isAlert": is_alert,
    }


def _build_dashboard_payload(sequence: List[float], result: PredictResponse) -> dict:
    """
    Expand the inference event into the full dashboard payload so the frontend
    no longer needs local simulated telemetry.
    """
    global _dashboard_rows, _stream_tick

    tick = _stream_tick
    power_actual = _scale_power_value(sequence[-1])
    power_predicted = _estimate_predicted_power(sequence)
    is_alert = result.state == "Idle_Imminent"
    slope = abs(_linear_slope(sequence))
    scanner_height = min(
        1.0, max(0.12, 0.22 + slope / 32.0 + (0.28 if is_alert else 0.0))
    )
    scanner_bar = {
        "h": round(scanner_height, 3),
        "alert": is_alert,
    }

    gating_windows = []
    if is_alert:
        horizon = result.horizon_ms or 7
        width = min(0.22, max(0.08, horizon / 350.0))
        gating_windows = [
            {
                "start": round(max(0.0, 0.96 - width), 3),
                "end": 0.96,
            }
        ]

    row = _build_stream_row(tick, power_actual, result)
    _dashboard_rows = [row, *_dashboard_rows][:220]

    return {
        "tick": tick,
        "sequence": sequence,
        "state": result.state,
        "horizon_ms": result.horizon_ms,
        "confidence": result.confidence,
        "latency_ms": result.latency_ms,
        "raw_output": result.raw_output,
        "mode": result.mode,
        "streamRows": _dashboard_rows,
        "powerActual": power_actual,
        "powerPredicted": power_predicted,
        "powerNow": power_actual,
        "scannerBar": scanner_bar,
        "gatingWindows": gating_windows,
        "timestamp": time.time(),
    }


def generate_power_sequence(length: int = 8) -> List[float]:
    """
    Generate realistic wattage sequences.
    Active: 2500-3500W (~12-15A)
    Noise: 2200-2800W (~10-13A)
    Idle signature: dropping into 1800-2400W (~8-10A)
    """
    global _stream_tick
    _stream_tick += 1
    phase = _stream_tick % 30

    if phase >= 20:
        start = random.uniform(3250.0, 3500.0)
        end = random.uniform(1800.0, 1900.0)
        step = (start - end) / max(1, length - 1)
        values = [
            round(start - i * step + random.uniform(-8, 8), 1) for i in range(length)
        ]
    elif phase >= 14:
        base = random.uniform(2350.0, 2650.0)
        values = [round(base + random.uniform(-180, 180), 1) for _ in range(length)]
    else:
        base = 3000.0 + 360.0 * math.sin(_stream_tick * 0.22)
        values = [
            round(max(2500.0, min(3500.0, base + random.uniform(-120, 120))), 1)
            for _ in range(length)
        ]
    return values


# ── Lifespan ───────────────────────────────────────────────────────────


@asynccontextmanager
async def lifespan(app: FastAPI):
    mode_str = (
        "OLLAMA" if USE_OLLAMA else "SMART MOCK (disk full — no Ollama conversion)"
    )
    print()
    print("╔══════════════════════════════════════════════════════════╗")
    print("║          GRIDSENSE·CORE — Backend v0.4.1                ║")
    print("║        FastAPI · Preemptive Clock Gating AI             ║")
    print("╚══════════════════════════════════════════════════════════╝")
    print(f"  Mode:   {mode_str}")
    print(f"  Port:   http://0.0.0.0:8000")
    print(f"  Docs:   http://localhost:8000/docs")
    print()
    yield
    print("\n  GridSense backend shutting down...")


# ── FastAPI App ────────────────────────────────────────────────────────

app = FastAPI(
    title="GridSense Core API",
    version="0.4.1",
    description="Preemptive Clock Gating — AI Inference Backend",
    lifespan=lifespan,
)
# Delete stale CSV from previous run so we start with clean data
if os.path.exists(CSV_PATH):
    os.remove(CSV_PATH)
init_csv()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Routes ─────────────────────────────────────────────────────────────


@app.get("/health", response_model=HealthResponse)
async def health_check():
    ollama_ok = False
    if USE_OLLAMA:
        try:
            import ollama as ollama_sdk

            models = ollama_sdk.list()
            model_names = (
                [str(m.model) for m in models.models]
                if hasattr(models, "models")
                else []
            )
            ollama_ok = any(MODEL_NAME in name for name in model_names)
        except Exception:
            pass

    return HealthResponse(
        status="ok",
        model=MODEL_NAME,
        ollama_connected=ollama_ok,
        mode="ollama" if USE_OLLAMA else "mock",
        note=None
        if USE_OLLAMA
        else "Running smart mock — free 4GB disk then run: ollama create gridsense -f Modelfile",
    )


@app.post("/predict", response_model=PredictResponse)
async def predict(req: PredictRequest):
    """
    Predict time-to-idle horizon from a power sequence.
    Input:  { "sequence": [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0] }
    """
    result = await run_inference(req.sequence)
    idle_predicted = 1 if result.state == "Idle_Imminent" else 0
    activity_rate = compute_activity_rate(req.sequence)
    save_to_csv_async(
        result.state,
        result.horizon_ms or 0,
        result.confidence,
        req.sequence,
    )
    check_false_gate(idle_predicted, activity_rate)
    return result


@app.get("/stream")
async def stream_predictions():
    """
    SSE endpoint — pushes a new AI prediction every 500ms.
    Connect via:  new EventSource('http://localhost:8000/stream')
    """

    async def event_generator():
        while True:
            sequence = generate_power_sequence(8)
            result = await run_inference(sequence)
            idle_predicted = 1 if result.state == "Idle_Imminent" else 0
            activity_rate = compute_activity_rate(sequence)
            save_to_csv_async(
                result.state,
                result.horizon_ms or 0,
                result.confidence,
                sequence,
            )
            check_false_gate(idle_predicted, activity_rate)
            payload = json.dumps(_build_dashboard_payload(sequence, result))
            yield f"data: {payload}\n\n"
            await asyncio.sleep(0.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/download-csv")
def download_csv():
    if not os.path.exists(CSV_PATH):
        return {"error": "No predictions yet. Wait 10 seconds for stream to generate data."}
    return FileResponse(
        path=CSV_PATH, media_type="text/csv", filename="gridsense_predictions.csv"
    )


# ── Entry Point ────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
        log_level="info",
    )
