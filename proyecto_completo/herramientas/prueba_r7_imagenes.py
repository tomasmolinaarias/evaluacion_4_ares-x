"""Revisión de PNG reales: panel, ampliaciones y luminancia legible en terminal."""
from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageOps

BASE = Path(__file__).resolve().parent
CASOS = ["Mercurio_dia", "Pluton_dia", "Europa_dia", "Luna_dia", "Marte_dia",
         "Europa_noche", "Europa_eclipse", "Encélado_dia", "Triton_dia"]
ESCALA = " .,:;irsXA253hMHGS#9B&@"


def miniatura(im, ancho=100, alto=30):
    datos = ImageOps.grayscale(im.resize((ancho, alto))).tobytes()
    return "\n".join("".join(ESCALA[v * len(ESCALA) // 256]
                             for v in datos[y * ancho:(y + 1) * ancho]) for y in range(alto))


def main():
    panel = Image.new("RGB", (1100, 3 * 415), "#11151b")
    dibujo = ImageDraw.Draw(panel)
    resumen, texto = [], []
    for i, caso in enumerate(CASOS):
        ruta = BASE / f"prueba_r7_{caso}.png"
        im = Image.open(ruta).convert("RGB")
        assert im.size == (1100, 760), (ruta, im.size)
        x, y = (i % 3) * 366, (i // 3) * 415
        dibujo.text((x + 8, y + 6), caso, fill="white")
        panel.paste(im.resize((360, 249)), (x, y + 28))
        # Se amplía el astro sin alterar la captura original ni inventar píxeles.
        if caso in ("Mercurio_dia", "Pluton_dia"):
            recorte = im.crop((560, 165, 650, 255))
        elif caso in ("Europa_dia", "Luna_dia", "Encélado_dia", "Triton_dia"):
            recorte = im.crop((245, 77, 395, 227))
        elif caso == "Europa_eclipse":
            recorte = im.crop((500, 100, 720, 320))
        elif caso == "Marte_dia":
            recorte = im.crop((230, 120, 270, 160))
        else:
            recorte = im.crop((0, 50, 1100, 410))
        panel.paste(recorte.resize((128, 128)), (x + 8, y + 282))
        pix = list(zip(*(recorte.getchannel(c).tobytes() for c in "RGB")))
        datos = {"caso": caso, "ruta": str(ruta), "resolucion": list(im.size),
                 "max_rgb_recorte": [max(p[k] for p in pix) for k in range(3)],
                 "pixeles_azules_recorte": sum(b > r * 1.2 and b > 35 for r, g, b in pix),
                 "pixeles_claros_recorte": sum(min(p) > 155 for p in pix)}
        resumen.append(datos)
        texto += ["\n" + caso + " (ampliación del PNG real)", miniatura(recorte, 80, 22),
                  json.dumps(datos, ensure_ascii=False)]
    panel.save(BASE / "prueba_r7_panel.png")
    (BASE / "prueba_r7_revision_imagenes.txt").write_text("\n".join(texto) + "\n")
    (BASE / "prueba_r7_revision_imagenes.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=2) + "\n")
    print("\n".join(texto))


if __name__ == "__main__":
    main()
