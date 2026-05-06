import React, { useRef, useEffect, useCallback } from 'react';
import { useTheme } from '../ThemeContext';
import styles from './PatternScanner.module.css';

/**
 * PatternScanner
 *
 * Props:
 *   bars: Array<{ h: number (0–1), alert: boolean }>
 *   aiState: { state, horizon_ms, confidence, latency_ms } | null
 *   connected: boolean
 */
export default function PatternScanner({ bars, aiState, connected }) {
  const canvasRef = useRef(null);
  const { dark } = useTheme();

  // Derive display values from AI state
  const statusText = connected && aiState
    ? aiState.state === 'Idle_Imminent'
      ? `STATUS: IDLE_IMMINENT · ${aiState.horizon_ms ?? '?'}MS`
      : 'STATUS: ACTIVE'
    : 'STATUS: SCANNING';

  const confText = connected && aiState && aiState.confidence != null
    ? `CONF ${aiState.confidence.toFixed(2)}`
    : 'CONF 0.0';

  const isIdleImminent = connected && aiState?.state === 'Idle_Imminent';

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const fg = dark ? '#ffffff' : '#000000';
    const red = '#ff0000';
    const green = '#00cc66';
    const n = bars.length;
    const barW = W / n;
    const gap = barW > 3 ? 0.8 : 0;

    bars.forEach((bar, i) => {
      const bh = bar.h * H * 0.94;
      const x = i * barW + gap / 2;
      const y = H - bh;
      const w = barW - gap;

      // Color bars based on AI state when connected
      if (bar.alert) {
        ctx.fillStyle = red;
      } else if (isIdleImminent && i > n * 0.85) {
        // Highlight trailing bars when idle is imminent
        ctx.fillStyle = red;
      } else {
        ctx.fillStyle = fg;
      }
      ctx.fillRect(x, y, w, bh);

      if (bar.alert) {
        ctx.strokeStyle = red;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, bh);
      }
    });
  }, [bars, dark, isIdleImminent]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const ro = new ResizeObserver(draw);
    if (canvasRef.current) ro.observe(canvasRef.current.parentElement);
    return () => ro.disconnect();
  }, [draw]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.panelHeader}>
        <span>
          <span className={styles.bullet}>■</span> AI PATTERN DETECTION
        </span>
        <span className={isIdleImminent ? styles.statusAlert : styles.status}>
          {statusText}
        </span>
        <span className={styles.conf}>{confText}</span>
      </div>
      <div className={styles.canvasWrap}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
    </div>
  );
}
