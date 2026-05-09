/**
 * api.js — GridSense Core Backend Integration
 * ─────────────────────────────────────────────────────────────────────
 * Provides hooks and utilities to connect the React dashboard
 * to the FastAPI backend running on port 8000.
 *
 * Exports:
 *   useBackendStream()  — SSE hook for live prediction stream
 *   predictSequence()   — One-shot POST /predict call
 *   checkHealth()       — GET /health
 */

import { useState, useEffect, useRef, useCallback } from 'react';

const API_BASE = 'http://localhost:8000';
const STREAM_MAX = 220;
const CHART_POINTS = 300;
const SCAN_BARS = 220;

function fillArray(count, valueFactory) {
  return Array.from({ length: count }, (_, index) => valueFactory(index));
}

// ── Health Check ──────────────────────────────────────────────────────

/**
 * Check backend + Ollama health status.
 * @returns {Promise<{status: string, model: string, ollama_connected: boolean}>}
 */
export async function checkHealth() {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

// ── Single Prediction ─────────────────────────────────────────────────

/**
 * Send a power sequence to the backend for prediction.
 * @param {number[]} sequence — Array of power values
 * @returns {Promise<{state, horizon_ms, confidence, latency_ms, raw_output}>}
 */
export async function predictSequence(sequence) {
  const res = await fetch(`${API_BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sequence }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Predict failed (${res.status}): ${err}`);
  }
  return res.json();
}

// ── SSE Stream Hook ───────────────────────────────────────────────────

/**
 * useBackendStream — React hook that connects to GET /stream via SSE.
 *
 * Returns:
 *   connected    — whether the EventSource is open
 *   aiState      — latest AI prediction { state, horizon_ms, confidence, latency_ms, raw_output }
 *   lastSequence — the latest power sequence from the stream
 *   error        — connection error string or null
 */
export function useBackendStream(streamActive = false) {
  const [connected, setConnected] = useState(false);
  const [aiState, setAiState] = useState(null);
  const [lastSequence, setLastSequence] = useState(null);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(367);
  const [latency, setLatency] = useState(0.63);
  const [streamRows, setStreamRows] = useState([]);
  const [actualBuf, setActualBuf] = useState(() => fillArray(CHART_POINTS, () => 2409));
  const [predictBuf, setPredictBuf] = useState(() => fillArray(CHART_POINTS, () => 2409));
  const [scannerBuf, setScannerBuf] = useState(() => fillArray(SCAN_BARS, () => ({ h: 0.12, alert: false })));
  const [gatingWindows, setGatingWindows] = useState([]);
  const [powerNow, setPowerNow] = useState(2409);
  const esRef = useRef(null);
  const retryRef = useRef(null);
  const hydratedRef = useRef(false);

  const connect = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
    }

    try {
      const es = new EventSource(`${API_BASE}/stream`);
      esRef.current = es;

      es.onopen = () => {
        setConnected(true);
        setError(null);
      };

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setAiState({
            state: data.state,
            horizon_ms: data.horizon_ms,
            confidence: data.confidence,
            latency_ms: data.latency_ms,
            raw_output: data.raw_output,
          });
          setLastSequence(data.sequence || null);
          setTick(data.tick ?? 367);
          setLatency(data.latency_ms ?? 0.63);
          setStreamRows(Array.isArray(data.streamRows) ? data.streamRows : []);
          setGatingWindows(Array.isArray(data.gatingWindows) ? data.gatingWindows : []);
          setPowerNow(data.powerNow ?? 2409);
          setActualBuf((prev) => {
            const nextValue = data.powerActual ?? prev[prev.length - 1] ?? 2409;
            if (!hydratedRef.current) {
              return fillArray(CHART_POINTS, () => nextValue);
            }
            return [...prev.slice(1), nextValue];
          });
          setPredictBuf((prev) => {
            const nextValue = data.powerPredicted ?? prev[prev.length - 1] ?? 2409;
            if (!hydratedRef.current) {
              return fillArray(CHART_POINTS, () => nextValue);
            }
            return [...prev.slice(1), nextValue];
          });
          setScannerBuf((prev) => {
            const nextBar = data.scannerBar ?? { h: 0.12, alert: false };
            if (!hydratedRef.current) {
              return fillArray(SCAN_BARS, () => nextBar);
            }
            return [...prev.slice(1), nextBar];
          });
          hydratedRef.current = true;
        } catch (parseErr) {
          console.warn('[GridSense] Failed to parse SSE event:', parseErr);
        }
      };

      es.onerror = () => {
        setConnected(false);
        setError('Connection lost — retrying...');
        es.close();
        esRef.current = null;

        retryRef.current = setTimeout(() => {
          connect();
        }, 3000);
      };
    } catch (err) {
      setConnected(false);
      setError(`Failed to connect: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    if (streamActive) {
      connect();
    } else {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      setConnected(false);
      hydratedRef.current = false;
    }

    return () => {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      if (retryRef.current) {
        clearTimeout(retryRef.current);
      }
    };
  }, [streamActive, connect]);

  return {
    connected,
    aiState,
    lastSequence,
    error,
    tick,
    latency,
    streamRows,
    actualBuf,
    predictBuf,
    scannerBuf,
    gatingWindows,
    powerNow,
    total: STREAM_MAX,
  };
}
