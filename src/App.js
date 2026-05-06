import React from 'react';
import { ThemeProvider } from './ThemeContext';
import { useBackendStream } from './api';
import Header from './components/Header';
import DataStream from './components/DataStream';
import PatternScanner from './components/PatternScanner';
import PredictionChart from './components/PredictionChart';
import ManualPredict from './components/ManualPredict';
import styles from './App.module.css';

function Dashboard() {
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
    connected,
    aiState,
  } = useBackendStream();

  return (
    <div className={styles.root}>
      <Header
        tick={tick}
        latency={latency}
        connected={connected}
        aiState={aiState}
      />
      <div className={styles.layout}>
        <DataStream rows={streamRows} total={total} />
        <main className={styles.main}>
          <PatternScanner bars={scannerBuf} aiState={aiState} connected={connected} />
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
  return (
    <ThemeProvider>
      <Dashboard />
    </ThemeProvider>
  );
}
