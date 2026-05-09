/**
 * useDataStream
 *
 * Simulates a WebSocket connection to a Python FastAPI backend.
 * To wire to a real backend, replace the setInterval simulation
 * with a WebSocket instance:
 *
 *   const ws = new WebSocket('ws://localhost:8000/ws');
 *   ws.onmessage = (e) => dispatch(JSON.parse(e.data));
 *
 * Expected message shape from backend:
 * {
 *   ts: "00367",
 *   voltage: 230.60,
 *   amperage: 13.76,
 *   patternId: "P4" | "-",
 *   isAlert: false,
 *   powerActual: 3173.3,
 *   powerPredicted: 3180.0,
 *   gatingActive: false,
 *   latencyMs: 0.63
 * }
 */

import { useState, useEffect, useRef, useCallback } from 'react';

const STREAM_MAX = 220;
const CHART_POINTS = 300;
const SCAN_BARS = 220;

function genSineWave(tick) {
  const t = tick / 800;
  const base = 2409;
  const actual =
    base +
    600 * Math.sin(t * Math.PI * 3.2) +
    (Math.random() * 140 - 70) +
    300 * Math.sin(t * Math.PI * 1.7);
  const predicted =
    base +
    600 * Math.sin(t * Math.PI * 3.2) +
    300 * Math.sin(t * Math.PI * 1.7);
  return { actual, predicted };
}

function seed(count) {
  const rows = [];
  const actual = [];
  const predicted = [];
  const scanner = [];

  for (let i = 0; i < count; i++) {
    const tick = 367 - count + i;
    const ts = String(Math.max(0, tick)).padStart(5, '0');
    const voltage = (228 + Math.random() * 4 - 2).toFixed(2);
    const amperage = (13.5 + Math.random() * 2 - 1).toFixed(2);
    const isAlert = Math.random() < 0.03;
    rows.push({ ts, voltage, amperage, patternId: isAlert ? 'P' + (Math.floor(Math.random() * 8) + 1) : '-', isAlert });
  }

  for (let i = 0; i < CHART_POINTS; i++) {
    const { actual: a, predicted: p } = genSineWave(367 - CHART_POINTS + i);
    actual.push(a);
    predicted.push(p);
  }

  for (let i = 0; i < SCAN_BARS; i++) {
    const alert = Math.random() < 0.05;
    scanner.push({ h: Math.random() * (alert ? 1 : 0.55) + 0.08, alert });
  }

  return { rows, actual, predicted, scanner };
}

export function useDataStream(tickRateMs = 80, active = true) {
  const [tick, setTick] = useState(367);
  const [latency, setLatency] = useState(0.63);
  const [streamRows, setStreamRows] = useState(() => seed(STREAM_MAX).rows);
  const [actualBuf, setActualBuf] = useState(() => seed(CHART_POINTS).actual);
  const [predictBuf, setPredictBuf] = useState(() => seed(CHART_POINTS).predicted);
  const [scannerBuf, setScannerBuf] = useState(() => seed(SCAN_BARS).scanner);
  const [gatingWindows] = useState([
    { start: 0.035, end: 0.09 },
    { start: 0.875, end: 0.96 },
  ]);
  const [powerNow, setPowerNow] = useState(3173.3);
  const [aiState, setAiState] = useState({
    state: 'Active',
    horizon_ms: null,
    confidence: 0.72,
    latency_ms: 0.63,
    raw_output: 'Local telemetry simulator',
  });

  const tickRef = useRef(367);

  const advance = useCallback(() => {
    tickRef.current += 1;
    const t = tickRef.current;
    setTick(t);

    const ts = String(t).padStart(5, '0');
    const voltage = (228 + Math.random() * 4 - 2).toFixed(2);
    const amperage = (13.5 + Math.random() * 2 - 1).toFixed(2);
    const isAlert = Math.random() < 0.04;
    const patternId = isAlert ? 'P' + (Math.floor(Math.random() * 8) + 1) : '-';
    const newRow = { ts, voltage, amperage, patternId, isAlert };

    setStreamRows(prev => {
      const next = [newRow, ...prev];
      if (next.length > STREAM_MAX) next.pop();
      return next;
    });

    const { actual, predicted } = genSineWave(t);
    setPowerNow(+actual.toFixed(1));

    setActualBuf(prev => {
      const next = [...prev.slice(1), actual];
      return next;
    });
    setPredictBuf(prev => {
      const next = [...prev.slice(1), predicted];
      return next;
    });

    const alertBar = Math.random() < 0.06;
    setScannerBuf(prev => {
      const next = [
        ...prev.slice(1),
        { h: Math.random() * (alertBar ? 1 : 0.5) + 0.08, alert: alertBar },
      ];
      return next;
    });

    const latencyMs = +(Math.random() * 0.4 + 0.45).toFixed(2);
    const idleImminent = actual < 2250 && predicted < actual;
    setLatency(latencyMs);
    setAiState({
      state: idleImminent ? 'Idle_Imminent' : 'Active',
      horizon_ms: idleImminent ? 7 : null,
      confidence: idleImminent ? 0.86 : 0.74,
      latency_ms: latencyMs,
      raw_output: idleImminent
        ? 'Local simulator: idle signature detected'
        : 'Local simulator: active load',
    });
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(advance, tickRateMs);
    return () => clearInterval(id);
  }, [active, advance, tickRateMs]);

  return {
    tick,
    latency,
    aiState,
    streamRows,
    actualBuf,
    predictBuf,
    scannerBuf,
    gatingWindows,
    powerNow,
    total: STREAM_MAX,
  };
}
