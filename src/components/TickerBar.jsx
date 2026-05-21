import React, { useState, useEffect, useRef } from 'react';

const STYLE_ID = 'tickerbar-kf';
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    @keyframes tbBlink { 0%,100%{opacity:1} 50%{opacity:0.3} }
    @keyframes tbSlide { 0%{opacity:0;transform:translateY(-4px)} 100%{opacity:1;transform:translateY(0)} }
  `;
  document.head.appendChild(s);
}

function pad(n, w = 2) { return String(n).padStart(w, '0'); }

function fmtUptime(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export default function TickerBar({ sessionStats }) {
  const [uptimeSecs, setUptimeSecs] = useState(0);
  const startRef = useRef(Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      setUptimeSecs(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const {
    totalSamples = 0,
    idleEvents = 0,
    avgHorizon = 0,
    falseGates = 0,
  } = sessionStats || {};

  // Power saved = idleEvents × 1500W × avgHorizon_ms / 1000 / 3600000 kWh
  // Simplified to something visible for demo: kWh = idleEvents * 1500 * (avgHorizon/1000) / 3600
  const powerSavedKwh = ((idleEvents * 1500 * (avgHorizon / 1000)) / 3600).toFixed(3);
  const co2g = (parseFloat(powerSavedKwh) * 233).toFixed(1); // India grid: 233g CO2/kWh

  const metrics = [
    { label: 'TOTAL SAMPLES', value: String(totalSamples).padStart(6, '0') },
    { label: 'IDLE EVENTS', value: idleEvents },
    { label: 'AVG HORIZON', value: `${avgHorizon.toFixed(1)}ms` },
    { label: 'POWER SAVED', value: `${powerSavedKwh} kWh` },
    { label: 'FALSE GATES PREVENTED', value: falseGates },
    { label: 'UPTIME', value: fmtUptime(uptimeSecs) },
    { label: 'CO₂ REDUCTION', value: `${co2g}g` },
  ];

  return (
    <div style={{
      height: 28,
      background: '#0A0A0A',
      borderBottom: '1px solid rgba(57,211,83,0.15)',
      display: 'flex',
      alignItems: 'center',
      overflowX: 'auto',
      overflowY: 'hidden',
      flexShrink: 0,
      whiteSpace: 'nowrap',
      scrollbarWidth: 'none',
      msOverflowStyle: 'none',
    }}>
      {metrics.map((m, i) => (
        <React.Fragment key={m.label}>
          {i > 0 && (
            <span style={{ color: 'rgba(57,211,83,0.25)', fontSize: 10, margin: '0 6px', fontFamily: 'monospace' }}>|</span>
          )}
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '0 10px',
            fontSize: 10, fontFamily: 'monospace',
          }}>
            <span style={{
              color: '#E24B4A', fontSize: 8,
              animation: m.label === 'UPTIME' ? 'tbBlink 1s infinite' : 'none',
            }}>■</span>
            <span style={{ color: 'rgba(57,211,83,0.5)', letterSpacing: '0.05em' }}>{m.label}:</span>
            <span style={{
              color: '#39D353', fontWeight: 700, letterSpacing: '0.08em',
              animation: 'tbSlide 0.3s ease',
            }}>{m.value}</span>
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}
