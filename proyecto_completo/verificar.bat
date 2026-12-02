@echo off
REM Corre las pruebas automaticas (214) y una verificacion rapida de extremo a extremo.
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo Primero ejecuta instalar.bat & pause & exit /b 1)
.venv\Scripts\python -m pytest -q -p no:cacheprovider tests || (pause & exit /b 1)
.venv\Scripts\python verificar.py --rapido
pause
