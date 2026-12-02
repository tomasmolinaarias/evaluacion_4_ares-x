@echo off
REM Crea el entorno virtual e instala las dependencias de ARES-X (requiere Python 3.10 o superior).
cd /d "%~dp0"
where python >nul 2>nul || (echo No se encontro Python. Instalalo desde https://www.python.org/downloads/ y marca "Add to PATH". & pause & exit /b 1)
if not exist .venv python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -r requirements.txt || (echo Fallo la instalacion. & pause & exit /b 1)
.venv\Scripts\python -m ipykernel install --user --name ares-x --display-name "ARES-X (.venv)"
echo.
echo Listo. Usa ejecutar.bat para abrir el Centro de Control, o verificar.bat para correr las pruebas.
pause
