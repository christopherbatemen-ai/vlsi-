# GridSense Core Documentation

## 1. Project Summary

GridSense Core is an interactive dashboard for visualizing power-behavior patterns in a VLSI-style system and estimating when the system is approaching idle. The project is designed for demos, technical walkthroughs, and rapid prototyping of AI-assisted clock-gating ideas.

It has three main parts:

- a React dashboard
- a FastAPI backend
- an Ollama model path with a smart fallback mode

The frontend displays live telemetry and prediction context, while the backend owns all runtime data generation and inference.

## 2. High-Level Goal

The goal of the project is to detect an incoming idle condition early enough to support preemptive clock gating. Instead of only reporting current power, the system estimates an upcoming transition and visualizes a gating horizon that could be used for optimization decisions.

## 3. User Experience

When the app is running, the user sees:

- a live header showing stream status, latency, current inference state, and tick
- a scrolling telemetry sidebar with timestamped rows
- an AI pattern-detection panel with status and confidence
- a power chart with actual and predicted power traces
- visual gating windows when idle is imminent
- a manual prediction panel for testing custom sequences

## 4. Architecture

```mermaid
flowchart TD
  A["Dashboard Browser UI"] -->|EventSource GET /stream| B["FastAPI backend.py"]
  A -->|POST /predict| B
  B -->|Inference call| C["Ollama"]
  C --> D["gridsense model"]
  B --> E["Smart mock inference"]
```

### Runtime ownership

- The backend owns the live sequence generation.
- The backend owns inference.
- The backend now owns the data shown in every major visual panel.
- The frontend is primarily a renderer and interaction surface.

## 5. Frontend Overview

### Entry point

`src/App.js`

This composes the dashboard and pulls all primary runtime state from `useBackendStream()` in `src/api.js`.

### Frontend data layer

`src/api.js`

This file contains:

- `checkHealth()`
- `predictSequence()`
- `useBackendStream()`

`useBackendStream()` opens an `EventSource` connection to `GET /stream` and maintains the frontend state used by:

- header
- data stream
- scanner
- power chart
- gating windows

### Components

#### `Header.jsx`

Displays:

- model label
- latency
- stream online/offline state
- current inference state
- tick value
- theme toggle

#### `DataStream.jsx`

Displays a rolling backend-generated telemetry table with:

- `ts`
- `voltage`
- `amperage`
- `patternId`

#### `PatternScanner.jsx`

Displays:

- current AI state
- confidence
- a canvas bar strip driven by backend scanner events

#### `PredictionChart.jsx`

Displays:

- actual power buffer
- predicted power buffer
- current power value
- gating windows with horizon labels

#### `ManualPredict.jsx`

Accepts a typed or pasted numeric sequence and calls `POST /predict`.

#### `ThemeContext.js`

Controls light and dark theme switching by setting `data-theme` on the document root.

## 6. Backend Overview

### Main file

`backend.py`

This file contains:

- FastAPI setup
- CORS configuration
- health endpoint
- predict endpoint
- SSE stream endpoint
- Ollama integration
- smart mock fallback
- dashboard payload expansion

### Core backend responsibilities

1. Generate a live power sequence.
2. Run inference.
3. Convert inference output into frontend-ready dashboard data.
4. Stream that data continuously to the frontend.

## 7. Inference Modes

### Ollama mode

When `USE_OLLAMA=1`, the backend attempts to call the local Ollama model `gridsense`.

### Smart mock mode

When Ollama is disabled, unstable, or unsuitable for a demo, the backend falls back to a deterministic predictor that:

- detects declining power trends
- estimates a time-to-idle horizon
- produces confidence scores
- measures real wall-clock latency

This is especially useful for demos where consistent behavior is more important than model purity.

## 8. Backend Endpoints

### `GET /health`

Purpose:

- confirms backend availability
- reports active mode
- reports whether Ollama is connected

Example response:

```json
{
  "status": "ok",
  "model": "gridsense",
  "ollama_connected": false,
  "mode": "mock",
  "note": "Running smart mock — free 4GB disk then run: ollama create gridsense -f Modelfile"
}
```

### `POST /predict`

Purpose:

- accepts a single sequence
- returns one inference result

Example request:

```json
{
  "sequence": [188.1, 172.4, 130.5, 95.2, 52.1, 21.0]
}
```

Example response:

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

### `GET /stream`

Purpose:

- emits live dashboard events via SSE
- drives the main dashboard UI

Example event payload:

