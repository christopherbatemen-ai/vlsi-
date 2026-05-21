import React, { useRef, useEffect, useMemo } from 'react';

const SIZE = 160;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = 62;
const STROKE = 11;
// Arc: starts at 225° (bottom-left), sweeps 270° clockwise to -45° (bottom-right)
const START_DEG = 225;
const SWEEP_DEG = 270;

function degToRad(d) { return (d * Math.PI) / 180; }

function powerColor(w) {
  if (w <= 1800) return '#39D353';
  if (w <= 2500) return '#F59E0B';
  return '#E24B4A';
}

function arcPath(cx, cy, r, startDeg, sweepDeg) {
  const start = degToRad(startDeg);
  const end   = degToRad(startDeg + sweepDeg);
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy + r * Math.sin(end);
  const largeArc = sweepDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function valuePath(cx, cy, r, startDeg, sweepDeg, fraction) {
  const clampedFraction = Math.max(0, Math.min(1, fraction));
  const actualSweep = sweepDeg * clampedFraction;
  if (actualSweep < 0.5) return '';
  return arcPath(cx, cy, r, startDeg, actualSweep);
}

// Tick marks at 0%, 25%, 50%, 75%, 100%
function TickMark({ cx, cy, r, deg, inner = 4 }) {
  const rad = degToRad(deg);
  const x1 = cx + (r - inner) * Math.cos(rad);
  const y1 = cy + (r - inner) * Math.sin(rad);
  const x2 = cx + (r + 2) * Math.cos(rad);
  const y2 = cy + (r + 2) * Math.sin(rad);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.3)" strokeWidth={1.5} />;
}

export default function PowerGauge({ powerNow = 2409, aiState }) {
  const MAX_W = 3600;
  const fraction = Math.min(1, Math.max(0, powerNow / MAX_W));
  const color = powerColor(powerNow);
  const isIdle = aiState?.state === 'Idle_Imminent';

  // Animated fraction using a ref so we can lerp smoothly
  const animRef = useRef(fraction);
  const svgRef  = useRef(null);
  const rafRef  = useRef(null);
  const targetRef = useRef(fraction);

  useEffect(() => {
    targetRef.current = fraction;
    const animate = () => {
      const delta = targetRef.current - animRef.current;
      if (Math.abs(delta) < 0.0005) {
        animRef.current = targetRef.current;
      } else {
        animRef.current += delta * 0.08; // lerp speed
      }
      // Update the value arc path live
      const pathEl = svgRef.current?.querySelector('#gs-gauge-val');
      if (pathEl) {
        const d = valuePath(CX, CY, R, START_DEG, SWEEP_DEG, animRef.current);
        pathEl.setAttribute('d', d);
      }
      rafRef.current = requestAnimationFrame(animate);
    };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [fraction]);

  const tickDegrees = [0, 25, 50, 75, 100].map(p => START_DEG + (SWEEP_DEG * p) / 100);

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center',
      padding: '8px 0',
    }}>
      <div style={{
        fontSize: 9, fontFamily: 'monospace', letterSpacing: '0.1em',
        color: 'rgba(255,255,255,0.4)',
        marginBottom: 6,
      }}>POWER GAUGE</div>

      <svg
        ref={svgRef}
        width={SIZE} height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ overflow: 'visible' }}
      >
        {/* Background arc */}
        <path
          d={arcPath(CX, CY, R, START_DEG, SWEEP_DEG)}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={STROKE}
          strokeLinecap="round"
        />

        {/* Value arc */}
        <path
          id="gs-gauge-val"
          d={valuePath(CX, CY, R, START_DEG, SWEEP_DEG, fraction)}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${color}88)`, transition: 'stroke 0.5s ease' }}
        />

        {/* Tick marks */}
        {tickDegrees.map((deg, i) => (
          <TickMark key={i} cx={CX} cy={CY} r={R} deg={deg} />
        ))}

        {/* Center content */}
        <text
          x={CX} y={CY - 8}
          textAnchor="middle"
          fill={color}
          fontSize="22"
          fontFamily="monospace"
          fontWeight="bold"
          style={{ transition: 'fill 0.5s ease' }}
        >
          {Math.round(powerNow)}
        </text>
        <text x={CX} y={CY + 10} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="9" fontFamily="monospace">
          WATTS
        </text>
        <text
          x={CX} y={CY + 24}
          textAnchor="middle"
          fill={isIdle ? '#E24B4A' : '#39D353'}
          fontSize="8"
          fontFamily="monospace"
          fontWeight="700"
          style={{ transition: 'fill 0.4s ease' }}
        >
          {isIdle ? 'IDLE IMMINENT' : 'ACTIVE'}
        </text>

        {/* Min / max labels */}
        <text x={14} y={SIZE - 4} fill="rgba(255,255,255,0.25)" fontSize="8" fontFamily="monospace">0W</text>
        <text x={SIZE - 14} y={SIZE - 4} textAnchor="end" fill="rgba(255,255,255,0.25)" fontSize="8" fontFamily="monospace">3.6k</text>
      </svg>

      {/* Color legend */}
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        {[['#39D353', '≤1800'], ['#F59E0B', '≤2500'], ['#E24B4A', '≤3600']].map(([c, l]) => (
          <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <span style={{ width: 6, height: 6, background: c, borderRadius: '50%', display: 'inline-block' }} />
            <span style={{ fontSize: 8, fontFamily: 'monospace', color: 'rgba(255,255,255,0.3)' }}>{l}W</span>
          </span>
        ))}
      </div>
    </div>
  );
}
