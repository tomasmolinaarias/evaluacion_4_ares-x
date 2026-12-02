# ARES-X — Guía rápida para el profesor

Rover autónomo de exploración planetaria con IA híbrida (RNA + lógica difusa + algoritmo genético + supervisor de
seguridad). Simulación académica ficticia. Pauta: «Caso_Uso_Rover_IA_Hibrida_Evaluacion.pdf».

## Qué abrir

| Quiero… | Abrir |
|---|---|
| Ejecutar todo (Google Colab, CPU gratis, sin subir otros archivos) | `ARES_X.ipynb` → Entorno de ejecución → Ejecutar todo (≈10 min local; más en Colab) |
| Ver el notebook ya ejecutado, con resultados | `ARES_X_ejecutado.ipynb` |
| Probar solo el Centro de Control 3D | `ARES_X_demo.ipynb` (necesita internet para Three.js) |
| Ver dónde se cumple cada requisito de la pauta | `TRAZABILIDAD.md` |
| Leer resultados, decisiones y limitaciones | `INFORME.md` |
| Ver comparación con el prototipo inicial y mejoras realizadas | `INFORME_REVISION_MEJORAS.md` |
| Revisar el código | `ares_x/` (`fuzzy.py`, `genetic.py`, `perception.py`, `supervisor.py`…) |

## Ejecución local (Windows)

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m pytest -q -p no:cacheprovider tests   # 220 pruebas
.venv\Scripts\python verificar.py --rapido                    # verificación de punta a punta, ≈1 min
.venv\Scripts\jupyter lab                                     # abrir ARES_X_demo.ipynb
```

## Preparar Google Colab

1. En Colab, abre **Entorno de ejecución → Cambiar tipo de entorno de ejecución** y selecciona **CPU** (no hace falta GPU).
2. Carga `ARES_X.ipynb` y elige **Entorno de ejecución → Ejecutar todas**.
3. La primera celda instala automáticamente las dependencias que falten, activa el gestor de widgets de Colab y muestra las versiones detectadas. Acepta la instalación si Colab solicita confirmación.
4. La escena 3D requiere conexión a internet para descargar Three.js; si no carga, el resto de la simulación Python sigue disponible.

El notebook es autocontenido: no subas `ares_x/` ni `tests/` por separado. El experimento completo puede tardar más en Colab que en la ejecución local. Para probar la versión actualizada del rover, ejecuta `ARES_X.ipynb`; `ARES_X_ejecutado.ipynb` es la copia con salidas de la ejecución del 01-12-2026.

## Cómo ver moverse al rover

1. En **Misión**, deja seleccionado el diseño **ESCARABAJO-6** (es el predeterminado; también hay ARAÑA-6 y MANTA-3) y pulsa **Iniciar misión**.
2. Pulsa **Un paso** para avanzar una decisión, o **▶ Play** para avanzar automáticamente. El rover sigue el plan de la IA hacia los objetivos científicos; no se teletransporta al hacer clic.
3. **Editar terreno · barranco** activa el modo de edición: haz clic en una celda para agregar un barranco; selecciona un barranco y luego otra celda para moverlo. Esto cambia el terreno, no crea un destino. Después pulsa **Un paso** o **Play** para que los sensores lo detecten y el plan se recalcule.
4. **Elegir en el mapa** abre un mapa 2D: con un clic marcas un **destino científico** (aparece como ◆ cian) o agregas/mueves un barranco. El destino no controla al rover: entra al plan, el AG replanifica (`motivo: objetivo U1 marcado por el operador`), la RNA aporta el riesgo del terreno para A\*, el difuso fija la velocidad y el supervisor puede vetar.
5. Si parece detenido, mira la pestaña **Telemetría** o **Bitácora**: puede estar esperando por una regla de seguridad, haber llegado a un objetivo o no tener ruta segura. La explicación muestra el motivo.

## Dónde está cada técnica (RF de la pauta)

- **RNA**: `ares_x/perception.py` — MLP 32-16, probabilidades, confianza, métricas y baselines (`exports/rna_metricas.json`).
- **Difuso**: `ares_x/fuzzy.py` — Mamdani, 6 entradas, 3 salidas, 23 reglas justificadas.
- **AG**: `ares_x/genetic.py` — viajero + mochila de muestras + mochila de instrumentos; operaciones por generación registradas.
- **Integración y seguridad**: `ares_x/supervisor.py` — reglas S1–S16 con código de motivo.
- **Evidencia experimental**: `exports/` (480 misiones: 4 escenarios × 20 semillas × 6 políticas; 0 violaciones en el híbrido y las ablaciones, 2 caídas en la línea base de distancia).

## Integrantes y declaración de uso de IA

- Integrantes / aportes individuales: **completar aquí** → _______________________
- Declaración de uso de IA generativa: ver `INFORME.md` §6 (código, pruebas y documentación generados con asistentes
  de IA y verificados por ejecución real; cada integrante debe poder explicar una predicción RNA, una regla difusa
  y una operación genética).

## Entorno de ejecución (un clic)

| Archivo | Para qué sirve |
|---|---|
| `instalar.bat` (Windows) / `instalar.sh` (Linux/macOS) | Crea `.venv` e instala `requirements.txt`; registra el kernel «ARES-X (.venv)» |
| `ejecutar.bat` | Abre JupyterLab con `ARES_X_demo.ipynb` (Centro de Control 3D) |
| `verificar.bat` | Corre las 220 pruebas y la verificación rápida |
| `environment.yml` | Alternativa con conda: `conda env create -f environment.yml` |
| `requirements-lock.txt` | Versiones exactas verificadas (opcional) |

Requiere Python 3.10 o superior. Sin GPU, claves ni cuentas.

## Video de la demostración

- OneDrive: https://inacapmailcl-my.sharepoint.com/:f:/g/personal/victor_molina40_inacapmail_cl/IgCiaCNdp5cXSK-NyHZ2rF6JAXfRUyFWinqWPiOWA76U-2k?e=wja4iG
- Copia en Google Drive: https://drive.google.com/drive/folders/16J4fm3_I4FF0HF-DPyw3NpRRPWe1EjMk?usp=sharing