```json
{
  "tick": 1,
  "sequence": [165.1, 176.0, 186.6, 165.0, 183.6, 165.5, 185.5, 165.3],
  "state": "Active",
  "horizon_ms": null,
  "confidence": null,
  "latency_ms": 12.88,
  "raw_output": "State: Active | Horizon: N/A | Confidence: N/A",
  "mode": "mock",
  "streamRows": [
    {
      "ts": "00001",
      "voltage": "229.46",
      "amperage": "13.83",
      "patternId": "-",
      "isAlert": false
    }
  ],
  "powerActual": 3172.4,
  "powerPredicted": 3172.8,
  "powerNow": 3172.4,
  "scannerBar": {
    "h": 0.222,
    "alert": false
  },
  "gatingWindows": [],
  "timestamp": 1778051219.002144
}
```

## 9. How the Dashboard Works

### Step 1. Live sequence generation

The backend periodically creates a short numeric power sequence. This sequence represents recent system power behavior.

### Step 2. Inference

The sequence is passed into:

- Ollama model inference, or
- the smart mock predictor

The result includes:

- `state`
- `horizon_ms`
- `confidence`
- `latency_ms`

### Step 3. Dashboard payload expansion

The backend converts inference into UI-ready fields such as:

- `streamRows`
- `powerActual`
- `powerPredicted`
- `scannerBar`
- `gatingWindows`
- `tick`

### Step 4. Frontend rendering

The frontend receives the payload over SSE and updates:

- the header
- the telemetry table
- the scanner bars
- the chart lines
- the gating overlays

## 10. Codebase Map

```text
vlsi/
├── backend.py
├── Modelfile
├── requirements.txt
├── setup.sh
├── README.md
├── README_INTEGRATION.md
├── gridsense_ollama/
│   ├── config.json
│   ├── tokenizer.json
│   ├── tokenizer_config.json
│   ├── chat_template.jinja
│   └── model.safetensors
├── public/
│   └── index.html
└── src/
    ├── App.js
    ├── api.js
    ├── ThemeContext.js
    ├── index.js
    ├── index.css
    ├── App.module.css
    └── components/
        ├── Header.jsx
        ├── Header.module.css
        ├── DataStream.jsx
        ├── DataStream.module.css
        ├── PatternScanner.jsx
        ├── PatternScanner.module.css
        ├── PredictionChart.jsx
        ├── PredictionChart.module.css
        ├── ManualPredict.jsx
        └── ManualPredict.module.css
```

## 11. Setup Instructions

### Prerequisites

- Python 3.11+
- Node.js 18+
- npm
- Ollama

### Local startup

#### Start Ollama

```bash
ollama serve
```

#### Install Python packages

```bash
cd /Users/monithsurya/Desktop/vlsi
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

#### Start backend

```bash
.venv/bin/python backend.py
```

#### Start frontend

```bash
npm install
npm start
```

## 12. Ollama Setup Notes

The repo contains a `setup.sh` script and a `Modelfile`, but there is an important practical constraint:

- `gridsense_ollama/model.safetensors` is about `2.3 GB`
- that file is too large for a normal GitHub push
- Ollama integration may require conversion or strict output formatting cleanup depending on the local environment

For that reason, this project currently treats the model path as optional for public repo sharing and keeps demo-safe behavior available through mock mode.

## 13. Known Constraints

### Large local model file

`model.safetensors` cannot be pushed directly to a normal GitHub repo.

### Public repo sharing

The following should stay out of version control:

- `node_modules/`
- `.venv/`
- `build/`
- `__pycache__/`
- large generated model artifacts

### Mock vs model truth

If the backend is in smart mock mode, the frontend is still backend-driven and truthful to the backend payload, but the inference source is the fallback logic rather than the true Ollama model.

## 14. Suggested Talking Points for Sharing

If you are sending this to teammates, judges, or reviewers, this is the shortest accurate summary:

GridSense Core is a live VLSI power-analysis demo that streams telemetry into a React dashboard, runs inference through a FastAPI backend, and visualizes idle prediction and clock-gating opportunities in real time. The system supports both Ollama-backed inference and a stable smart mock mode for demos. The frontend is now driven directly by backend stream events, so all major panels reflect backend data instead of local-only simulation.

## 15. Next Improvements

- restore fully stable Ollama output formatting
- support real hardware or upstream telemetry instead of generated sequences
- persist telemetry history
- add authentication and deployment packaging
- export traces for offline analysis
