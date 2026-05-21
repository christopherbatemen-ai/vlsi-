# GridSense Core — What You See on the Dashboard

This document explains every visible element on the dashboard screen in plain language.
No code. No frameworks. Just what each thing is, what it shows, and why it matters.

---

## Overview of the Screen (Top → Bottom)

```
┌──────────────────────────────────────────────────────────┐
│  1. TOP HEADER BAR           (metrics + buttons)         │
│  2. KEYBOARD SHORTCUTS BAR   (thin hint strip)           │
│  3. LIVE TICKER BAR          (session stats)             │
├────────────────┬─────────────────────────────────────────┤
│                │  4. AI PATTERN DETECTION (bar chart)    │
│  LEFT PANEL    │  5. CONFIDENCE HEATMAP  (grid)          │
│  Data Stream   │  6. POWER PREDICTION + POWER GAUGE      │
│  Table         │  7. MANUAL PREDICT                      │
│                │  8. MODEL SCORECARD                     │
└────────────────┴─────────────────────────────────────────┘
```

---

## 1. Top Header Bar

The black bar across the very top. It shows the live status of the system at all times.

---

### `GRIDSENSE·CORE`
The name of the project. Shown in the top-left with a red square `■` before it.

---

### `MODEL  LLAMA-M2-INFERENCE`
Which AI model is running. This is a Llama language model that was trained specifically to recognize chip power patterns. It runs locally on your Mac's M2 chip — no internet needed.

---

### `LATENCY  0.03 MS`  *(shown in red)*
How fast the AI makes a single prediction. **0.03 milliseconds** is the target hardware speed. This is the key technical achievement of the project — the AI is fast enough to act 7ms before the chip goes idle.

---

### `STREAM  LIVE`  *(with blinking red dot)*
Whether the dashboard is receiving live data from the backend right now.
- **LIVE** + blinking red dot = data is flowing in real-time
- **OFFLINE** = the stream is stopped or backend is not reachable

---

### `STATE  ACTIVE` or `STATE  IDLE_IMMINENT`
The AI's current prediction about the chip:
- **ACTIVE** *(green)* — The chip is working normally, drawing full power
- **IDLE_IMMINENT** *(red)* — The AI has detected the chip is about to go idle in the next ~7ms. Clock gating fires NOW.

---

### `T  000752`
The tick counter — how many AI predictions have been made since the stream started. Increments every 500ms.

---

### `BUILD  GS-CORE-0.4.1`
The version number of the dashboard software.

---

### Buttons (right side of header)

| Button | What it does |
|--------|-------------|
| `LIGHT / DARK` | Switches the whole dashboard between light and dark colour theme |
| `▶ START` / `⏹ STOP` | Starts or stops the live data stream. When stopped, charts freeze but don't reset |
| `⬇ EXPORT CSV` | Downloads all predictions made this session as a spreadsheet file |
| `⚡ POWER ANALYSIS` | Opens a pop-up window comparing how much power is used WITH vs WITHOUT GridSense |
| `📄 REPORT` | Generates and downloads a complete HTML report of this session |

---

## 2. Keyboard Shortcuts Bar

The thin strip just below the header buttons showing:

```
[Space] Pause/Resume    [E] Export CSV    [P] Power Analysis    [R] Report
```

These are keyboard shortcuts so you don't have to reach for the buttons. Press `Space` to pause the stream, `E` to download the CSV, etc.

---

## 3. Live Ticker Bar

The thin green stats strip below the shortcut bar. All numbers update live every second.

| Stat | What it means |
|------|--------------|
| **TOTAL SAMPLES** | How many AI predictions have been made this session |
| **IDLE EVENTS** | How many times the AI predicted the chip was about to go idle |
| **AVG HORIZON** | On average, how many milliseconds early the AI detected idle (e.g., `17ms` means AI detected idle 17ms before it happened) |
| **POWER SAVED** | Estimated energy saved in kilowatt-hours by preemptive gating vs doing nothing |
| **FALSE GATES PREVENTED** | Times the AI correctly held off a prediction that would have been wrong |
| **UPTIME** | How long the dashboard has been running (`00:07:56` = 7 minutes 56 seconds) |
| **CO₂ REDUCTION** | Carbon saved in grams, based on India's power grid emission factor |

