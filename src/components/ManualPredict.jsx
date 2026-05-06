import React, { useState, useCallback } from 'react';
import { predictSequence } from '../api';
import styles from './ManualPredict.module.css';

/**
 * ManualPredict
 *
 * A manual test input panel where you can paste a power sequence
 * and hit "Predict" to see the model result instantly.
 */
export default function ManualPredict() {
  const [input, setInput] = useState('188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handlePredict = useCallback(async () => {
    setError(null);
    setResult(null);

    // Parse the input string into an array of floats
    const values = input
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map(Number);

    if (values.some(isNaN) || values.length === 0) {
      setError('Invalid input. Enter comma-separated numbers (e.g., 188.1, 186.2, 172.4)');
      return;
    }

    setLoading(true);
    try {
      const res = await predictSequence(values);
      setResult(res);
    } catch (err) {
      setError(err.message || 'Prediction failed');
    } finally {
      setLoading(false);
    }
  }, [input]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handlePredict();
      }
    },
    [handlePredict]
  );

  const stateColor = result?.state === 'Idle_Imminent' ? 'var(--red)' : '#00cc66';

  return (
    <div className={styles.wrapper}>
      <div className={styles.panelHeader}>
        <span>
          <span className={styles.bullet}>■</span> MANUAL PREDICT
        </span>
        <span className={styles.hint}>ENTER SEQUENCE → PREDICT</span>
      </div>

      <div className={styles.body}>
        <div className={styles.inputRow}>
          <textarea
            className={styles.textarea}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0"
            rows={2}
            spellCheck={false}
          />
          <button
            className={styles.predictBtn}
            onClick={handlePredict}
            disabled={loading}
          >
            {loading ? '···' : 'PREDICT'}
          </button>
        </div>

        {error && <div className={styles.error}>✗ {error}</div>}

        {result && (
          <div className={styles.result}>
            <div className={styles.resultRow}>
              <span className={styles.resultLabel}>STATE</span>
              <span className={styles.resultVal} style={{ color: stateColor }}>
                {result.state}
              </span>
            </div>
            <div className={styles.resultRow}>
              <span className={styles.resultLabel}>HORIZON</span>
              <span className={styles.resultVal}>
                {result.horizon_ms != null ? `${result.horizon_ms}ms` : 'N/A'}
              </span>
            </div>
            <div className={styles.resultRow}>
              <span className={styles.resultLabel}>CONFIDENCE</span>
              <span className={styles.resultVal}>
                {result.confidence != null ? result.confidence.toFixed(4) : 'N/A'}
              </span>
            </div>
            <div className={styles.resultRow}>
              <span className={styles.resultLabel}>LATENCY</span>
              <span className={styles.resultVal}>{result.latency_ms}ms</span>
            </div>
            <div className={styles.rawOutput}>
              <span className={styles.resultLabel}>RAW</span>
              <span className={styles.rawText}>{result.raw_output}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
