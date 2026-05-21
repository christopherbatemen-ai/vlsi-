import React, { useMemo, useState, useRef } from 'react';

function confToColor(conf) {
  const c = Math.round((conf ?? 0) * 100);
  if (c >= 96) return '#39D353';
  if (c >= 86) return '#86EFAC';
  if (c >= 76) return '#F97316';
  if (c >= 51) return '#F59E0B';
  return '#1A1A1A';
}

export default function ConfidenceHeatmap({ history }) {
  // history: array of { confidence, state, tick } — newest first
  const [tooltip, setTooltip] = useState(null);
  const tipRef = useRef(null);

  const COLS = 10;
  const ROWS = 6;
  const TOTAL = COLS * ROWS;

  // Pad / trim to exactly 60 cells; newest top-left
  const cells = useMemo(() => {
    const base = (history || []).slice(0, TOTAL);
    while (base.length < TOTAL) base.push(null);
    return base;
  }, [history, TOTAL]);

  return (
    <div style={{ padding: '8px 0 0 0', position: 'relative' }}>
      {/* Title */}
      <div style={{
        fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.08em',
        color: 'rgba(255,255,255,0.5)', marginBottom: 8,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span>
          <span style={{ color: '#39D353', marginRight: 5 }}>■</span>
          CONFIDENCE HEATMAP — LAST 60 PREDICTIONS
        </span>
        {/* Legend */}
        <span style={{ display: 'flex', gap: 8 }}>
          {[['#1A1A1A', '0–50'], ['#F59E0B', '51–75'], ['#F97316', '76–85'], ['#86EFAC', '86–95'], ['#39D353', '96+']].map(([c, l]) => (
            <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ width: 8, height: 8, background: c, display: 'inline-block', border: '1px solid rgba(255,255,255,0.1)' }} />
              <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)' }}>{l}</span>
            </span>
          ))}
        </span>
      </div>

      {/* Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${COLS}, 1fr)`,
        gap: 2,
        position: 'relative',
      }}>
        {cells.map((cell, i) => {
          const color = cell ? confToColor(cell.confidence) : '#111';
          const confPct = cell ? Math.round((cell.confidence ?? 0) * 100) : 0;
          return (
            <div
              key={i}
              onMouseEnter={(e) => {
                if (!cell) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setTooltip({ cell, x: rect.left, y: rect.top, i });
              }}
              onMouseLeave={() => setTooltip(null)}
              style={{
                height: 18,
                background: color,
                border: '1px solid rgba(255,255,255,0.05)',
                transition: 'background 0.5s ease, transform 0.15s ease',
                cursor: cell ? 'crosshair' : 'default',
                borderRadius: 2,
                boxShadow: cell && confPct >= 86 ? `0 0 4px ${color}66` : 'none',
              }}
            />
          );
        })}
      </div>

      {/* Tooltip */}
      {tooltip && tooltip.cell && (
        <div
          ref={tipRef}
          style={{
            position: 'fixed',
            left: tooltip.x + 12,
            top: tooltip.y - 36,
            background: 'rgba(10,10,20,0.95)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: 6,
            padding: '5px 10px',
            fontSize: 10,
            fontFamily: 'monospace',
            color: '#fff',
            zIndex: 999,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
          }}
        >
          <span style={{ color: 'rgba(255,255,255,0.5)' }}>
            Sample #{(tooltip.cell.tick ?? 0).toString().padStart(4, '0')}
          </span>
          {' | '}
          <span style={{ color: confToColor(tooltip.cell.confidence), fontWeight: 700 }}>
            Conf: {Math.round((tooltip.cell.confidence ?? 0) * 100)}%
          </span>
          {' | '}
          <span style={{ color: tooltip.cell.state === 'Idle_Imminent' ? '#E24B4A' : '#39D353' }}>
            {tooltip.cell.state ?? 'Unknown'}
          </span>
        </div>
      )}
    </div>
  );
}