---

## 4. AI Pattern Detection Bar Chart

The tall oscilloscope-style chart in the upper-right area.

**What you see:**
- Hundreds of thin vertical bars packed side by side
- Each bar = one power reading from the chip

**What the colours mean:**
- **White/Black bars** — Normal. Chip is working hard (running FFT computations, drawing 2500–3500 Watts)
- **Red bars** — Alert. The AI has spotted the distinctive "power cliff" shape — the chip is rapidly dropping toward idle

**The text above the chart:**
- `STATUS: ACTIVE` or `STATUS: IDLE_IMMINENT · 7MS` — current AI verdict
- `CONF 0.72` — how confident the AI is (0 to 1). 0.9+ means very sure.

**In plain terms:** This chart is like an EKG for the chip. When it goes all-red on the right side, the AI has seen the heartbeat slowing down and is about to cut the clock.

---

## 5. Confidence Heatmap

The coloured grid of 60 small rectangles directly below the bar chart.

**What it is:** A history of the last 60 AI predictions. Each box = one prediction.

**Reading it:**
- Top-left = most recent prediction
- Bottom-right = oldest prediction
- The grid fills left-to-right, top-to-bottom as time passes

**Colours:**

| Colour | What it means |
|--------|--------------|
| Dark grey | AI was unsure (0–50% confidence) — noisy, hard to read signal |
| Yellow | Moderate confidence (51–75%) — signal is there but weak |
| Orange | Good confidence (76–85%) — clear pattern forming |
| Light green | High confidence (86–95%) — AI is sure |
| Bright green | Very high confidence (96–100%) — AI is completely certain |

**Hover over any box** → a tooltip shows: `Sample #0042 | Conf: 94% | Idle_Imminent`

**What healthy looks like:** Alternating bands of orange/yellow (active periods) and bright green (idle detection periods). This proves the AI is actually tracking the chip's cycle, not guessing randomly.

---

## 6. Power Prediction Chart

The line chart that takes up most of the center area.

**Two lines:**
- **Solid line** (white in dark mode) = the actual power the chip is drawing right now, live from the sensor
- **Dashed red line** = what the AI *predicted* the power would be

**The red shaded zone (gating window):**
When the AI predicts idle is approaching, a translucent red rectangle appears on the right side of the chart, labelled `GATING · 7MS`. This is the window where the clock is being cut — 7 milliseconds before the chip actually reaches idle.

**P_NOW value** (top right of chart area): The current power reading in Watts. For example: `P_NOW 2243.6`

**Why this chart matters:** If the dashed predicted line closely follows the solid actual line, the AI has learned the chip's behaviour well. The closer they match, the better the model.

---

## 7. Power Gauge (Circular Dial)

The round speedometer-style gauge on the right side, next to the prediction chart.

**What it shows:** The current chip power consumption as a dial.

**How to read it:**
- The coloured arc fills up proportionally to how much power is being used
- A nearly-full arc = chip working hard at ~3500W
- A small arc = chip is idle at ~1800W or less

**Colour zones:**
| Arc colour | Power range | Meaning |
|------------|------------|---------|
| Green | Under 1800W | Chip is idle or near-idle |
| Yellow | 1800–2500W | Chip is in transition |
| Red/Orange | 2500–3600W | Chip fully active, high power draw |

**Center of the gauge:**
- Big number = current watts (e.g., `2264`)
- `WATTS` label below
- `ACTIVE` or `IDLE IMMINENT` state — colour-coded green or red

---

## 8. Manual Predict Panel

The input box near the bottom labelled `MANUAL PREDICT`.

**What it does:** Lets you type in your own power readings and ask the AI what it thinks.

**How to use:**
1. The box has pre-filled values: `188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0`
2. These 8 numbers are a classic declining power curve (chip winding down)
3. Click `PREDICT`
4. Below the box you'll see the AI's response:

```
STATE    Active        HORIZON  N/A     CONFIDENCE  0.757    LATENCY  0.034ms
RAW      State: Active | Horizon: N/A | Confidence: 0.76
```

