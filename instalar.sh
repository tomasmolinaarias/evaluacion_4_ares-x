#!/usr/bin/env bash
# Linux/macOS: crea .venv e instala dependencias (Python >= 3.10).
set -e
cd "$(dirname "$0")"
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m ipykernel install --user --name ares-x --display-name "ARES-X (.venv)"
echo "Listo. Abre la demo con: .venv/bin/jupyter lab ARES_X_demo.ipynb"
