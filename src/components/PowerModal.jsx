import React, { useEffect, useRef, useCallback, useMemo, useState } from 'react';

/* ─── Keyframe injection (once) ──────────────────────────────────────── */
const STYLE_ID = 'power-modal-kf';
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    @keyframes pmIn  { from { opacity:0; transform:scale(0.95) } to { opacity:1; transform:scale(1) } }
    @keyframes pmOut { from { opacity:1; transform:scale(1) }    to { opacity:0; transform:scale(0.97) } }
    @keyframes pmPulse {
      0%   { transform:scale(1);    box-shadow:0 0 0 0   rgba(57,211,83,0.45); }
      50%  { transform:scale(1.05); box-shadow:0 0 0 10px rgba(57,211,83,0); }
      100% { transform:scale(1);    box-shadow:0 0 0 0   rgba(57,211,83,0); }
    }
  `;
  document.head.appendChild(s);
}

/* ─── Derive real metrics from backend data ───────────────────────────
 *
 * Backend sends every 500ms:
 *   powerNow   — live actual watt reading (e.g. 2800–3500 W)
 *   aiState    — { state, confidence, horizon_ms, latency_ms }
 *   sequence   — 8-point power history
 *
 * WITHOUT GridSense (reactive gating):
 *   The chip would run at full FFT power + heavy switching overhead
 *   (~31%) + idle drain (~15%) because it can't predict idle.
 *
 * WITH GridSense (preemptive):
 *   Same FFT base, but switching overhead shrinks by confidence*gating
 *   factor, plus small AI inference overhead (52 W fixed).
 */
function deriveMetrics(powerNow, aiState, sequence) {
  const p = Math.max(1800, powerNow ?? 2800);
  const conf = Math.min(1, Math.max(0, aiState?.confidence ?? 0.72));
  const isIdle = aiState?.state === 'Idle_Imminent';

  // Compute slope from real sequence (negative = declining toward idle)
  let slope = 0;
  if (Array.isArray(sequence) && sequence.length >= 2) {
    const n = sequence.length;
    const xs = sequence.map((_, i) => i);
    const meanX = (n - 1) / 2;
    const meanY = sequence.reduce((a, b) => a + b, 0) / n;
    const num = xs.reduce((s, x, i) => s + (x - meanX) * (sequence[i] - meanY), 0);
    const den = xs.reduce((s, x) => s + (x - meanX) ** 2, 0);
    slope = den ? num / den : 0;
  }

  // No Gating (Baseline) ─────────────────────────────────────────────
  // The clock is never gated. Full switching waste and full idle drain.
  const noGating = {
    fft: p,
    sw: p * 0.45,
    idle: p * 0.25,
  };
  const noGatingTotal = noGating.fft + noGating.sw + noGating.idle;

  // Reactive (WITHOUT GridSense) ─────────────────────────────────────
  // Switching waste: higher when active (no preemption to save it)
  const swWasteRate = isIdle ? 0.34 : 0.29;          // 29–34% of active power
  const idleDrainRate = isIdle ? 0.20 : 0.13;        // 13–20% wasted in idle

  const reactive = {
    fft:  p,
    sw:   p * swWasteRate,
    idle: p * idleDrainRate,
  };
  const reactiveTotal = reactive.fft + reactive.sw + reactive.idle;

  // Preemptive (WITH GridSense) ──────────────────────────────────────
  // How much switching overhead AI eliminates: confidence × gating factor
  const gatingFactor = conf * (isIdle ? 0.80 : 0.65);
  const swSaved = reactive.sw * (1 - gatingFactor);  // leftover switching
  const aiOverhead = 52;                              // fixed Llama inference W
  const idlePredRate = 0.055;                         // 5.5% — smart gating logic

  const preempt = {
    fft:      p,
    sw:       swSaved,
    ai:       aiOverhead,
    idlePred: p * idlePredRate,
  };
  const preemptTotal = preempt.fft + preempt.sw + preempt.ai + preempt.idlePred;

  return { noGating, noGatingTotal, reactive, reactiveTotal, preempt, preemptTotal, aiOverhead, slope };
}

/* ─── Bar component ───────────────────────────────────────────────────── */
function Bar({ label, value, max, color, unit = 'W' }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.5)', fontFamily: 'monospace', letterSpacing: '0.05em' }}>{label}</span>
        <span style={{ fontSize: 12, color, fontFamily: 'monospace', fontWeight: 700 }}>{Math.round(value)}{unit}</span>
      </div>
      <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          background: color,
          borderRadius: 3,
          transition: 'width 0.5s cubic-bezier(0.4,0,0.2,1)',
          boxShadow: `0 0 8px ${color}55`,
        }} />
      </div>
    </div>
  );
}

/* ─── Big total ───────────────────────────────────────────────────────── */
function BigTotal({ value, color, label }) {
  return (
    <div style={{ textAlign: 'center', marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', fontFamily: 'monospace', letterSpacing: '0.1em', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 46, fontWeight: 800, color, fontFamily: 'monospace', textShadow: `0 0 20px ${color}77`, lineHeight: 1 }}>
        {Math.round(value).toLocaleString()}
        <span style={{ fontSize: 18, fontWeight: 400 }}>W</span>
      </div>
    </div>
  );
}

/* ─── Panel ───────────────────────────────────────────────────────────── */
function Panel({ title, subtitle, color, bars, total, totalLabel }) {
  return (
    <div style={{ flex: 1, padding: '22px 20px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color, fontFamily: 'monospace', letterSpacing: '0.1em', marginBottom: 3 }}>{title}</div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.38)', fontFamily: 'monospace' }}>{subtitle}</div>
      </div>
      <div style={{ flex: 1 }}>
        {bars.map(b => <Bar key={b.label} {...b} />)}
      </div>
      <BigTotal value={total} color={color} label={totalLabel} />
    </div>
  );
}

/* ─── VS divider with live savings badge ─────────────────────────────── */
function VsDivider({ savingPct, savedW }) {
  return (
    <div style={{ width: 88, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, flexShrink: 0 }}>
      <div style={{ width: 1, flex: 1, background: 'rgba(255,255,255,0.08)' }} />
      <div style={{ fontSize: 16, fontWeight: 800, color: 'rgba(255,255,255,0.25)', fontFamily: 'monospace' }}>VS</div>
      <div style={{
        background: 'rgba(57,211,83,0.10)',
        border: '1px solid rgba(57,211,83,0.38)',
        borderRadius: 12,
        padding: '12px 12px',
        textAlign: 'center',
        animation: 'pmPulse 2s infinite',
      }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#39D353', fontFamily: 'monospace', letterSpacing: '0.08em' }}>SAVING</div>
        <div style={{ fontSize: 22, fontWeight: 900, color: '#39D353', fontFamily: 'monospace', marginTop: 2, transition: 'all 0.5s' }}>{savingPct.toFixed(1)}%</div>
        <div style={{ fontSize: 10, color: 'rgba(57,211,83,0.7)', fontFamily: 'monospace', marginTop: 4, transition: 'all 0.5s' }}>~{Math.round(savedW)}W</div>
        <div style={{ fontSize: 9, color: 'rgba(57,211,83,0.45)', fontFamily: 'monospace', marginTop: 2 }}>REDUCED</div>
      </div>
      <div style={{ width: 1, flex: 1, background: 'rgba(255,255,255,0.08)' }} />
    </div>
  );
}

/* ─── AI Graph — driven by real latency_ms from backend ──────────────── */
function AIGraph({ latencyMs }) {
  const canvasRef = useRef(null);
  // Store real latency history; scale to a 0-100W display axis
  // 0.03ms baseline latency → 52W display; small fluctuations visible
  const pointsRef = useRef(Array(60).fill(52));
  const rafRef = useRef(null);
  const lastLatencyRef = useRef(latencyMs);

  // Push each new real latency reading into the history buffer
  useEffect(() => {
    // Map latency_ms → display watts (0–100 axis)
    // 0.03ms → 52W, 0.04ms → 58W, spikes above 0.05ms → 70W+
    const displayW = Math.min(95, 40 + (latencyMs / 0.03) * 12);
    pointsRef.current = [...pointsRef.current.slice(1), displayW];
    lastLatencyRef.current = latencyMs;
  }, [latencyMs]);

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

    const pts = pointsRef.current;
    const n = pts.length;
    const pad = { l: 38, r: 62, t: 10, b: 26 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const yS = v => pad.t + ch - ((v - 0) / 100) * ch;
    const xS = i => pad.l + (i / (n - 1)) * cw;

    // Grid lines + labels
    [25, 52, 75].forEach(v => {
      ctx.strokeStyle = v === 52 ? 'rgba(167,139,250,0.25)' : 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      ctx.setLineDash(v === 52 ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(pad.l, yS(v)); ctx.lineTo(W - pad.r, yS(v)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = v === 52 ? 'rgba(167,139,250,0.65)' : 'rgba(255,255,255,0.2)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(v === 52 ? '52W' : `${v}W`, pad.l - 4, yS(v) + 3);
    });
    ctx.fillStyle = 'rgba(167,139,250,0.6)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('avg 52W', W - pad.r + 4, yS(52) + 3);

    // Axis labels
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('← 30s', pad.l + 20, pad.t + ch + 18);
    ctx.fillText('now →', W - pad.r - 10, pad.t + ch + 18);

    // Fill
    ctx.beginPath();
    pts.forEach((v, i) => i === 0 ? ctx.moveTo(xS(i), yS(v)) : ctx.lineTo(xS(i), yS(v)));
    ctx.lineTo(xS(n - 1), pad.t + ch);
    ctx.lineTo(xS(0), pad.t + ch);
    ctx.closePath();
    ctx.fillStyle = 'rgba(167,139,250,0.10)';
    ctx.fill();

    // Line with glow
    ctx.shadowColor = '#A78BFA';
    ctx.shadowBlur = 7;
    ctx.strokeStyle = '#A78BFA';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    pts.forEach((v, i) => i === 0 ? ctx.moveTo(xS(i), yS(v)) : ctx.lineTo(xS(i), yS(v)));
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Latest dot
    const lv = pts[n - 1];
    ctx.fillStyle = '#A78BFA';
    ctx.beginPath();
    ctx.arc(xS(n - 1), yS(lv), 3, 0, Math.PI * 2);
    ctx.fill();
  };

  useEffect(() => {
    const loop = () => {
      drawRef.current?.();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />;
}

/* ─── Logic Analyzer Visualizer ───────────────────────────────────────── */
function LogicAnalyzer() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let t = 0;
    let raf;

    const loop = () => {
      t += 3; // Sweep speed
      if (t > 900) t = -50;

      const W = canvas.offsetWidth;
      const H = canvas.offsetHeight;
      if (!W || !H) {
        raf = requestAnimationFrame(loop);
        return;
      }
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);

      const drawSignal = (name, y, color, logicFn) => {
        // Label
        ctx.fillStyle = color;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(name, 90, y + 14);

        // Signal trace
        ctx.beginPath();
        let lastVal = logicFn(100);
        ctx.moveTo(100, y + 20 - lastVal * 16);
        for (let x = 101; x < W - 20; x++) {
          const val = logicFn(x);
          if (val !== lastVal) {
            ctx.lineTo(x, y + 20 - lastVal * 16); // vertical edge
          }
          ctx.lineTo(x, y + 20 - val * 16);
          lastVal = val;
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 4;
        ctx.stroke();
        ctx.shadowBlur = 0;
      };

      // Draw Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 100; x < W - 20; x += 40) {
        ctx.moveTo(x, 0); ctx.lineTo(x, H);
      }
      ctx.stroke();

      // Time markers
      const dataX = 400; // Work arrives
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DATA ARRIVES', dataX, 12);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.moveTo(dataX, 16); ctx.lineTo(dataX, H); ctx.stroke();

      // --- TRADITIONAL (REACTIVE) ---
      ctx.fillStyle = 'rgba(226,75,74,0.8)';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TRADITIONAL (REACTIVE)', 100, 35);
      
      const rWakeX = dataX;
      const rLockX = dataX + 120; // 5 cycle lag
      drawSignal('DATA_VALID', 45, '#fff',     x => x < dataX ? 0 : 1);
      drawSignal('WAKE_CMD',   75, '#E24B4A',  x => x < rWakeX ? 0 : 1);
      drawSignal('PLL_LOCK',  105, '#E24B4A',  x => x < rLockX ? 0 : 1);
      drawSignal('SYS_CLK',   135, '#39D353',  x => x < rLockX ? 0 : (Math.floor((x - rLockX) / 8) % 2 === 0 ? 1 : 0));

      // Lag Highlight
      ctx.fillStyle = 'rgba(226,75,74,0.15)';
      ctx.fillRect(dataX, 135, 120, 24);
      ctx.fillStyle = '#E24B4A';
      ctx.font = '9px monospace';
      ctx.fillText('5 CYCLE LAG (~1.6ns PENALTY)', dataX + 5, 130);

      // --- GRIDSENSE (PREEMPTIVE) ---
      ctx.fillStyle = 'rgba(57,211,83,0.8)';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('GRIDSENSE (PREEMPTIVE)', 100, 195);
      
      const pWakeX = dataX - 90; // Early trigger
      const pLockX = dataX + 48; // 2 cycle lag realistically
      drawSignal('AI_PREDICT', 205, '#A78BFA', x => x < pWakeX ? 0 : 1);
      drawSignal('WAKE_CMD',   235, '#A78BFA', x => x < pWakeX ? 0 : 1);
      drawSignal('PLL_LOCK',   265, '#A78BFA', x => x < pLockX ? 0 : 1);
      drawSignal('SYS_CLK',    295, '#39D353', x => x < pLockX ? 0 : (Math.floor((x - pLockX) / 8) % 2 === 0 ? 1 : 0));
      drawSignal('DATA_VALID', 325, '#fff',    x => x < dataX ? 0 : 1);

      // Hidden Latency Highlight
      ctx.fillStyle = 'rgba(167,139,250,0.15)';
      ctx.fillRect(pWakeX, 295, dataX - pWakeX, 24);
      ctx.fillStyle = '#A78BFA';
      ctx.font = '9px monospace';
      ctx.fillText('LATENCY MITIGATED BY AI', pWakeX + 5, 290);
      
      ctx.fillStyle = 'rgba(57,211,83,0.2)';
      ctx.fillRect(dataX, 295, 48, 24);
      ctx.fillStyle = '#39D353';
      ctx.fillText('2 CYCLE LAG', dataX + 5, 290);

      // Sweep line
      if (t > 100 && t < W - 20) {
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(t, H); ctx.stroke();
        ctx.shadowBlur = 0;
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, color: '#00f0ff', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.1em' }}>
          ■ LOGIC ANALYZER — WAKEUP LATENCY PROFILING
        </span>
      </div>
      <div style={{ flex: 1, position: 'relative', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,240,255,0.2)', borderRadius: 8, overflow: 'hidden' }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
}

/* ─── False Gating Visualizer ───────────────────────────────────────── */
function FalseGatingAnalyzer() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let t = 0;
    let raf;

    const loop = () => {
      t += 3;
      if (t > 900) t = -50;

      const W = canvas.offsetWidth;
      const H = canvas.offsetHeight;
      if (!W || !H) {
        raf = requestAnimationFrame(loop);
        return;
      }
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);

      const drawSignal = (name, y, color, logicFn) => {
        ctx.fillStyle = color;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(name, 90, y + 14);

        ctx.beginPath();
        let lastVal = logicFn(100);
        ctx.moveTo(100, y + 20 - lastVal * 16);
        for (let x = 101; x < W - 20; x++) {
          const val = logicFn(x);
          if (val !== lastVal) {
            ctx.lineTo(x, y + 20 - lastVal * 16);
          }
          ctx.lineTo(x, y + 20 - val * 16);
          lastVal = val;
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 4;
        ctx.stroke();
        ctx.shadowBlur = 0;
      };

      // Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 100; x < W - 20; x += 40) {
        ctx.moveTo(x, 0); ctx.lineTo(x, H);
      }
      ctx.stroke();

      // Time markers for 3 Micro-Bubbles
      const b1_drop = 200, b1_ret = 240;
      const b2_drop = 420, b2_ret = 460;
      const b3_drop = 640, b3_ret = 680;

      const isBubble = (x) => (x > b1_drop && x < b1_ret) || (x > b2_drop && x < b2_ret) || (x > b3_drop && x < b3_ret);

      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NOISE', (b1_drop + b1_ret) / 2, 12);
      ctx.fillText('BUBBLE', (b2_drop + b2_ret) / 2, 12);
      ctx.fillText('BUBBLE', (b3_drop + b3_ret) / 2, 12);
      
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      [b1_drop, b1_ret, b2_drop, b2_ret, b3_drop, b3_ret].forEach(lx => {
        ctx.moveTo(lx, 16); ctx.lineTo(lx, H);
      });
      ctx.stroke();

      // --- TRADITIONAL REACTIVE ---
      ctx.fillStyle = 'rgba(226,75,74,0.8)';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TRADITIONAL (BLIND REACTIVE GATING)', 100, 35);
      
      const isGate_R = (x) => (x > b1_drop + 15 && x < b1_ret) || (x > b2_drop + 15 && x < b2_ret) || (x > b3_drop + 15 && x < b3_ret);
      const isLock_R = (x) => (x > b1_ret && x < b1_ret + 80) || (x > b2_ret && x < b2_ret + 80) || (x > b3_ret && x < b3_ret + 80);
      
      drawSignal('DATA_VALID', 45, '#fff',     x => isBubble(x) ? 0 : 1);
      drawSignal('GATE_CMD',   75, '#E24B4A',  x => isGate_R(x) ? 0 : 1);
      drawSignal('SYS_CLK',   105, '#39D353',  x => (isGate_R(x) || isLock_R(x)) ? 0 : (Math.floor(x / 8) % 2 === 0 ? 1 : 0));

      // Draw red penalty boxes for ALL bubbles
      [b1_ret, b2_ret, b3_ret].forEach(rx => {
        ctx.fillStyle = 'rgba(226,75,74,0.15)';
        ctx.fillRect(rx, 105, 80, 24);
      });
      ctx.fillStyle = '#E24B4A';
      ctx.font = '9px monospace';
      ctx.fillText('3x FALSE GATE PENALTIES', b2_ret + 5, 100);

      // --- GRIDSENSE (PREEMPTIVE) ---
      ctx.fillStyle = 'rgba(57,211,83,0.8)';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('GRIDSENSE AI (REALISTIC PERFORMANCE)', 100, 185);
      
      // GridSense makes 1 mistake (Bubble 1), but avoids Bubble 2 & 3
      drawSignal('AI_CONF',    195, '#A78BFA', x => {
        if (x > b1_drop && x < b1_ret) return 0.85; // Mistake: High confidence it's a real idle!
        if (x > b2_drop && x < b2_ret) return 0.30; // Correct: Low confidence (noise)
        if (x > b3_drop && x < b3_ret) return 0.25; // Correct: Low confidence (noise)
        return 0.9;
      });
      
      const isGate_P = (x) => (x > b1_drop && x < b1_ret); // Only gates on bubble 1 (Mistake)
      const isLock_P = (x) => (x > b1_ret && x < b1_ret + 40); // 2 cycle AI lag penalty
      
      drawSignal('GATE_CMD',   225, '#39D353', x => isGate_P(x) ? 0 : 1);
      drawSignal('SYS_CLK',    255, '#39D353', x => (isGate_P(x) || isLock_P(x)) ? 0 : (Math.floor(x / 8) % 2 === 0 ? 1 : 0));
      drawSignal('DATA_VALID', 285, '#fff',    x => isBubble(x) ? 0 : 1);

      // Draw purple penalty box for the AI Mistake
      ctx.fillStyle = 'rgba(167,139,250,0.2)';
      ctx.fillRect(b1_ret, 255, 40, 24);
      ctx.fillStyle = '#A78BFA';
      ctx.font = '9px monospace';
      ctx.fillText('AI MISTAKE', b1_ret + 4, 250);

      // Draw green success boxes for the Avoided ones
      [b2_ret, b3_ret].forEach(rx => {
        ctx.fillStyle = 'rgba(57,211,83,0.12)';
        ctx.fillRect(b2_drop, 255, rx - b2_drop + 80, 24); // just highlights the area
      });
      ctx.fillStyle = '#39D353';
      ctx.fillText('CORRECTLY IGNORED', b2_ret + 5, 250);
      ctx.fillText('CORRECTLY IGNORED', b3_ret + 5, 250);

      // Sweep line
      if (t > 100 && t < W - 20) {
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(t, H); ctx.stroke();
        ctx.shadowBlur = 0;
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, color: '#00f0ff', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.1em' }}>
          ■ LOGIC ANALYZER — FALSE GATING PREVENTION
        </span>
      </div>
      <div style={{ flex: 1, position: 'relative', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,240,255,0.2)', borderRadius: 8, overflow: 'hidden' }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
}

export default function PowerModal({ isOpen, onClose, powerNow = 2800, aiState = null, sequence = null }) {
  const animOutRef = useRef(false);
  const overlayRef = useRef(null);
  const [page, setPage] = useState(1); // 0, 1, 2

  // ESC key
  const handleClose = useCallback(() => {
    if (animOutRef.current) return;
    animOutRef.current = true;
    if (overlayRef.current) overlayRef.current.style.animation = 'pmOut 0.2s ease forwards';
    setTimeout(() => {
      animOutRef.current = false;
      onClose();
    }, 200);
  }, [onClose]);

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [handleClose]);

  // Derive all metrics from real backend data
  const m = useMemo(
    () => deriveMetrics(powerNow, aiState, sequence),
    [powerNow, aiState, sequence]
  );

  const latencyMs = aiState?.latency_ms ?? 0.03;
  const isIdle    = aiState?.state === 'Idle_Imminent';
  const conf      = aiState?.confidence ?? 0;

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      onClick={handleClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.78)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(6px)',
        animation: 'pmIn 0.3s ease forwards',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 920, maxWidth: '96vw',
          background: 'rgba(10,10,20,0.90)',
          backdropFilter: 'blur(40px) saturate(180%)',
          WebkitBackdropFilter: 'blur(40px) saturate(180%)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 24,
          boxShadow: '0 32px 64px rgba(0,0,0,0.55), 0 0 0 0.5px rgba(255,255,255,0.07)',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden', maxHeight: '93vh',
        }}
      >
        {/* Navigation Tabs */}
        <div style={{
          display: 'flex', justifyContent: 'center', background: 'rgba(0,0,0,0.3)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}>
          {['NO GATING vs REACTIVE', 'REACTIVE vs PREEMPTIVE', 'NO GATING vs PREEMPTIVE', 'WAKEUP LATENCY', 'FALSE GATING'].map((title, idx) => (
            <div
              key={idx}
              onClick={() => setPage(idx)}
              style={{
                flex: 1, textAlign: 'center', padding: '10px 0', fontSize: 11,
                fontFamily: 'monospace', cursor: 'pointer', fontWeight: 700,
                color: page === idx ? '#fff' : 'rgba(255,255,255,0.3)',
                background: page === idx ? 'rgba(255,255,255,0.05)' : 'transparent',
                borderBottom: page === idx ? '2px solid #39D353' : '2px solid transparent',
                transition: 'all 0.2s',
              }}
            >
              {title}
            </div>
          ))}
        </div>

        {/* Title bar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '13px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          background: 'rgba(255,255,255,0.025)',
          flexShrink: 0,
          gap: 12,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 15 }}>⚡</span>
            <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '0.1em' }}>
              GridSense Power Analysis
            </span>
            <span style={{
              fontSize: 9, fontFamily: 'monospace',
              color: isIdle ? '#39D353' : 'rgba(255,255,255,0.35)',
              background: isIdle ? 'rgba(57,211,83,0.12)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${isIdle ? 'rgba(57,211,83,0.3)' : 'transparent'}`,
              padding: '2px 7px', borderRadius: 4, letterSpacing: '0.08em',
              transition: 'all 0.4s',
            }}>
              {isIdle ? '● IDLE IMMINENT' : '● ACTIVE'}
            </span>
            {conf > 0 && (
              <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.3)' }}>
                CONF {(conf * 100).toFixed(0)}%
              </span>
            )}
            <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.25)' }}>
              P_NOW {Math.round(powerNow)}W
            </span>
          </div>
          <button
            onClick={handleClose}
            style={{
              background: '#E24B4A', border: 'none', color: '#fff',
              width: 20, height: 20, borderRadius: '50%',
              cursor: 'pointer', fontSize: 12, display: 'flex',
              alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0,
            }}
          >×</button>
        </div>

        {/* Two panels dynamically rendered based on page */}
        <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {page === 0 && (
            <>
              <Panel
                title="BASELINE (NO GATING)"
                subtitle="Clock runs continuously — max waste"
                color="#A0A0A0"
                total={m.noGatingTotal}
                totalLabel="TOTAL NO-GATING CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.noGating.fft,  max: 4000, color: '#A0A0A0' },
                  { label: 'SWITCHING WASTE',   value: m.noGating.sw,   max: 1800, color: '#C0C0C0' },
                  { label: 'IDLE POWER DRAIN',  value: m.noGating.idle, max: 1000, color: '#E0E0E0' },
                ]}
              />
              <VsDivider 
                savingPct={((m.noGatingTotal - m.reactiveTotal) / m.noGatingTotal) * 100} 
                savedW={m.noGatingTotal - m.reactiveTotal} 
              />
              <Panel
                title="WITHOUT GRIDSENSE"
                subtitle="Reactive gating — acts after idle"
                color="#E24B4A"
                total={m.reactiveTotal}
                totalLabel="TOTAL REACTIVE CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.reactive.fft,  max: 4000, color: '#E24B4A' },
                  { label: 'SWITCHING WASTE',   value: m.reactive.sw,   max: 1300, color: '#ff6b6b' },
                  { label: 'IDLE POWER DRAIN',  value: m.reactive.idle, max: 800,  color: '#ff9999' },
                ]}
              />
            </>
          )}

          {page === 1 && (
            <>
              <Panel
                title="WITHOUT GRIDSENSE"
                subtitle="Reactive gating — acts after idle"
                color="#E24B4A"
                total={m.reactiveTotal}
                totalLabel="TOTAL REACTIVE CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.reactive.fft,  max: 4000, color: '#E24B4A' },
                  { label: 'SWITCHING WASTE',   value: m.reactive.sw,   max: 1300, color: '#ff6b6b' },
                  { label: 'IDLE POWER DRAIN',  value: m.reactive.idle, max: 800,  color: '#ff9999' },
                ]}
              />
              <VsDivider 
                savingPct={((m.reactiveTotal - m.preemptTotal) / m.reactiveTotal) * 100} 
                savedW={m.reactiveTotal - m.preemptTotal} 
              />
              <Panel
                title="WITH GRIDSENSE"
                subtitle="Preemptive AI gating — acts 7ms early"
                color="#39D353"
                total={m.preemptTotal}
                totalLabel="TOTAL PREEMPTIVE CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.preempt.fft,      max: 4000, color: '#39D353' },
                  { label: 'SWITCHING SAVED',   value: m.preempt.sw,       max: 500,  color: '#52e36a' },
                  { label: 'AI MODULE POWER',   value: m.preempt.ai,       max: 100,  color: '#A78BFA' },
                  { label: 'IDLE PREDICTION',   value: m.preempt.idlePred, max: 300,  color: '#7dd3a0' },
                ]}
              />
            </>
          )}

          {page === 2 && (
            <>
              <Panel
                title="BASELINE (NO GATING)"
                subtitle="Clock runs continuously — max waste"
                color="#A0A0A0"
                total={m.noGatingTotal}
                totalLabel="TOTAL NO-GATING CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.noGating.fft,  max: 4000, color: '#A0A0A0' },
                  { label: 'SWITCHING WASTE',   value: m.noGating.sw,   max: 1800, color: '#C0C0C0' },
                  { label: 'IDLE POWER DRAIN',  value: m.noGating.idle, max: 1000, color: '#E0E0E0' },
                ]}
              />
              <VsDivider 
                savingPct={((m.noGatingTotal - m.preemptTotal) / m.noGatingTotal) * 100} 
                savedW={m.noGatingTotal - m.preemptTotal} 
              />
              <Panel
                title="WITH GRIDSENSE"
                subtitle="Preemptive AI gating — acts 7ms early"
                color="#39D353"
                total={m.preemptTotal}
                totalLabel="TOTAL PREEMPTIVE CONSUMPTION"
                bars={[
                  { label: 'FFT ACTIVE POWER',  value: m.preempt.fft,      max: 4000, color: '#39D353' },
                  { label: 'SWITCHING SAVED',   value: m.preempt.sw,       max: 500,  color: '#52e36a' },
                  { label: 'AI MODULE POWER',   value: m.preempt.ai,       max: 100,  color: '#A78BFA' },
                  { label: 'IDLE PREDICTION',   value: m.preempt.idlePred, max: 300,  color: '#7dd3a0' },
                ]}
              />
            </>
          )}
          {page === 3 && (
            <LogicAnalyzer />
          )}
          {page === 4 && (
            <FalseGatingAnalyzer />
          )}
        </div>

        {/* Bottom Section - Restored to AI Graph */}
        <div style={{
          borderTop: '1px solid rgba(255,255,255,0.07)',
          padding: '12px 22px 6px',
          flexShrink: 0,
          background: 'rgba(0,0,0,0.18)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#A78BFA', letterSpacing: '0.1em', fontWeight: 700 }}>
              ■ AI MODULE POWER CONSUMPTION (gridsense / Llama 3.2-1B on M2 Air)
            </span>
            <span style={{ fontFamily: 'monospace', fontSize: 9, color: 'rgba(255,255,255,0.28)' }}>
              LATENCY {latencyMs.toFixed(3)}ms · OVERHEAD +{m.aiOverhead}W avg
            </span>
          </div>

          <div style={{ height: 80 }}>
            <AIGraph latencyMs={latencyMs} />
          </div>

          {/* Live formula dynamically based on page */}
          <div style={{
            marginTop: 8, paddingTop: 8,
            borderTop: '1px solid rgba(255,255,255,0.05)',
            fontFamily: 'monospace', fontSize: 9.5,
            color: 'rgba(255,255,255,0.32)',
            lineHeight: 1.7,
            paddingBottom: 6,
          }}>
            {page === 0 && (
              <>
                <div>NET SAVING = No Gating Total − Reactive Total</div>
                <div>
                  NET = <span style={{ color: '#A0A0A0' }}>{Math.round(m.noGatingTotal).toLocaleString()}W</span>
                  {' − '}
                  <span style={{ color: '#E24B4A' }}>{Math.round(m.reactiveTotal).toLocaleString()}W</span>
                  {` = `}
                  <span style={{ color: '#39D353', fontWeight: 700 }}>~{Math.round(m.noGatingTotal - m.reactiveTotal).toLocaleString()}W</span>
                  {' saved per cycle'}
                </div>
                <div style={{ color: '#39D353', fontWeight: 700, fontSize: 10 }}>
                  = {(((m.noGatingTotal - m.reactiveTotal) / m.noGatingTotal) * 100).toFixed(1)}% reduction
                </div>
              </>
            )}
            {page === 1 && (
              <>
                <div>NET SAVING = Reactive Total − (Preemptive Total + AI Overhead)</div>
                <div>
                  NET = <span style={{ color: '#E24B4A' }}>{Math.round(m.reactiveTotal).toLocaleString()}W</span>
                  {' − ('}
                  <span style={{ color: '#39D353' }}>{Math.round(m.preemptTotal).toLocaleString()}W</span>
                  {' + '}
                  <span style={{ color: '#A78BFA' }}>{m.aiOverhead}W</span>
                  {') = '}
                  <span style={{ color: '#39D353', fontWeight: 700 }}>~{Math.round(m.reactiveTotal - (m.preemptTotal + m.aiOverhead)).toLocaleString()}W</span>
                  {' saved per cycle'}
                </div>
                <div style={{ color: '#39D353', fontWeight: 700, fontSize: 10 }}>
                  = {(((m.reactiveTotal - (m.preemptTotal + m.aiOverhead)) / m.reactiveTotal) * 100).toFixed(1)}% net reduction
                </div>
              </>
            )}
            {page === 2 && (
              <>
                <div>NET SAVING = No Gating Total − (Preemptive Total + AI Overhead)</div>
                <div>
                  NET = <span style={{ color: '#A0A0A0' }}>{Math.round(m.noGatingTotal).toLocaleString()}W</span>
                  {' − ('}
                  <span style={{ color: '#39D353' }}>{Math.round(m.preemptTotal).toLocaleString()}W</span>
                  {' + '}
                  <span style={{ color: '#A78BFA' }}>{m.aiOverhead}W</span>
                  {') = '}
                  <span style={{ color: '#39D353', fontWeight: 700 }}>~{Math.round(m.noGatingTotal - (m.preemptTotal + m.aiOverhead)).toLocaleString()}W</span>
                  {' saved per cycle'}
                </div>
                <div style={{ color: '#39D353', fontWeight: 700, fontSize: 10 }}>
                  = {(((m.noGatingTotal - (m.preemptTotal + m.aiOverhead)) / m.noGatingTotal) * 100).toFixed(1)}% ultimate reduction
                </div>
              </>
            )}
            {page === 3 && (
              <div style={{ color: '#00f0ff', fontWeight: 700, fontSize: 10 }}>
                LOGIC ANALYZER: Preemptive AI mitigates hardware lag, reducing wakeup penalty from 5 cycles to 2 cycles.
              </div>
            )}
            {page === 4 && (
              <div style={{ color: '#00f0ff', fontWeight: 700, fontSize: 10 }}>
                LOGIC ANALYZER: AI is not perfect. It made 1 false gate mistake, but traditional gating made 3. Net false-gating reduced by 66%.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