- **STATE** — What the AI predicted (Active or Idle_Imminent)
- **HORIZON** — How many ms before idle (only shown when idle is predicted)
- **CONFIDENCE** — How sure the AI is (0 to 1)
- **LATENCY** — How fast the AI responded
- **RAW** — The exact text the model returned before parsing

---

## 9. Model Performance Scorecard

The stats panel below the Manual Predict box, titled `MODEL PERFORMANCE SCORECARD`.

**What it tracks:** How accurately the AI model is predicting idle events across the entire session.

| Metric | What it means in plain English |
|--------|-------------------------------|
| **ACCURACY** | Out of every prediction made, what % were correct overall |
| **TRUE POSITIVES** | How many times the AI said "idle coming" and it WAS coming — correct alarms |
| **FALSE POSITIVES** | How many times the AI said "idle coming" but the chip stayed active — false alarms |
| **TRUE NEGATIVES** | How many times the AI said "still active" and the chip really was active — correct silence |
| **PRECISION** | Of all the "idle" alarms fired, what % were real? (measures false alarm rate) |
| **RECALL** | Of all the actual idle events that happened, what % did the AI catch? (measures miss rate) |
| **F1 SCORE** | A single combined score balancing Precision and Recall (1.0 = perfect) |
| **AVG LATENCY** | The average AI inference time across this session |

**Each row has a green progress bar** that fills proportionally to the metric value.

**In plain terms:**
- High Accuracy = the model is right most of the time
- High Precision = when it raises an alarm, it's almost always real (few false alarms)
- High Recall = it catches almost every idle event (nothing slips through)
- F1 = if this is close to 1.0, the model is both precise AND catches everything

---

## ⚡ Power Analysis Modal (pop-up)

Opens when you click `⚡ POWER ANALYSIS` in the header.

A full-screen dark glass panel comparing two worlds:

### LEFT PANEL — Without GridSense (red)
What the chip's power profile looks like using the old reactive approach — where the system waits until the chip is ALREADY idle before cutting the clock.

- **FFT Active Power** — The base compute power the chip draws (real live value)
- **Switching Waste** — Extra power wasted from late clock gating (~31% overhead)
- **Idle Power Drain** — Power wasted during the transition period before the clock cuts

**Big red number at bottom** = Total power consumption the old way (~4200–4800W)

### VS (centre divider)
A pulsing green badge showing:
- The savings **percentage** (e.g., `32.4%`)
- The absolute watt reduction (e.g., `~1500W REDUCED`)

### RIGHT PANEL — With GridSense (green)
What the same chip draws when GridSense is running and cutting the clock 7ms early.

- **FFT Active Power** — Same base compute (identical — we can't change the computation itself)
- **Switching Saved** — Dramatically reduced switching waste (AI confidence × gating factor)
- **AI Module Power** — The cost of running the AI itself (~52W fixed)
- **Idle Prediction** — Small overhead for the smart gating logic

**Big green number at bottom** = Total power with GridSense (~3200–3300W)

### AI Graph (bottom of modal)
A purple line chart showing the AI module's own power draw over the last 30 seconds. The Y-axis is 0–100W. Each inference spike = one prediction cycle.

### Formula (very bottom)
```
NET SAVING = 4287W − (3291W + 52W) = ~944W saved per cycle
           = 22.0% net reduction in switching power
```
All numbers are live and update with each backend tick.

---

## Summary Table — Everything at a Glance

| What you see | What it tells you |
|-------------|-------------------|
| Red blinking dot + LIVE | System is connected and receiving data |
| Red bars in bar chart | AI detected idle signature — clock gate firing |
| Green cells in heatmap | High-confidence idle predictions |
| Dashed red line on chart | What the AI predicted power would do |
| Red shaded zone on chart | The active clock gating window |
| Gauge colour orange/red | Chip is working hard |
| Gauge colour green | Chip is idle or nearly idle |
| IDLE_IMMINENT in header | AI is acting RIGHT NOW to save power |
| Scorecard 100% accuracy | Model is predicting correctly so far this session |
| Ticker bar kWh number | Real energy saved by the system |

---

*GridSense Core · Preemptive Clock Gating AI · VLSI Hackathon 2026*
