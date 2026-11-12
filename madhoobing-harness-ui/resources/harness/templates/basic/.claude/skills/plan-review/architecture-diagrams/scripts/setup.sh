#!/usr/bin/env bash
# Architecture Diagrams - Setup Script
# Creates the Python venv inside the project, at .factory/state/architecture-diagrams/.venv,
# and installs the dependencies there. Nothing is installed globally. Run it from the project.

set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# The project is the nearest folder above the current one that has .factory/.
ROOT="$PWD"
while [ ! -d "${ROOT}/.factory" ] && [ "${ROOT}" != "/" ]; do ROOT="$(dirname "${ROOT}")"; done
if [ ! -d "${ROOT}/.factory" ]; then
    echo "ERROR: no .factory folder at or above ${PWD}. Run this from inside the project."
    exit 1
fi
VENV_DIR="${ROOT}/.factory/state/architecture-diagrams/.venv"

echo "=== Architecture Diagrams Setup ==="
echo "Skill directory: ${SKILL_DIR}"

# --- Check system dependency: graphviz binary ---
if ! command -v dot &>/dev/null; then
    echo ""
    echo "ERROR: Graphviz is not installed (the 'dot' command is missing)."
    echo ""
    echo "Install it with:"
    echo "  Ubuntu/Debian:  sudo apt install graphviz"
    echo "  macOS:          brew install graphviz"
    echo "  RHEL/Fedora:    sudo dnf install graphviz"
    echo ""
    exit 1
fi
echo "✓ Graphviz found: $(dot -V 2>&1)"

# --- Check Python ---
PYTHON=""
for candidate in python3 python; do
    if command -v "$candidate" &>/dev/null; then
        PYTHON="$candidate"
        break
    fi
done

if [ -z "$PYTHON" ]; then
    echo "ERROR: Python 3.7+ is required but not found."
    exit 1
fi
echo "✓ Python found: $(${PYTHON} --version)"

# --- Create virtual environment ---
if [ ! -d "${VENV_DIR}" ]; then
    echo "Creating virtual environment..."
    mkdir -p "$(dirname "${VENV_DIR}")"
    ${PYTHON} -m venv "${VENV_DIR}"
    echo "✓ Virtual environment created at ${VENV_DIR}"
else
    echo "✓ Virtual environment already exists"
fi

# --- Activate and install ---
source "${VENV_DIR}/bin/activate"
echo "Installing Python dependencies..."
pip install --quiet --upgrade pip
pip install --quiet -r "${SKILL_DIR}/requirements.txt"

echo ""
echo "✓ All dependencies installed"
echo ""

# --- Verify installation ---
python -c "import diagrams; print(f'✓ diagrams {diagrams.__version__} ready')" 2>/dev/null || \
    python -c "import diagrams; print('✓ diagrams package ready')"
python -c "import graphviz; print(f'✓ graphviz Python binding ready')"

echo ""
echo "=== Setup Complete ==="
echo ""
echo "Usage:"
echo "  python3 ${SKILL_DIR}/scripts/generate.py <diagram.py> --outformat svg --output-dir .factory/plans"
