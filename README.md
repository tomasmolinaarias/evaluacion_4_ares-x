# ARES-X · Rover de exploración planetaria con IA híbrida

Prototipo académico (Inteligencia Artificial Aplicada): un rover simulado que decide con una **red neuronal**,
**lógica difusa** y un **algoritmo genético**, bajo un supervisor de seguridad.

> **Archivo a ejecutar: [`ARES_X.ipynb`](ARES_X.ipynb)** — es el único archivo que hay que subir a Colab.

## Cómo ejecutarlo

1. Abre [Google Colab](https://colab.research.google.com) → **Archivo → Subir cuaderno** → `ARES_X.ipynb`.
2. **Entorno de ejecución → Cambiar tipo de entorno de ejecución → CPU**.
3. **Entorno de ejecución → Ejecutar todas**. La primera celda instala lo que falte.

El notebook es autocontenido: trae todo el código y, al ejecutarse, genera sus evidencias en `exports/`.
La interfaz está en la sección **10. Centro de Control**. En pantallas angostas, el botón **MISIÓN** abre el panel
de configuración y **«··· Más»** contiene «Elegir en el mapa».

**Semilla de demostración: 7** (Marte, escenario accidentado). La instalación local, los límites del modelo y el
registro de supuestos están en [`src/README.md`](src/README.md).

## Qué hay en el repositorio

| Ubicación | Para qué |
|---|---|
| **`ARES_X.ipynb`** | **El archivo que se ejecuta.** Trae todo el código. |
| `src/` | Código fuente (`ares_x/`), pruebas (`tests/`), evidencias (`exports/`), guías e instaladores para ejecutar en un computador. **No hace falta para Colab.** |

Dentro de `src/` hay dos notebooks auxiliares que **no** son el principal:
`ARES_X_demo.ipynb` (atajo local que abre solo la interfaz) y `ARES_X_ejecutado.ipynb` (copia ya ejecutada, como
evidencia de que corrió sin errores).

## Video de la demostración

- OneDrive: https://inacapmailcl-my.sharepoint.com/:f:/g/personal/victor_molina40_inacapmail_cl/IgCiaCNdp5cXSK-NyHZ2rF6JAXfRUyFWinqWPiOWA76U-2k?e=wja4iG
- Google Drive: https://drive.google.com/drive/folders/16J4fm3_I4FF0HF-DPyw3NpRRPWe1EjMk?usp=sharing
