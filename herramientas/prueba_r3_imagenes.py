"""Inspección reproducible de las capturas reales, sin paquetes de imagen."""
import json
import struct
import zlib
from pathlib import Path

BASE = Path(__file__).resolve().parent


def leer_png(path):
    datos = path.read_bytes()
    assert datos[:8] == b"\x89PNG\r\n\x1a\n", path
    assert datos[12:16] == b"IHDR", path
    ancho, alto, bits, color, _, _, entrelazado = struct.unpack_from(">IIBBBBB", datos, 16)
    assert bits == 8 and color in (2, 6) and entrelazado == 0
    cursor, comprimido = 8, bytearray()
    while cursor < len(datos):
        cantidad = struct.unpack_from(">I", datos, cursor)[0]
        tipo = datos[cursor + 4:cursor + 8]
        contenido = datos[cursor + 8:cursor + 8 + cantidad]
        if tipo == b"IDAT":
            comprimido.extend(contenido)
        cursor += cantidad + 12
    canales = 3 if color == 2 else 4
    paso = ancho * canales
    raw = zlib.decompress(comprimido)
    salida, previo, cursor = [], bytearray(paso), 0
    for _ in range(alto):
        filtro = raw[cursor]
        fila = bytearray(raw[cursor + 1:cursor + 1 + paso])
        cursor += paso + 1
        for i in range(paso):
            a = fila[i - canales] if i >= canales else 0
            b = previo[i]
            c = previo[i - canales] if i >= canales else 0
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
            fila[i] = (fila[i] + predictor) & 255
        salida.append(bytes(fila))
        previo = fila
    return ancho, alto, canales, salida


def miniatura(imagen):
    ancho, alto, canales, filas = imagen
    escala = " .,:;irsXA253hMHGS#9B&@"
    resultado = []
    for y in range(32):
        linea = []
        for x in range(90):
            fila, i = filas[int((y + .5) * alto / 32)], int((x + .5) * ancho / 90) * canales
            luz = (fila[i] * 2126 + fila[i + 1] * 7152 + fila[i + 2] * 722) / 10000
            linea.append(escala[int(luz / 256 * len(escala))])
        resultado.append("".join(linea))
    return "\n".join(resultado)


def main():
    resumen = []
    for cuerpo in ["Marte", "Europa", "Jupiter", "Marte_cerca", "Jupiter_cerca"]:
        antes = leer_png(BASE / f"prueba_r3_{cuerpo}_antes.png")
        despues = leer_png(BASE / f"prueba_r3_{cuerpo}.png")
        assert antes[:3] == despues[:3]
        ancho, alto, canales, filas = antes
        cambios, suma = 0, 0
        for a, b in zip(filas, despues[3]):
            for i in range(0, len(a), canales):
                delta = max(abs(a[i + j] - b[i + j]) for j in range(3))
                cambios += delta > 3
                suma += delta
        fila = {"cuerpo": cuerpo, "resolucion": [ancho, alto], "pixeles_cambiados": cambios,
                "fraccion_cambiada": cambios / (ancho * alto), "delta_medio": suma / (ancho * alto)}
        resumen.append(fila)
        print(json.dumps(fila, ensure_ascii=False))
        if cuerpo == "Jupiter":
            print("JUPITER ANTES (luminancia):\n" + miniatura(antes))
            print("JUPITER DESPUES (luminancia):\n" + miniatura(despues))
    (BASE / "prueba_r3_imagenes.json").write_text(json.dumps(resumen, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
