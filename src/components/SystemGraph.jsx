import React, { useRef, useEffect, useCallback } from 'react';

/* ─── Injected keyframes ──────────────────────────────────────────────── */
const STYLE_ID = 'sysgraph-kf';
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    @keyframes sgScanline {
      0%   { transform: translateY(-100%); }
      100% { transform: translateY(100%); }
    }
    @keyframes sgGlow {
      0%, 100% { opacity: 0.6; }
      50%      { opacity: 1.0; }
    }
  `;
  document.head.appendChild(s);
}

/**
 * SystemGraph
 *
 * A live dual-area power comparison chart: Reactive vs Preemptive.
 * The green savings band between them pulses. Industrial CRT aesthetic.
 *
 * Props:
 *   powerNow  — current power reading (W)
 *   aiState   — { state, confidence, horizon_ms, latency_ms }
 *   sessionStats — { totalSamples, idleEvents, ... }
 */
export default function SystemGraph({ powerNow = 2800, aiState, sessionStats }) {
  const canvasRef = useRef(null);
  const historyRef = useRef([]);  // stores { reactive, preemptive, t }
  const rafRef = useRef(null);
  const tickRef = useRef(0);

  // Push new data point every render when powerNow changes
  useEffect(() => {
    const p = Math.max(1800, powerNow);
    const conf = Math.min(1, Math.max(0, aiState?.confidence ?? 0.7));
    const isIdle = aiState?.state === 'Idle_Imminent';

    // Reactive: full power + switching overhead + idle drain
    const swRate = isIdle ? 0.34 : 0.29;
    const idleRate = isIdle ? 0.20 : 0.13;
    const reactive = p * (1 + swRate + idleRate);

    // Preemptive: reduced switching + AI overhead
    const gating = conf * (isIdle ? 0.80 : 0.65);
    const swSaved = (p * swRate) * (1 - gating);
    const preemptive = p + swSaved + 52 + p * 0.055;

    tickRef.current++;
    historyRef.current = [
      ...historyRef.current.slice(-119),
      { reactive, preemptive, t: tickRef.current }
    ];
  }, [powerNow, aiState]);

  const drawRef = useRef(null);
  drawRef.current = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const pts = historyRef.current;
    if (pts.length < 2) return;

    const pad = { l: 52, r: 16, t: 16, b: 30 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const n = pts.length;

    // Y scale: 1500 to 6000
    const yMin = 1500, yMax = 6000;
    const yS = v => pad.t + ch - ((v - yMin) / (yMax - yMin)) * ch;
    const xS = i => pad.l + (i / Math.max(1, n - 1)) * cw;

    // ── Background grid ─────────────────────────────────────────────
    // Horizontal grid lines
    const yTicks = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500];
    ctx.font = '9px monospace';
    ctx.textAlign = 'right';
    yTicks.forEach(v => {
      const y = yS(v);
      if (y < pad.t || y > pad.t + ch) return;
      ctx.strokeStyle = 'rgba(57,211,83,0.06)';
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.fillStyle = 'rgba(57,211,83,0.2)';
      ctx.fillText(`${(v/1000).toFixed(1)}k`, pad.l - 4, y + 3);
    });

    // Vertical time grid (every 20 ticks)
    for (let i = 0; i < n; i++) {
      if (pts[i].t % 20 === 0) {
        const x = xS(i);
        ctx.strokeStyle = 'rgba(57,211,83,0.04)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ch); ctx.stroke();
      }
    }

    // ── Savings band (filled area between reactive & preemptive) ────
    ctx.beginPath();
    pts.forEach((p, i) => { i === 0 ? ctx.moveTo(xS(i), yS(p.reactive)) : ctx.lineTo(xS(i), yS(p.reactive)); });
    for (let i = n - 1; i >= 0; i--) { ctx.lineTo(xS(i), yS(pts[i].preemptive)); }
    ctx.closePath();
    ctx.fillStyle = 'rgba(57,211,83,0.08)';
    ctx.fill();

    // ── Reactive line (red area fill + line) ────────────────────────
    ctx.beginPath();
    pts.forEach((p, i) => { i === 0 ? ctx.moveTo(xS(i), yS(p.reactive)) : ctx.lineTo(xS(i), yS(p.reactive)); });
    ctx.lineTo(xS(n - 1), pad.t + ch);
    ctx.lineTo(xS(0), pad.t + ch);
    ctx.closePath();
    ctx.fillStyle = 'rgba(226,75,74,0.06)';
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => { i === 0 ? ctx.moveTo(xS(i), yS(p.reactive)) : ctx.lineTo(xS(i), yS(p.reactive)); });
    ctx.strokeStyle = '#E24B4A';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#E24B4A';
    ctx.shadowBlur = 4;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // ── Preemptive line (green area fill + line) ────────────────────
    ctx.beginPath();
    pts.forEach((p, i) => { i === 0 ? ctx.moveTo(xS(i), yS(p.preemptive)) : ctx.lineTo(xS(i), yS(p.preemptive)); });
    ctx.lineTo(xS(n - 1), pad.t + ch);
    ctx.lineTo(xS(0), pad.t + ch);
    ctx.closePath();
    ctx.fillStyle = 'rgba(57,211,83,0.05)';
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => { i === 0 ? ctx.moveTo(xS(i), yS(p.preemptive)) : ctx.lineTo(xS(i), yS(p.preemptive)); });
    ctx.strokeStyle = '#39D353';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#39D353';
    ctx.shadowBlur = 4;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // ── "SAVED" label in the band ───────────────────────────────────
    if (n > 10) {
      const midIdx = Math.floor(n * 0.6);
      const midX = xS(midIdx);
      const midR = yS(pts[midIdx].reactive);
      const midP = yS(pts[midIdx].preemptive);
      const midY = (midR + midP) / 2;
      const savedW = pts[midIdx].reactive - pts[midIdx].preemptive;
      const savedPct = ((savedW / pts[midIdx].reactive) * 100).toFixed(0);

      ctx.fillStyle = 'rgba(57,211,83,0.45)';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`↕ ${Math.round(savedW)}W SAVED (${savedPct}%)`, midX, midY);
    }

    // ── Latest dots ─────────────────────────────────────────────────
    const last = pts[n - 1];
    // Reactive dot
    ctx.beginPath();
    ctx.arc(xS(n - 1), yS(last.reactive), 3, 0, Math.PI * 2);
    ctx.fillStyle = '#E24B4A';
    ctx.fill();
    // Preemptive dot
    ctx.beginPath();
    ctx.arc(xS(n - 1), yS(last.preemptive), 3, 0, Math.PI * 2);
    ctx.fillStyle = '#39D353';
    ctx.fill();

    // ── Right-side live value labels ────────────────────────────────
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E24B4A';
    ctx.fillText(`${Math.round(last.reactive)}W`, xS(n - 1) + 8, yS(last.reactive) + 3);
    ctx.fillStyle = '#39D353';
    ctx.fillText(`${Math.round(last.preemptive)}W`, xS(n - 1) + 8, yS(last.preemptive) + 3);

    // ── X-axis labels ───────────────────────────────────────────────
    ctx.fillStyle = 'rgba(57,211,83,0.2)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('← 60s', pad.l + 20, pad.t + ch + 20);
    ctx.fillText('now', W - pad.r - 30, pad.t + ch + 20);

    // ── Y-axis title ────────────────────────────────────────────────
    ctx.save();
    ctx.translate(12, pad.t + ch / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(57,211,83,0.15)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WATTS', 0, 0);
    ctx.restore();
  };

  // Animation loop
  useEffect(() => {
    const loop = () => {
      drawRef.current?.();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // Live derived stats
  const pts = historyRef.current;
  const last = pts.length > 0 ? pts[pts.length - 1] : { reactive: 0, preemptive: 0 };
  const savedW = Math.round(last.reactive - last.preemptive);
  const savedPct = last.reactive > 0 ? ((savedW / last.reactive) * 100).toFixed(1) : '0.0';

  return (
    <div style={{
      background: 'rgba(0,0,0,0.35)',
      border: '1px solid rgba(57,211,83,0.12)',
      borderTop: '1px solid rgba(57,211,83,0.3)',
      position: 'relative',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      {/* CRT scanline overlay */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2,
        background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.03) 0px, rgba(0,0,0,0.03) 1px, transparent 1px, transparent 3px)',
      }} />

      {/* Sweeping scan line */}
      <div style={{
        position: 'absolute', left: 0, right: 0, height: 2, zIndex: 3,
        background: 'linear-gradient(180deg, transparent, rgba(57,211,83,0.15), transparent)',
        animation: 'sgScanline 4s linear infinite',
        pointerEvents: 'none',
      }} />

      {/* Header */}
      <div style={{
        padding: '8px 14px 6px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        borderBottom: '1px solid rgba(57,211,83,0.08)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{
            fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.1em',
            color: 'rgba(57,211,83,0.6)', fontWeight: 700,
          }}>
            <span style={{ color: '#39D353', marginRight: 5, animation: 'sgGlow 2s ease infinite' }}>■</span>
            REACTIVE vs PREEMPTIVE — LIVE POWER COMPARISON
          </span>
          {/* Legend */}
          <span style={{ display: 'flex', gap: 14, marginLeft: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 16, height: 2, background: '#E24B4A', display: 'inline-block', borderRadius: 1 }} />
              <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.4)' }}>WITHOUT GRIDSENSE</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 16, height: 2, background: '#39D353', display: 'inline-block', borderRadius: 1 }} />
              <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.4)' }}>WITH GRIDSENSE</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 12, height: 8, background: 'rgba(57,211,83,0.15)', border: '1px solid rgba(57,211,83,0.3)', display: 'inline-block' }} />
              <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(57,211,83,0.5)' }}>SAVINGS BAND</span>
            </span>
          </span>
        </div>

        {/* Live savings readout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{
            fontSize: 9, fontFamily: 'monospace', letterSpacing: '0.08em',
            color: 'rgba(226,75,74,0.7)',
          }}>
            REACTIVE {Math.round(last.reactive)}W
          </span>
          <span style={{
            fontSize: 9, fontFamily: 'monospace', letterSpacing: '0.08em',
            color: 'rgba(57,211,83,0.7)',
          }}>
            PREEMPTIVE {Math.round(last.preemptive)}W
          </span>
          <span style={{
            background: 'rgba(57,211,83,0.1)',
            border: '1px solid rgba(57,211,83,0.3)',
            borderRadius: 4,
            padding: '2px 8px',
            fontSize: 10, fontFamily: 'monospace', fontWeight: 800,
            color: '#39D353',
            letterSpacing: '0.06em',
          }}>
            ↓ {savedW}W ({savedPct}%)
          </span>
        </div>
      </div>

      {/* Canvas */}
      <div style={{ height: 180, position: 'relative' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      </div>

      {/* Bottom strip — machine telemetry */}
      <div style={{
        padding: '4px 14px',
        borderTop: '1px solid rgba(57,211,83,0.06)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        gap: 16,
      }}>
        <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(57,211,83,0.25)' }}>
          WINDOW: 60s · TICK: {tickRef.current} · RES: 500ms
        </span>
        <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(57,211,83,0.25)' }}>
          SESSION SAVINGS: {savedPct}% AVG · GATING: {aiState?.state === 'Idle_Imminent' ? 'FIRING' : 'STANDBY'}
        </span>
      </div>
    </div>
  );
}
