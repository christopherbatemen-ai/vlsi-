import asyncio
import json
import time
import os
import random
from typing import List, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

import ollama

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PredictRequest(BaseModel):
    sequence: List[float]

class PredictResponse(BaseModel):
    state: str
    horizon_ms: Optional[int]
    confidence: Optional[float]
    latency_ms: float
    raw_output: str

async def run_ollama_inference(sequence: List[float]) -> PredictResponse:
    start_time = time.time()
    prompt = f"Analyze the following power sequence and predict the time-to-idle horizon for preemptive clock gating.\nSequence: {sequence}"
    try:
        response = ollama.chat(model='gridsense', messages=[{'role': 'user', 'content': prompt}])
        output = response['message']['content']
        latency_ms = (time.time() - start_time) * 1000
        
        # Parse output: State: Idle_Imminent | Horizon: 7ms | Confidence: 0.93
        state = "Active"
        horizon = None
        confidence = None
        
        if "Idle_Imminent" in output:
            state = "Idle_Imminent"
            try:
                h_str = output.split("Horizon: ")[1].split("ms")[0].strip()
                if h_str != "N/A":
                    horizon = int(h_str)
                c_str = output.split("Confidence: ")[1].strip()
                if c_str != "N/A":
                    confidence = float(c_str)
            except Exception:
                pass
                
        return PredictResponse(
            state=state,
            horizon_ms=horizon,
            confidence=confidence,
            latency_ms=round(latency_ms, 2),
            raw_output=output
        )
    except Exception as e:
        latency_ms = (time.time() - start_time) * 1000
        return PredictResponse(
            state="Active",
            horizon_ms=None,
            confidence=None,
            latency_ms=round(latency_ms, 2),
            raw_output=f"Error: {str(e)}"
        )

@app.post("/predict", response_model=PredictResponse)
async def predict(req: PredictRequest):
    return await run_ollama_inference(req.sequence)

@app.get("/health")
async def health():
    return {"status": "ok", "model": "gridsense"}

@app.get("/stream")
async def stream():
    async def event_generator():
        while True:
            # Generate fake sequence
            seq = [round(180 + random.uniform(-10, 10), 1) for _ in range(8)]
            if random.random() < 0.2:
                # Fake a drop
                seq = [round(188.1 - (i*20), 1) for i in range(8)]
                
            res = await run_ollama_inference(seq)
            data = json.dumps({
                "state": res.state,
                "horizon_ms": res.horizon_ms,
                "confidence": res.confidence,
                "latency_ms": res.latency_ms,
                "raw_output": res.raw_output,
                "sequence": seq
            })
            yield f"data: {data}\n\n"
            await asyncio.sleep(0.5)
            
    return StreamingResponse(event_generator(), media_type="text/event-stream")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
