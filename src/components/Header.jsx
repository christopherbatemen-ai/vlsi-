import React from 'react';
import { useTheme } from '../ThemeContext';
import styles from './Header.module.css';

const STYLE_ID = 'header-kf';
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `@keyframes hdBlink { 0%,100%{opacity:1} 50%{opacity:0} }`;
  document.head.appendChild(s);
}

export default function Header({
  tick, latency, connected, aiState,
  onDownloadCSV, onToggleStream, streamActive,
  streamSource = 'off', onOpenPowerModal, onGenerateReport,
}) {
  const { dark, toggle } = useTheme();
  const tickStr = String(tick).padStart(6, '0');

  const streamLabel = streamSource === 'backend'
    ? 'LIVE' : streamSource === 'local' ? 'LOCAL' : 'OFFLINE';
  const isLive = streamSource === 'backend';

  const stateLabel = connected && aiState
    ? aiState.state === 'Idle_Imminent' ? 'IDLE_IMMINENT' : 'ACTIVE'
    : 'SCANNING';

  return (
    <header className={styles.header} style={{ flexDirection: 'column', height: 'auto', padding: 0 }}>
      {/* Main header row */}
      <div style={{ display: 'flex', alignItems: 'center', width: '100%', minHeight: 44, padding: '0 12px' }}>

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

        {/* Stream with blinking dot */}
        <div className={styles.cell}>
          <span className={styles.label}>STREAM</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: connected ? '#E24B4A' : '#555',
              display: 'inline-block',
              animation: isLive ? 'hdBlink 1s step-end infinite' : 'none',
              flexShrink: 0,
            }} />
            <span className={connected ? styles.green : styles.red}>{streamLabel}</span>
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
            <button className={`${styles.modeBtn} ${!dark ? styles.active : ''}`} onClick={toggle}>LIGHT</button>
            <button className={`${styles.modeBtn} ${dark ? styles.active : ''}`} onClick={toggle}>DARK</button>

            <button onClick={onToggleStream} style={{
              background: streamActive ? '#00cc66' : '#4A90D9',
              color: 'white', border: 'none', padding: '4px 12px',
              fontSize: '11px', fontWeight: '600', letterSpacing: '0.05em',
              borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace', marginLeft: '8px',
            }}>
              {streamActive ? '⏹ STOP' : '▶ START'}
            </button>

            <button onClick={onDownloadCSV} style={{
              background: '#E24B4A', color: 'white', border: 'none',
              padding: '4px 12px', fontSize: '11px', fontWeight: '600',
              letterSpacing: '0.05em', borderRadius: '4px', cursor: 'pointer',
              fontFamily: 'monospace', marginLeft: '6px',
            }}>
              ⬇ EXPORT CSV
            </button>

            <button onClick={onOpenPowerModal} style={{
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white', border: 'none', padding: '4px 12px',
              fontSize: '11px', fontWeight: '600', letterSpacing: '0.05em',
              borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace', marginLeft: '6px',
            }}>
              ⚡ POWER ANALYSIS
            </button>

            <button onClick={onGenerateReport} style={{
              background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
              color: '#A78BFA', border: '1px solid rgba(167,139,250,0.4)',
              padding: '4px 12px', fontSize: '11px', fontWeight: '600',
              letterSpacing: '0.05em', borderRadius: '4px', cursor: 'pointer',
              fontFamily: 'monospace', marginLeft: '6px',
            }}>
              📄 REPORT
            </button>
          </div>
        </div>
      </div>

      {/* Keyboard hints bar */}
      <div style={{
        width: '100%', height: 18,
        background: 'rgba(0,0,0,0.4)',
        borderTop: '1px solid rgba(255,255,255,0.05)',
        display: 'flex', alignItems: 'center',
        paddingLeft: 12,
        gap: 16,
      }}>
        {[
          ['Space', 'Pause/Resume'],
          ['E', 'Export CSV'],
          ['P', 'Power Analysis'],
          ['R', 'Report'],
        ].map(([key, label]) => (
          <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{
              background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 3, padding: '0 5px', fontSize: 8,
              fontFamily: 'monospace', color: 'rgba(255,255,255,0.5)',
              lineHeight: '14px',
            }}>{key}</span>
            <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.25)' }}>{label}</span>
          </span>
        ))}
      </div>
    </header>
  );
}
