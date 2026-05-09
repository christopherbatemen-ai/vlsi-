# GRIDSENSE·CORE — Frontend
**Build:** GS-CORE-0.4.1  
**Stack:** React 18 · CSS Modules · Canvas API  
**Font:** VT323 (dot-matrix) + Share Tech Mono  
**Palette:** #FFFFFF · #000000 · #FF0000  

---

## Quick Start (M2 Mac)

```bash
cd gridsense-core
npm install
npm start
```

Opens at `http://localhost:3000`

---

## Component Architecture

```
App.js
├── ThemeContext.js        ← Global Light/Dark state provider
├── useDataStream.js       ← Data hook (WebSocket simulation)
└── components/
    ├── Header.jsx          ← Status bar + mode toggle
    ├── DataStream.jsx      ← Left sidebar: scrolling raw data table
    ├── PatternScanner.jsx  ← Top: canvas bar scanner (Block 3)
    └── PredictionChart.jsx ← Bottom: power prediction horizon (Block 4)
```

---

## Wiring to Python FastAPI Backend

In `useDataStream.js`, replace the `setInterval` simulation with a real WebSocket:

```js
useEffect(() => {
  const ws = new WebSocket('ws://localhost:8000/ws');

  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    // msg shape:
    // {
    //   ts: "00367",
    //   voltage: 230.60,
    //   amperage: 13.76,
    //   patternId: "P4" | "-",
    //   isAlert: false,
    //   powerActual: 3173.3,
    //   powerPredicted: 3180.0,
    //   gatingActive: false,
    //   latencyMs: 0.63
    // }

    setTick(prev => prev + 1);
    setLatency(msg.latencyMs);
    setPowerNow(msg.powerActual);
    setStreamRows(prev => [msg, ...prev].slice(0, 220));
    setActualBuf(prev => [...prev.slice(1), msg.powerActual]);
    setPredictBuf(prev => [...prev.slice(1), msg.powerPredicted]);

    if (msg.gatingActive) {
      // push a new gating window at the right edge
    }
  };

  return () => ws.close();
}, []);
```

---

## Theming

The `ThemeProvider` sets `data-theme="dark"` or `"light"` on `<html>`.  
All colors use CSS custom properties (`--bg`, `--fg`, `--red`, etc.) — zero interpolation.

---

## Gating Windows

The `gatingWindows` array passed to `PredictionChart` is:
```js
[{ start: 0.035, end: 0.09 }, { start: 0.875, end: 0.96 }]
```
Values are fractional (0–1) positions along the X axis.  
When your Python backend sends a `"7ms Idle"` signal, append a new window to this array.

---

## Build for Production

```bash
npm run build
# Output in /build — deploy anywhere (nginx, Vercel, etc.)
```
