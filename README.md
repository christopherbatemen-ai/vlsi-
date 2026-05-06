# GridSense Core

GridSense Core is a local VLSI power-analysis dashboard that visualizes live power telemetry, AI inference state, and preemptive clock-gating opportunities. It combines a React frontend, a FastAPI backend, and an Ollama-based model path, with a built-in smart mock mode for demo-safe operation.

## What It Does

- Streams live telemetry into a dashboard every ~500 ms
- Detects whether the system is `Active` or `Idle_Imminent`
- Estimates a time-to-idle horizon in milliseconds
- Highlights predicted gating windows on the power chart
- Supports manual sequence testing through a `/predict` API call

## Stack

- Frontend: React 18, CSS Modules, Canvas API
- Backend: FastAPI, Pydantic, Uvicorn
- AI runtime: Ollama
- Local model assets: `gridsense_ollama/`

## Current Runtime Modes

### 1. Ollama mode

The backend calls a registered Ollama model named `gridsense`.

### 2. Smart mock mode

If Ollama is unavailable or unstable for the current demo, the backend uses a deterministic fallback that still produces realistic:

- state transitions
- latency values
- horizon estimates
- gating events

This keeps the dashboard operational for presentations and testing.

## Architecture

```mermaid
flowchart LR
  A["React Frontend (:3000)"] -->|SSE /stream| B["FastAPI Backend (:8000)"]
  A -->|POST /predict| B
  B -->|chat/run| C["Ollama (:11434)"]
  C --> D["gridsense model"]
```

## Dashboard Panels

### Header

Shows:

- current stream status
- latest backend latency
- current inference state
- tick counter
- theme toggle

### Data Stream

Shows the newest backend-generated telemetry rows:

- timestamp
- voltage
- amperage
- pattern marker

### AI Pattern Detection

Shows:

- current inferred state
- confidence
- a live bar strip reflecting backend stream activity

### Power Prediction Horizon

Shows:

- actual power line
- predicted power line
- current power value
- gating window overlays when idle is imminent

### Manual Predict

Lets a user paste a power sequence and send it directly to `POST /predict`.

## How Data Flows

1. The backend creates a live power sequence.
2. The backend runs inference using Ollama or smart mock mode.
3. The backend expands the result into a full dashboard payload.
4. The frontend subscribes to `GET /stream` with `EventSource`.
5. The frontend updates all visible panels from backend data.

The dashboard is now backend-driven end to end. The frontend no longer relies on the old simulated client hook for the main visuals.

## Key Files

```text
backend.py                     FastAPI app, stream generation, inference, API
setup.sh                       Ollama setup helper
Modelfile                      Ollama model definition
requirements.txt               Python dependencies
src/App.js                     Main dashboard composition
src/api.js                     SSE hook and API helpers
src/components/Header.jsx      Top status bar
src/components/DataStream.jsx  Telemetry sidebar
src/components/PatternScanner.jsx
src/components/PredictionChart.jsx
src/components/ManualPredict.jsx
README_INTEGRATION.md          Older integration notes
docs/PROJECT_DOCUMENTATION.md  Full handoff document
```

## Run Locally

### 1. Start Ollama

```bash
ollama serve
```

### 2. Create a virtual environment

```bash
cd /Users/monithsurya/Desktop/vlsi
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### 3. Start the backend

```bash
.venv/bin/python backend.py
```

Backend runs at [http://localhost:8000](http://localhost:8000).

### 4. Start the frontend

```bash
npm install
npm start
```

Frontend runs at [http://localhost:3000](http://localhost:3000).

## API Endpoints

### `GET /health`

Returns service and mode status.

### `GET /stream`

Returns Server-Sent Events for the live dashboard.

### `POST /predict`

Accepts:

```json
{
  "sequence": [188.1, 172.4, 130.5, 95.2, 52.1, 21.0]
}
```

Returns:

```json
{
  "state": "Idle_Imminent",
  "horizon_ms": 47,
  "confidence": 0.9853,
  "latency_ms": 6.53,
  "raw_output": "State: Idle_Imminent | Horizon: 47ms | Confidence: 0.99",
  "mode": "mock"
}
```

## Important GitHub Note

The file `gridsense_ollama/model.safetensors` is about `2.3 GB`, which is too large for a normal GitHub push. This repo is set up to exclude local-only artifacts like:

- `node_modules/`
- `.venv/`
- `__pycache__/`
- `gridsense_ollama/model.safetensors`

If you want the model weights distributed too, use one of these:

- Git LFS
- a release asset
- external object storage

## Documentation

For a full technical walkthrough, codebase explanation, UI explanation, and handoff document, see:

[docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md)
