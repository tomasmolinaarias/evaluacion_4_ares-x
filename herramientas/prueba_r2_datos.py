"""Extrae las apariencias reales sin importar el paquete ni necesitar dependencias."""
import json
from pathlib import Path
import runpy

raiz = Path(__file__).resolve().parents[1]
apariencias = runpy.run_path(str(raiz / 'ares_x' / 'apariencia.py'))['APARIENCIA']
destino = raiz / 'herramientas' / 'prueba_r2_apariencias.json'
destino.write_text(json.dumps(apariencias, ensure_ascii=False), encoding='utf-8')
print(destino)
