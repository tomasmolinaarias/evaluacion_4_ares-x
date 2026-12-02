"""Inspección de PNG reales: colores, zonas visibles y hoja de contacto, sin IA externa."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

BASE = Path(__file__).resolve().parent
CASOS = ['Marte_amanecer', 'Marte_mediodia', 'Marte_atardecer', 'Jupiter_aurora', 'Titan_lluvia', 'Pluton_nieve']


def main():
    resultados = []
    hoja = Image.new('RGB', (1100, 1200), '#101018')
    dibujar = ImageDraw.Draw(hoja)
    for k, caso in enumerate(CASOS):
        ruta = BASE / f'prueba_r4_{caso}.png'
        imagen = Image.open(ruta).convert('RGB')
        a = np.asarray(imagen).astype(float)
        cielo = a[50:int(imagen.height * .4)]
        rojo, verde, azul = (cielo[:, :, i] for i in range(3))
        azules = (azul > rojo * 1.06) & (azul > verde * 1.03) & (azul > 50)
        verdes = (verde > rojo * 1.3) & (verde > azul * 1.08) & (verde > 50)
        violetas = (azul > verde * 1.14) & (rojo > verde * 1.12) & (azul > 50)
        brillo = np.mean(a, axis=2)
        resultado = {'caso': caso, 'resolucion': imagen.size, 'bytes': ruta.stat().st_size,
                     'cielo_rgb_medio': cielo.mean(axis=(0, 1)).round(2).tolist(),
                     'cielo_azul': int(azules.sum()), 'aurora_verde': int(verdes.sum()),
                     'aurora_violeta': int(violetas.sum()), 'negro_fraccion': float((brillo < 3).mean())}
        resultados.append(resultado)
        mini = imagen.resize((550, 370))
        x, y = (k % 2) * 550, (k // 2) * 400
        hoja.paste(mini, (x, y + 25))
        dibujar.text((x + 8, y + 6), caso, fill='white')
        # Mapa cromático legible por terminal: B azul, G verde, V violeta, o cálido, . oscuro.
        thumb = np.asarray(imagen.resize((76, 23))).astype(float)
        lineas = []
        for fila in thumb:
            linea = ''
            for r, g, b in fila:
                linea += ('G' if g > r * 1.3 and g > b * 1.08 and g > 50 else
                          'V' if b > g * 1.14 and r > g * 1.12 and b > 50 else
                          'B' if b > r * 1.06 and b > g * 1.03 and b > 50 else
                          'o' if r > b * 1.3 and r > 80 else
                          '.' if max(r, g, b) < 35 else ':' if max(r, g, b) < 110 else '+')
            lineas.append(linea)
        print(json.dumps(resultado, ensure_ascii=False))
        print('\n'.join(lineas))
    hoja.save(BASE / 'prueba_r4_contacto.png')
    (BASE / 'prueba_r4_imagenes.json').write_text(json.dumps(resultados, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
