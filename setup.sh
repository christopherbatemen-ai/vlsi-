#!/usr/bin/env bash
# ── GridSense Core — Ollama Setup Script ───────────────────────────────
# Sets up the fine-tuned Llama model in Ollama for local inference.
# Usage:  chmod +x setup.sh && ./setup.sh

set -euo pipefail

# ── Colors ─────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color
BOLD='\033[1m'

print_step()  { echo -e "\n${CYAN}[STEP]${NC} $1"; }
print_ok()    { echo -e "${GREEN}  ✓${NC} $1"; }
print_warn()  { echo -e "${YELLOW}  ⚠${NC} $1"; }
print_fail()  { echo -e "${RED}  ✗${NC} $1"; }
print_info()  { echo -e "  ${BOLD}→${NC} $1"; }

echo -e "${BOLD}"
echo "╔══════════════════════════════════════════════════════════╗"
echo "║          GRIDSENSE·CORE — Ollama Setup v0.4.1           ║"
echo "║        Preemptive Clock Gating · Llama Inference        ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ── Step 1: Check Ollama installation ──────────────────────────────────
print_step "Checking Ollama installation..."

if command -v ollama &> /dev/null; then
    OLLAMA_VERSION=$(ollama --version 2>&1 | head -1)
    print_ok "Ollama is installed: ${OLLAMA_VERSION}"
else
    print_fail "Ollama is NOT installed."
    echo ""
    echo -e "  ${BOLD}Install Ollama:${NC}"
    echo -e "  ${CYAN}macOS:${NC}   brew install ollama"
    echo -e "  ${CYAN}or:${NC}      curl -fsSL https://ollama.com/install.sh | sh"
    echo -e "  ${CYAN}website:${NC} https://ollama.com/download"
    echo ""
    echo -e "  After installing, run: ${BOLD}ollama serve${NC}"
    echo -e "  Then re-run this script: ${BOLD}./setup.sh${NC}"
    exit 1
fi

# ── Step 2: Verify Ollama server is running ────────────────────────────
print_step "Checking if Ollama server is running..."

if curl -s http://localhost:11434/api/version > /dev/null 2>&1; then
    print_ok "Ollama server is running on port 11434"
else
    print_warn "Ollama server is not running. Attempting to start..."
    # Start ollama serve in the background
    ollama serve > /dev/null 2>&1 &
    OLLAMA_PID=$!
    sleep 3

    if curl -s http://localhost:11434/api/version > /dev/null 2>&1; then
        print_ok "Ollama server started (PID: $OLLAMA_PID)"
    else
        print_fail "Could not start Ollama server."
        echo -e "  Please start it manually: ${BOLD}ollama serve${NC}"
        exit 1
    fi
fi

# ── Step 3: Verify model files exist ───────────────────────────────────
print_step "Verifying model files in ./gridsense_ollama/..."

MODEL_DIR="$SCRIPT_DIR/gridsense_ollama"
REQUIRED_FILES=("model.safetensors" "config.json" "tokenizer.json" "tokenizer_config.json")
MISSING=0

for f in "${REQUIRED_FILES[@]}"; do
    if [ -f "$MODEL_DIR/$f" ]; then
        SIZE=$(du -sh "$MODEL_DIR/$f" 2>/dev/null | cut -f1)
        print_ok "$f ($SIZE)"
    else
        print_fail "Missing: $f"
        MISSING=$((MISSING + 1))
    fi
done

if [ $MISSING -gt 0 ]; then
    print_fail "$MISSING required file(s) missing from gridsense_ollama/"
    exit 1
fi

# ── Step 4: Check Modelfile ────────────────────────────────────────────
print_step "Checking Modelfile..."

if [ -f "$SCRIPT_DIR/Modelfile" ]; then
    print_ok "Modelfile found"
else
    print_fail "Modelfile not found in project root"
    echo -e "  Expected at: ${BOLD}$SCRIPT_DIR/Modelfile${NC}"
    exit 1
fi

# ── Step 5: Create model in Ollama ─────────────────────────────────────
print_step "Creating model 'gridsense' in Ollama (this may take a few minutes)..."
print_info "Importing safetensors → GGUF conversion..."

if ollama create gridsense -f "$SCRIPT_DIR/Modelfile" 2>&1; then
    print_ok "Model 'gridsense' created successfully"
else
    print_fail "Failed to create model"
    echo -e "  Try running manually: ${BOLD}ollama create gridsense -f Modelfile${NC}"
    exit 1
fi

# ── Step 6: Verify model is registered ─────────────────────────────────
print_step "Verifying model registration..."

if ollama list 2>/dev/null | grep -q "gridsense"; then
    print_ok "Model 'gridsense' is registered in Ollama"
    ollama list 2>/dev/null | grep "gridsense" | while read -r line; do
        print_info "$line"
    done
else
    print_fail "Model not found in 'ollama list'"
    exit 1
fi

# ── Step 7: Test inference ─────────────────────────────────────────────
print_step "Running test inference..."
TEST_PROMPT="Analyze the following power sequence and predict the time-to-idle horizon for preemptive clock gating.
Sequence: [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0]"

print_info "Prompt: Sequence: [188.1, 186.2, 172.4, 158.0, 130.5, 95.2, 52.1, 21.0]"

START_TIME=$(python3 -c "import time; print(time.time())")
TEST_OUTPUT=$(ollama run gridsense "$TEST_PROMPT" 2>&1)
END_TIME=$(python3 -c "import time; print(time.time())")
ELAPSED=$(python3 -c "print(f'{(${END_TIME} - ${START_TIME}) * 1000:.1f}')")

if [ -n "$TEST_OUTPUT" ]; then
    print_ok "Inference completed in ${ELAPSED}ms"
    echo ""
    echo -e "  ${BOLD}Model output:${NC}"
    echo -e "  ${GREEN}$TEST_OUTPUT${NC}"
    echo ""

    # Check if output matches expected format
    if echo "$TEST_OUTPUT" | grep -qE "State: (Idle_Imminent|Active)"; then
        print_ok "Output format matches expected pattern ✓"
    else
        print_warn "Output format does not match expected pattern"
        print_info "Expected: State: Idle_Imminent | Horizon: 7ms | Confidence: 0.93"
        print_info "The model may need further fine-tuning for exact format compliance"
    fi
else
    print_fail "No output received from model"
    exit 1
fi

# ── Done ───────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}${BOLD}║              SETUP COMPLETE · ALL SYSTEMS GO             ║${NC}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  ${BOLD}Next steps:${NC}"
echo -e "  1. Start the backend:  ${CYAN}python3 backend.py${NC}"
echo -e "  2. Start the frontend: ${CYAN}cd vlsi && npm start${NC}"
echo -e "  3. Open dashboard:     ${CYAN}http://localhost:3000${NC}"
echo ""
