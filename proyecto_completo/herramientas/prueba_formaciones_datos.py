"""Genera únicamente los mundos de prueba ausentes, desde serializar_mundo real."""
import json
from pathlib import Path
from ares_x import Mission, MissionConfig
from ares_x.vista3d import serializar_mundo

NOMBRES = {
    'Marte': 'Marte', 'Titan': 'Titán', 'Europa': 'Europa', 'Io': 'Ío',
    'Encelado': 'Encélado', 'Triton': 'Tritón', 'Luna': 'Luna', 'Mercurio': 'Mercurio',
    'Calisto': 'Calisto', 'Ceres': 'Ceres', 'Pluton': 'Plutón', 'Venus': 'Venus',
    'Tierra': 'Tierra', 'Ganimedes': 'Ganímedes', 'Jupiter': 'Júpiter',
    'Saturno': 'Saturno', 'Urano': 'Urano', 'Neptuno': 'Neptuno',
}
for archivo, planeta in NOMBRES.items():
    ruta = Path(__file__).parent / f'prueba_mundo_{archivo}.json'
    if ruta.exists():
        print('CONSERVADO', ruta)
        continue
    modo = 'sonda' if archivo in {'Jupiter', 'Saturno', 'Urano', 'Neptuno'} else 'rover'
    m = Mission(MissionConfig(planeta=planeta, semilla=7, modo=modo), percepcion=object())
    ruta.write_text(json.dumps(serializar_mundo(m), ensure_ascii=False), encoding='utf-8')
    print('GENERADO', ruta, m.cfg.modo)
