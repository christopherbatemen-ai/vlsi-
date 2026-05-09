# GridSense Core

GridSense Core is a dashboard that predicts power usage patterns and shows when the system is about to go idle, so it can save energy (preemptive clock-gating). It uses a local AI model to make these predictions in real-time.

---

## 🚀 How to Run the Project

Follow these simple steps to run the application on your computer.

### Step 1: Install Prerequisites

You need three things installed on your computer before starting:
1. **Python** (version 3.9 or higher): Download from [python.org](https://www.python.org/downloads/)
2. **Node.js**: Download from [nodejs.org](https://nodejs.org/)
3. **Ollama**: Download from [ollama.com](https://ollama.com/) (This runs the AI model locally)

### Step 2: Download the Code

Open your **Terminal** (on Mac) or **Command Prompt/PowerShell** (on Windows) and type:

```bash
git clone https://github.com/christopherbatemen-ai/vlsi-.git
cd vlsi-
```

### Step 3: Start the AI Model (Ollama)

Before running the application, make sure Ollama is running in the background. Open a new Terminal window and run:

```bash
ollama serve
```

Leave this terminal window open.

### Step 4: Start the Backend (FastAPI)

The backend is the brain of the app. Open a new Terminal window, navigate to the project folder, and run:

**On Mac/Linux:**
```bash
# Create a virtual environment
python3 -m venv venv

# Activate it
source venv/bin/activate

# Install the required packages
pip install -r requirements.txt

# Start the server
python backend.py
```

**On Windows:**
```cmd
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python backend.py
```

*The backend will now be running at `http://localhost:8000`.*

### Step 5: Start the Frontend (React)

The frontend is the visual dashboard. Open a final Terminal window, navigate to the project folder, and run:

```bash
# Install required packages
npm install

# Start the dashboard
npm start
```

*Your browser should automatically open to `http://localhost:3000`. If it doesn't, click the link!*

---

## 🧠 How It Works (For Non-Technical Users)

GridSense Core works by constantly measuring power usage (like checking the heart rate of a computer chip). 

1. **The Backend (The Engine):** Generates real-time power data and feeds it to the AI.
2. **The AI Model (Ollama):** Looks at the recent power numbers and asks, *"Is this computer about to go to sleep?"* If yes, it predicts *when* (e.g., in 15 milliseconds) and with how much *confidence* (e.g., 95% sure).
3. **The Frontend (The Dashboard):** Takes all this data and turns it into a beautiful, easy-to-read chart. It shows you the live power usage, the AI's prediction, and the exact window of time where we can save energy by shutting things off early.

It has two modes:
- **Ollama Mode:** Uses a real, local AI to make predictions.
- **Smart Mock Mode:** If your computer is low on storage or Ollama isn't installed, it falls back to a clever math formula that perfectly mimics the AI, so your dashboard never breaks during a presentation!

---

## 📚 Further Reading

For a detailed, technical breakdown of the architecture, see the included documentation:
[docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md)
