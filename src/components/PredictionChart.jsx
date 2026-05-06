import React, { useRef, useEffect, useCallback } from 'react';
import { useTheme } from '../ThemeContext';
import styles from './PredictionChart.module.css';

/**
 * PredictionChart
 *
 * Props:
 *   actualBuf:   number[]  — real-time power values
 *   predictBuf:  number[]  — AI-predicted power values
 *   gatingWindows: Array<{ start: number, end: number }> — 0–1 fractional x positions
 *   powerNow:    number
 */
export default function PredictionChart({ actualBuf, predictBuf, gatingWindows, powerNow, aiState }) {
  const canvasRef = useRef(null);
  const { dark } = useTheme();

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    if (!W || !H || actualBuf.length < 2) return;
    canvas.width = W;
    canvas.height = H;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const fg  = dark ? '#ffffff' : '#000000';
    const red = '#ff0000';
    const muted = dark ? '#666' : '#aaa';
    const gridLine = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';

    const pad = { l: 46, r: 10, t: 14, b: 26 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const n = actualBuf.length;

    // Y range
    const allV = [...actualBuf, ...predictBuf];
    const minV = Math.min(...allV) - 80;
    const maxV = Math.max(...allV) + 80;
    const yScale = v => pad.t + ch - ((v - minV) / (maxV - minV)) * ch;
    const xScale = i => pad.l + (i / (n - 1)) * cw;

    // ── Y-axis grid + labels ──────────────────────────────────────────────────
    ctx.font = '10px "Share Tech Mono"';
    ctx.textAlign = 'right';

    const yTicks = [1855, 2409, 2962, 3515];
    yTicks.forEach(v => {
      const y = yScale(v);
      if (y < pad.t || y > pad.t + ch) return;

      ctx.strokeStyle = gridLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(W - pad.r, y);
      ctx.stroke();

      ctx.fillStyle = muted;
      ctx.fillText(String(v), pad.l - 4, y + 3);
    });

    // ── Gating windows ────────────────────────────────────────────────────────
    gatingWindows.forEach(gw => {
      const x1 = pad.l + gw.start * cw;
      const x2 = pad.l + gw.end   * cw;

      // shaded fill
      ctx.fillStyle = 'rgba(255,0,0,0.10)';
      ctx.fillRect(x1, pad.t, x2 - x1, ch);

      // dashed vertical borders
      ctx.strokeStyle = red;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x1, pad.t); ctx.lineTo(x1, pad.t + ch); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2, pad.t); ctx.lineTo(x2, pad.t + ch); ctx.stroke();
      ctx.setLineDash([]);

      // label
      const horizonLabel = aiState?.horizon_ms != null ? `${aiState.horizon_ms}MS` : '7MS';
      ctx.fillStyle = red;
      ctx.font = '12px "VT323"';
      ctx.textAlign = 'left';
      ctx.fillText(`GATING · ${horizonLabel}`, x1 + 4, pad.t + 16);
    });

    // ── Predicted line (red dashed) ───────────────────────────────────────────
    ctx.strokeStyle = red;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    predictBuf.forEach((v, i) => {
      const x = xScale(i);
      const y = yScale(v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // ── Actual line (fg) ──────────────────────────────────────────────────────
    ctx.strokeStyle = fg;
    ctx.lineWidth = 1;
    ctx.beginPath();
    actualBuf.forEach((v, i) => {
      const x = xScale(i);
      const y = yScale(v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    // ── Latest dot ────────────────────────────────────────────────────────────
    const lx = xScale(n - 1);
    const ly = yScale(actualBuf[n - 1]);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }, [actualBuf, predictBuf, gatingWindows, dark, aiState]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    const ro = new ResizeObserver(draw);
    if (canvasRef.current) ro.observe(canvasRef.current.parentElement);
    return () => ro.disconnect();
  }, [draw]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.legend}>
        <span className={styles.panelTitle}>
          <span className={styles.bullet}>■</span> POWER PREDICTION · HORIZON
        </span>
        <div className={styles.legItem}>
          <div className={styles.legLine} />
          <span>ACTUAL</span>
        </div>
        <div className={styles.legItem}>
          <div className={styles.legDashed} />
          <span>PREDICTED</span>
        </div>
        <div className={styles.legItem}>
          <div className={styles.legGating} />
          <span>GATING WINDOW · {aiState?.horizon_ms != null ? `${aiState.horizon_ms}MS` : '7MS'}</span>
        </div>
        <span className={styles.pnow}>P_NOW {powerNow.toFixed(1)}</span>
      </div>
      <div className={styles.canvasWrap}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
    </div>
  );
}
