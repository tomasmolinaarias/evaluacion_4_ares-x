"""Inspección reproducible de los PNG reales, sin instalar bibliotecas.
No sustituye una revisión visual humana; detecta cuadros vacíos y lavados.
"""
import hashlib
import json
import math
from pathlib import Path
import struct
import zlib


def leer_png(ruta):
    datos = ruta.read_bytes()
    assert datos[:8] == b'\x89PNG\r\n\x1a\n'
    offset, comprimido = 8, bytearray()
    w, h, color = 0, 0, 2
    while offset < len(datos):
        largo = struct.unpack('>I', datos[offset:offset + 4])[0]
        tipo = datos[offset + 4:offset + 8]
        bloque = datos[offset + 8:offset + 8 + largo]
        if tipo == b'IHDR':
            w, h, profundidad, color, _, _, entrelazado = struct.unpack('>IIBBBBB', bloque)
            assert profundidad == 8 and color in (2, 6) and entrelazado == 0
        elif tipo == b'IDAT':
            comprimido.extend(bloque)
        offset += largo + 12
    canales = 3 if color == 2 else 4
    bruto = zlib.decompress(comprimido)
    ancho = w * canales
    anterior = bytearray(ancho)
    filas = []
    for y in range(h):
        i = y * (ancho + 1)
        filtro = bruto[i]
        fila = bytearray(bruto[i + 1:i + 1 + ancho])
        for x in range(ancho):
            a = fila[x - canales] if x >= canales else 0
            b = anterior[x]
            c = anterior[x - canales] if x >= canales else 0
            if filtro == 1:
                predictor = a
            elif filtro == 2:
                predictor = b
            elif filtro == 3:
                predictor = (a + b) // 2
            elif filtro == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                predictor = a if pa <= pb and pa <= pc else b if pb <= pc else c
            else:
                assert filtro == 0
                predictor = 0
            fila[x] = (fila[x] + predictor) & 255
        filas.append(fila)
        anterior = fila
    return w, h, canales, filas


def inspeccionar(ruta):
    w, h, canales, filas = leer_png(ruta)
    colores, luces = [], []
    for y in range(175, min(h - 60, 800), 3):
        for x in range(12, w - 20, 3):
            rgb = filas[y][x * canales:x * canales + 3]
            colores.append(tuple(rgb))
            luces.append(sum(rgb) / 3)
    media = sum(luces) / len(luces)
    desviacion = math.sqrt(sum((v - media) ** 2 for v in luces) / len(luces))
    quemados = sum(all(c > 248 for c in rgb) for rgb in colores) / len(colores)
    assert desviacion > 8, f'Cuadro vacío o plano: {ruta}'
    assert quemados < 0.1, f'Cuadro lavado: {ruta}'
    resultado = dict(archivo=str(ruta), ancho=w, alto=h,
                     sha256=hashlib.sha256(ruta.read_bytes()).hexdigest(),
                     luminancia_media=media, desviacion=desviacion,
                     proporcion_blanco_saturado=quemados)
    print(json.dumps(resultado, ensure_ascii=False))
    if 'toma_' in ruta.stem:
        rampa = ' .,:;ox%#@'
        for y in range(180, min(h - 60, 800), 28):
            linea = ''
            for x in range(12, w - 20, 18):
                rgb = filas[y][x * canales:x * canales + 3]
                valor = sum(rgb) / 3
                linea += rampa[min(len(rampa) - 1, int(valor / 256 * len(rampa)))]
            print(linea)
    return resultado


if __name__ == '__main__':
    rutas = sorted(Path('herramientas').glob('prueba_cine_*.png'))
    assert len(rutas) >= 6
    resultados = [inspeccionar(p) for p in rutas]
    assert len({r['sha256'] for r in resultados}) == len(resultados)
    Path('herramientas/prueba_cine_imagenes.json').write_text(
        json.dumps(resultados, indent=2, ensure_ascii=False) + '\n')
    print(f'PNG inspeccionados: {len(resultados)}; distintos, con contraste y sin lavado global.')
