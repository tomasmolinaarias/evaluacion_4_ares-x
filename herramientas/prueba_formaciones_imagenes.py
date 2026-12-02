"""Revisa los PNG reales con métricas y miniaturas de luminancia legibles en CLI.
No sustituye una inspección visual humana; evidencia de encuadre y contenido renderizado.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image

base = Path(__file__).parent
resultados = []
for nombre in ['Marte', 'Titan', 'Europa', 'Io', 'Pluton', 'Luna']:
    ruta = base / f'prueba_formaciones_{nombre}.png'
    if not ruta.exists():
        continue
    im = Image.open(ruta).convert('RGB')
    a = np.asarray(im).astype(float)
    centro = a[im.height // 3:im.height * 4 // 5, im.width // 5:im.width * 4 // 5]
    r = dict(cuerpo=nombre, resolucion=list(im.size), bytes=ruta.stat().st_size,
             rgb_central=centro.mean(axis=(0, 1)).round(2).tolist(),
             desviacion_central=round(float(centro.std()), 2),
             negro_fraccion=round(float((a.max(axis=2) < 6).mean()), 4))
    assert im.size == (1280, 900)
    assert centro.std() > 5, f'{nombre}: encuadre plano o negro'
    resultados.append(r)
    print(json.dumps(r, ensure_ascii=False))
    # Recorte central, lejos del rótulo; permite detectar siluetas o suelo vacío.
    mini = im.crop((256, 300, 1024, 720)).convert('L').resize((72, 18))
    niveles = ' .:-=+*#%@'
    for fila in np.asarray(mini):
        print(''.join(niveles[min(9, int(v) * 10 // 256)] for v in fila))
(base / 'prueba_formaciones_imagenes.json').write_text(json.dumps(resultados, indent=2, ensure_ascii=False) + '\n')
