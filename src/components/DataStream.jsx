import React, { useRef, useEffect } from 'react';
import styles from './DataStream.module.css';

/**
 * DataStream
 *
 * Props:
 *   rows: Array<{ ts: string, voltage: string, amperage: string, patternId: string, isAlert: boolean }>
 *   total: number
 */
export default function DataStream({ rows, total }) {
  const bodyRef = useRef(null);

  // Keep scrolled to top (newest row) without jarring
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [rows]);

  return (
    <aside className={styles.sidebar}>
      <div className={styles.header}>
        <span><span className={styles.bullet}>■</span> DATA STREAM</span>
        <span className={styles.count}>{rows.length}/{total}</span>
      </div>

      <div className={styles.cols}>
        <span>TS</span>
        <span>V (V)</span>
        <span>I (A)</span>
        <span>PTN</span>
      </div>

      <div ref={bodyRef} className={`${styles.body} scroll-hide`}>
        {rows.map((row, i) => (
          <div
            key={i}
            className={`${styles.row} ${row.isAlert ? styles.alert : ''}`}
          >
            <span className={styles.ts}>{row.ts}</span>
            <span className={styles.v}>{row.voltage}</span>
            <span className={styles.a}>{row.amperage}</span>
            <span className={`${styles.pid} ${row.isAlert ? styles.pidAlert : ''}`}>
              {row.patternId}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}
