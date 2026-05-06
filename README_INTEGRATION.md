# GridSense Core — Backend Integration Guide

> Connecting the fine-tuned Llama model (via Ollama) to the React dashboard.

---

## Architecture

```
┌─────────────────┐     SSE / POST     ┌──────────────────┐     SDK / CLI     ┌─────────────┐
│   React App     │ ←────────────────→ │  FastAPI Backend  │ ←──────────────→ │   Ollama     │
│   :3000         │                     │  :8000            │                   │   :11434     │
│                 │                     │                   │                   │  (gridsense) │
│  api.js         │                     │  backend.py       │                   │              │
│  ManualPredict  │                     │  /predict         │                   │  model.gguf  │
│  useBackend..() │                     │  /stream (SSE)    │                   │              │
└─────────────────┘                     └──────────────────┘                   └─────────────┘
```

---

## Prerequisites

| Requirement | Version | Check |
|---|---|---|
| Python | 3.11+ | `python3 --version` |
| Node.js | 18+ | `node --version` |
| Ollama | Latest | `ollama --version` |
| macOS | Apple Silicon (M2) | `uname -m` → arm64 |

---

## Step-by-Step Setup

### Step 1 — Install Ollama

```bash
# macOS (Homebrew)
brew install ollama

# or direct download
curl -fsSL https://ollama.com/install.sh | sh
```

### Step 2 — Start the Ollama Server

```bash
ollama serve
```

Leave this running in a separate terminal. It listens on `localhost:11434`.

### Step 3 — Run the Setup Script

```bash
cd /Users/monithsurya/Desktop/vlsi
chmod +x setup.sh
./setup.sh
```

This will:
1. Verify Ollama is installed and running
2. Check all model files exist in `gridsense_ollama/`
3. Create the `gridsense` model in Ollama (imports safetensors → GGUF)
4. Run a test inference to verify it works

**⚠️ First-time model creation may take 3–10 minutes** depending on your machine, as it converts the safetensors to GGUF format.

### Step 4 — Install Python Dependencies

```bash
pip install -r requirements.txt
```

### Step 5 — Start the FastAPI Backend

```bash
python3 backend.py
```

The backend starts on **http://localhost:8000**. You should see:

```
╔══════════════════════════════════════════════════════════╗
║          GRIDSENSE·CORE — Backend v0.4.1                ║
║        FastAPI · Ollama · Llama Inference               ║
╚══════════════════════════════════════════════════════════╝
  Model:  gridsense
  ✓ Model 'gridsense' found in Ollama
```

### Step 6 — Start the React Frontend

In a **separate terminal**:

```bash
cd /Users/monithsurya/Desktop/vlsi
npm start
```

The dashboard opens at **http://localhost:3000**.

### Step 7 — Verify Connection

1. Open the dashboard at `http://localhost:3000`
2. Check the **STREAM** indicator in the header bar — it should show **LIVE** (green)
3. The **LATENCY** value will update with real inference times
4. The **STATE** indicator will show **ACTIVE** or **IDLE_IMMINENT**
5. The **AI PATTERN DETECTION** bar will show live status + confidence

---

## API Endpoints

### `GET /health`

Check server status.

```bash
curl http://localhost:8000/health
```

Response:
```json
{
  "status": "ok",
  "model": "gridsense",
  "ollama_connected": true
}
```

### `POST /predict`

Run a single prediction.

```bash
curl -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"sequence": [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0]}'
```

Response:
```json
{
  "state": "Idle_Imminent",
  "horizon_ms": 7,
  "confidence": 0.93,
  "latency_ms": 0.38,
  "raw_output": "State: Idle_Imminent | Horizon: 7ms | Confidence: 0.93"
}
```

### `GET /stream`

Server-Sent Events (SSE) stream — generates synthetic power sequences every 500ms, runs inference, and streams results.

```bash
curl -N http://localhost:8000/stream
```

---

## Manual Predict Panel

The dashboard includes a **MANUAL PREDICT** panel at the bottom of the main area. You can:

1. Paste a comma-separated power sequence (e.g., `188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0`)
2. Click **PREDICT** or press **Enter**
3. See the result: state, horizon, confidence, latency, and raw model output

---

## File Structure

```
/vlsi
├── gridsense_ollama/          ← Model files (safetensors, tokenizer, config)
│   ├── model.safetensors
│   ├── config.json
│   ├── tokenizer.json
│   ├── tokenizer_config.json
│   └── chat_template.jinja
├── src/
│   ├── api.js                 ← Backend integration (SSE hook, predict utility)
│   ├── App.js                 ← Updated — wires backend into dashboard
│   ├── useDataStream.js       ← Unchanged — simulated data (fallback)
│   └── components/
│       ├── Header.jsx         ← Updated — shows connection + AI state
│       ├── PatternScanner.jsx ← Updated — live status from backend
│       ├── PredictionChart.jsx← Updated — dynamic gating horizon label
│       ├── ManualPredict.jsx  ← NEW — manual test input panel
│       ├── ManualPredict.module.css
│       └── DataStream.jsx     ← Unchanged
├── backend.py                 ← FastAPI backend
├── Modelfile                  ← Ollama model definition
├── setup.sh                   ← Automated setup script
├── requirements.txt           ← Python dependencies
└── README_INTEGRATION.md      ← This file
```

---

## Troubleshooting

### Model not found

```
⚠ Model 'gridsense' not found
```

**Fix:** Run the setup script to create the model:
```bash
./setup.sh
# or manually:
ollama create gridsense -f Modelfile
```

Verify with:
```bash
ollama list
```

### Ollama not running

```
Could not connect to Ollama
```

**Fix:** Start the Ollama server:
```bash
ollama serve
```

### CORS errors in browser console

```
Access to fetch blocked by CORS policy
```

**Fix:** The backend already includes CORS middleware for `localhost:3000`. If your frontend runs on a different port:

1. Open `backend.py`
2. Find the `allow_origins` list in the CORS middleware
3. Add your frontend URL (e.g., `"http://localhost:5173"`)
4. Restart the backend

### Port 8000 already in use

```
[ERROR] Address already in use
```

**Fix:**
```bash
# Find the process using port 8000
lsof -i :8000

# Kill it
kill -9 <PID>

# Or use a different port
uvicorn backend:app --port 8001
```

If using a different port, update `API_BASE` in `src/api.js`.

### Port 3000 already in use

React will prompt you to use port 3001. Accept it — the CORS config already allows both 3000 and 3001.

### Slow inference (> 1 second)

- First inference is always slow (model loading). Subsequent calls will be faster.
- Ensure Ollama is using the GPU: `ollama ps` should show `metal` backend on Apple Silicon.
- Close other GPU-intensive apps.

### Frontend shows OFFLINE

The dashboard simulated data will still work even if the backend is down. The SSE connection auto-retries every 3 seconds. Check:

1. Is the backend running? `curl http://localhost:8000/health`
2. Is Ollama running? `curl http://localhost:11434/api/version`
3. Check browser console for errors

---

## Quick Test Commands

```bash
# Test health
curl http://localhost:8000/health

# Test prediction (declining → idle)
curl -s -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"sequence": [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0]}' | python3 -m json.tool

# Test prediction (stable → active)
curl -s -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"sequence": [180.5, 182.1, 179.8, 183.2, 181.0, 180.7, 182.4, 181.9]}' | python3 -m json.tool

# Test SSE stream (Ctrl+C to stop)
curl -N http://localhost:8000/stream
```
