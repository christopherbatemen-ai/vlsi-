import React from 'react';
import { useTheme } from '../ThemeContext';
import styles from './Header.module.css';

export default function Header({ tick, latency, connected, aiState }) {
  const { dark, toggle } = useTheme();
  const tickStr = String(tick).padStart(6, '0');

  // Determine AI state display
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
          {connected ? 'LIVE' : 'OFFLINE'}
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
        </div>
      </div>
    </header>
  );
}
