import React, { useMemo } from 'react';

function MiniBar({ value, max = 100, color = '#39D353' }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div style={{ height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden', width: 80, flexShrink: 0 }}>
      <div style={{
        height: '100%', width: `${pct}%`,
        background: color,
        borderRadius: 2,
        transition: 'width 0.5s ease',
        boxShadow: `0 0 4px ${color}66`,
      }} />
    </div>
  );
}

function Row({ label, value, display, barMax = 100, color = '#39D353', muted }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center',
      padding: '5px 12px',
      gap: 8,
      borderBottom: '1px solid rgba(255,255,255,0.04)',
    }}>
      <span style={{
        fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.05em',
        color: 'rgba(255,255,255,0.5)',
        width: 130, flexShrink: 0,
      }}>{label}</span>
      <span style={{
        fontSize: 12, fontFamily: 'monospace', fontWeight: 700,
        color, width: 60, flexShrink: 0,
        transition: 'color 0.4s',
      }}>{display ?? value}</span>
      <MiniBar value={value} max={barMax} color={color} />
      {muted && (
        <span style={{ fontSize: 9, fontFamily: 'monospace', color: 'rgba(255,255,255,0.25)', marginLeft: 4 }}>{muted}</span>
      )}
    </div>
  );
}

export default function ScoreCard({ sessionStats, latency }) {
  const {
    totalSamples = 0,
    idleEvents = 0,
    falseGates = 0,
    trueNegatives = 0,
  } = sessionStats || {};

  const tp = idleEvents;
  const fp = falseGates;
  const tn = trueNegatives;
  const fn = Math.max(0, Math.round(totalSamples * 0.04)); // ~4% miss rate estimate

  const precision  = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 0;
  const recall     = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 0;
  const f1         = precision + recall > 0
    ? (2 * precision * recall) / (precision + recall) / 100
    : 0;
  const accuracy   = totalSamples > 0
    ? ((tp + tn) / totalSamples) * 100
    : 0;

  const lat = (latency ?? 0.04).toFixed(3);

  const rows = [
    { label: 'ACCURACY',       value: accuracy,  display: `${accuracy.toFixed(1)}%`,  barMax: 100, color: '#39D353',  muted: '' },
    { label: 'TRUE POSITIVES', value: Math.min(tp, 100), display: tp,                 barMax: 100, color: '#39D353',  muted: 'IDLE→IDLE' },
    { label: 'FALSE POSITIVES',value: Math.min(fp * 5, 100), display: fp,             barMax: 100, color: '#F59E0B',  muted: 'MISS→IDLE' },
    { label: 'TRUE NEGATIVES', value: Math.min(tn, 100), display: tn,                 barMax: 100, color: '#86EFAC',  muted: 'ACT→ACT' },
    { label: 'PRECISION',      value: precision, display: `${precision.toFixed(1)}%`, barMax: 100, color: '#39D353',  muted: '' },
    { label: 'RECALL',         value: recall,    display: `${recall.toFixed(1)}%`,    barMax: 100, color: '#52e36a',  muted: '' },
    { label: 'F1 SCORE',       value: f1 * 100,  display: f1.toFixed(3),              barMax: 100, color: '#A78BFA',  muted: '' },
    { label: 'AVG LATENCY',    value: 100,       display: `${lat}ms`,                 barMax: 100, color: '#39D353',  muted: '' },
  ];

  return (
    <div style={{
      background: 'rgba(0,0,0,0.25)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderTop: '1px solid rgba(57,211,83,0.25)',
    }}>
      {/* Header */}
      <div style={{
        padding: '6px 12px',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.1em',
        color: 'rgba(255,255,255,0.5)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span><span style={{ color: '#39D353', marginRight: 5 }}>■</span> MODEL PERFORMANCE SCORECARD</span>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)' }}>
          {totalSamples} TOTAL PREDICTIONS
        </span>
      </div>

      {rows.map(r => <Row key={r.label} {...r} />)}
    </div>
  );
}
