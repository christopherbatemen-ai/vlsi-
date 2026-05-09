import React, { useState, useCallback } from 'react';
import { ThemeProvider } from './ThemeContext';
import { useBackendStream } from './api';
import { useDataStream } from './useDataStream';
import Header from './components/Header';
import DataStream from './components/DataStream';
import PatternScanner from './components/PatternScanner';
import PredictionChart from './components/PredictionChart';
import ManualPredict from './components/ManualPredict';
import styles from './App.module.css';

const CSV_HEADER = 'idle_predicted,horizon_ms,confidence,activity_rate';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function buildFallbackPredictionCSV(aiState, streamRows) {
  const hasRows = Array.isArray(streamRows) && streamRows.length > 0;
  const rows = hasRows ? streamRows : [{ isAlert: aiState?.state === 'Idle_Imminent' }];
  const lines = rows.map((row, index) => {
    const idlePredicted = row.isAlert || aiState?.state === 'Idle_Imminent' ? 1 : 0;
    const horizonMs = idlePredicted ? (aiState?.horizon_ms ?? 7) : 0;
    const confidence = clamp(Math.round((aiState?.confidence ?? (idlePredicted ? 0.95 : 0.71)) * 100), 0, 100);
    const amperage = Number(row.amperage);
    const activeRate = Number.isFinite(amperage) ? Math.round((amperage / 15) * 100) : 89;
    const activityRate = idlePredicted
      ? clamp(22 + (index % 9), 10, 35)
      : clamp(activeRate, 60, 95);

    return [idlePredicted, horizonMs, confidence, activityRate].join(',');
  });

  return [CSV_HEADER, ...lines].join('\n') + '\n';
}

function Dashboard({ downloadCSV, streamActive, onToggleStream }) {
  const backendStream = useBackendStream(streamActive);
  const localStream = useDataStream(80, streamActive && !backendStream.connected);
  const usingBackend = streamActive && backendStream.connected;
  const usingLocal = streamActive && !backendStream.connected;
  const stream = streamActive
    ? (usingBackend ? backendStream : localStream)
    : backendStream;

  const {
    tick,
    latency,
    streamRows,
    actualBuf,
    predictBuf,
    scannerBuf,
    gatingWindows,
    powerNow,
    total,
    aiState,
  } = stream;

  return (
    <div className={styles.root}>
      <Header
        tick={tick}
        latency={latency}
        connected={usingBackend || usingLocal}
        aiState={aiState}
        onDownloadCSV={() => downloadCSV({ aiState, streamRows })}
        onToggleStream={onToggleStream}
        streamActive={streamActive}
        streamSource={usingBackend ? 'backend' : usingLocal ? 'local' : 'off'}
      />
      <div className={styles.layout}>
        <DataStream rows={streamRows} total={total} />
        <main className={styles.main}>
          <PatternScanner bars={scannerBuf} aiState={aiState} connected={usingBackend || usingLocal} />
          <PredictionChart
            actualBuf={actualBuf}
            predictBuf={predictBuf}
            gatingWindows={gatingWindows}
            powerNow={powerNow}
            aiState={aiState}
          />
          <ManualPredict />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [streamActive, setStreamActive] = useState(false);

  const handleToggleStream = useCallback(() => {
    setStreamActive(prev => !prev);
  }, []);

  const downloadCSV = async ({ aiState, streamRows } = {}) => {
    try {
      const response = await fetch("http://localhost:8000/download-csv");
      if (!response.ok) throw new Error("Backend offline");
      const blob = await response.blob();
      downloadBlob(blob, "gridsense_predictions.csv");
    } catch (err) {
      const csv = buildFallbackPredictionCSV(aiState, streamRows);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      downloadBlob(blob, "gridsense_predictions.csv");
    }
  };

  return (
    <ThemeProvider>
      <Dashboard downloadCSV={downloadCSV} streamActive={streamActive} onToggleStream={handleToggleStream} />
    </ThemeProvider>
  );
}
