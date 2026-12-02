@echo off
REM Abre JupyterLab con la demo del Centro de Control 3D.
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Primero ejecuta instalar.bat & pause & exit /b 1)
.venv\Scripts\python -m jupyter lab ARES_X_demo.ipynb
