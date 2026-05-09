import React from 'react';
import { useTheme } from '../ThemeContext';
import styles from './Header.module.css';

export default function Header({ tick, latency, connected, aiState, onDownloadCSV, onToggleStream, streamActive, streamSource = 'off' }) {
  const { dark, toggle } = useTheme();
  const tickStr = String(tick).padStart(6, '0');
  const streamLabel = streamSource === 'backend'
    ? 'LIVE'
    : streamSource === 'local'
      ? 'LOCAL'
      : 'OFFLINE';

  const stateLabel = connected && aiState
    ? aiState.state === 'Idle_Imminent' ? 'IDLE_IMMINENT' : 'ACTIVE'
    : 'SCANNING';

  return (
    <header className={styles.header}>
      <div className={styles.cell + ' ' + styles.logo}>
        <span className={styles.bullet}>■</span> GRIDSENSE·CORE
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>MODEL</span>
        <span className={styles.val}>LLAMA-M2-INFERENCE</span>
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>LATENCY</span>
        <span className={styles.red}>{latency.toFixed(2)} MS</span>
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>STREAM</span>
        <span className={connected ? styles.green : styles.red}>
          {streamLabel}
        </span>
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>STATE</span>
        <span className={aiState?.state === 'Idle_Imminent' ? styles.red : styles.green}>
          {stateLabel}
        </span>
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>T</span>
        <span className={styles.val}>{tickStr}</span>
      </div>

      <div className={styles.spacer} />

      <div className={styles.cell}>
        <span className={styles.label}>BUILD</span>
        <span className={styles.val}>GS-CORE-0.4.1</span>
      </div>

      <div className={styles.cell}>
        <span className={styles.label}>MODE</span>
        <div className={styles.modeSwitch}>
          <button
            className={`${styles.modeBtn} ${!dark ? styles.active : ''}`}
            onClick={toggle}
          >
            LIGHT
          </button>
          <button
            className={`${styles.modeBtn} ${dark ? styles.active : ''}`}
            onClick={toggle}
          >
            DARK
          </button>
          <button
            onClick={onToggleStream}
            style={{
              background: streamActive ? "#00cc66" : "#4A90D9",
              color: "white",
              border: "none",
              padding: "4px 14px",
              fontSize: "11px",
              fontWeight: "600",
              letterSpacing: "0.05em",
              borderRadius: "4px",
              cursor: "pointer",
              fontFamily: "monospace",
              marginLeft: "8px"
            }}
          >
            {streamActive ? '⏹ STOP' : '▶ START'}
          </button>
          <button
            onClick={onDownloadCSV}
            style={{
              background: "#E24B4A",
              color: "white",
              border: "none",
              padding: "4px 14px",
              fontSize: "11px",
              fontWeight: "600",
              letterSpacing: "0.05em",
              borderRadius: "4px",
              cursor: "pointer",
              fontFamily: "monospace",
              marginLeft: "8px"
            }}
          >
            ⬇ EXPORT CSV
          </button>
        </div>
      </div>
    </header>
  );
}
