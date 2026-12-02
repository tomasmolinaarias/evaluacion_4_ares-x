"""Sensores con ruido, fallos y validación de lecturas (supuestos de simulación)."""
from __future__ import annotations

import math
from typing import Dict, Tuple

import numpy as np

from .world import FEAT_STD_GLOBAL, PELIGROSO, World

CAMARA_IDX = [0, 1, 2, 3, 4, 6]   # pendiente (estéreo), rugosidad, albedo, textura, inercia, granularidad
LIDAR_IDX = [5]                   # caída medida (altimetría)
RANGOS_VALIDOS = np.array([[0, 80], [0, 1], [0, 1], [0, 1], [0, 1], [0, 20], [0, 1]], dtype=float)
RUIDO_BASE = 0.35                 # supuesto: fracción de la desviación típica de clase
PROB_GLITCH = 0.01                # supuesto: probabilidad de lectura espuria por sensor y paso

# Telemetría escalar: unidad y rango físico aceptado (fuera de rango, NaN o inf => lectura inválida).
TELEMETRIA = {
    "proximidad_m": ("m", (0.0, 20.0)),        # 0 exacto se considera lectura imposible (sensor tapado)
    "altimetria_m": ("m", (-1000.0, 1000.0)),
    "gradiente_m": ("m", (0.0, 50.0)),
    "inclinacion_deg": ("°", (0.0, 45.0)),
    "vibracion_ms2": ("m/s²", (0.0, 50.0)),
    "temp_ext_c": ("°C", (-273.0, 600.0)),
    "temp_int_c": ("°C", (-150.0, 200.0)),
    "radiacion_msv_h": ("mSv/h", (0.0, 1000.0)),
    "presion_bar": ("bar", (0.0, 200.0)),
    "o2_pct": ("% vol", (0.0, 100.0)),
    "co2_pct": ("% vol", (0.0, 100.0)),
    "so2_ppm": ("ppm", (0.0, 10000.0)),
    "visibilidad": ("0–1", (0.0, 1.0)),
    "visibilidad_m": ("m", (0.0, 1000.0)),
    "bateria_pct": ("%", (0.0, 100.0)),
    "potencia_generacion_w": ("W", (0.0, 1000.0)),
    "odometro_m": ("m", (0.0, 1e6)),
    "rumbo_deg": ("°", (0.0, 360.0)),
    "mecanico_pct": ("%", (0.0, 100.0)),
    "latencia_enlace_s": ("s", (0.0, 1e5)),
}
SENSOR_DE = {"proximidad_m": "proximidad", "inclinacion_deg": "imu", "vibracion_ms2": "imu",
             "temp_ext_c": "termometro", "temp_int_c": "termometro", "bateria_pct": "bateria",
             "altimetria_m": "lidar", "gradiente_m": "lidar"}


def ruido_observacion(features: np.ndarray, rng: np.random.Generator, factor: float = 1.0) -> np.ndarray:
    return features + rng.normal(0.0, RUIDO_BASE * factor * FEAT_STD_GLOBAL, size=features.shape)


def validar_vector(v: np.ndarray, idx) -> bool:
    sub = v[idx]
    lo, hi = RANGOS_VALIDOS[idx, 0], RANGOS_VALIDOS[idx, 1]
    margen = 0.25 * (hi - lo)  # el ruido puede salir levemente del rango físico
    return bool(np.all(np.isfinite(sub)) and np.all(sub >= lo - margen) and np.all(sub <= hi + margen))


def validar_escalar(nombre: str, valor: float) -> bool:
    lo, hi = TELEMETRIA[nombre][1]
    if not (isinstance(valor, (int, float)) and math.isfinite(valor)):
        return False
    if nombre == "proximidad_m" and valor <= 0.0:
        return False
    return lo <= valor <= hi


class SensorSuite:
    """Observa el mundo verdadero y entrega lecturas ruidosas con banderas de validez."""

    def __init__(self, world: World, rng: np.random.Generator):
        self.world = world
        self.rng = rng

    def _glitch(self) -> bool:
        return self.rng.random() < PROB_GLITCH

    def factor_ruido_optico(self) -> float:
        w = self.world
        return w.ruido_extra * (1.5 if w.es_noche else 1.0) / max(w.visibilidad, 0.3) ** 0.5

    def _proximidad_real(self, pos) -> float:
        w, cel = self.world, self.world.cfg.params.tam_celda_m
        peligros = np.argwhere(w.clases >= PELIGROSO)
        dists = [math.hypot(*(np.array(p) - np.array(pos))) for p in peligros if tuple(p) != tuple(pos)]
        dists += [math.hypot(o["pos"][0] - pos[0], o["pos"][1] - pos[1]) for o in w.obstaculos_dinamicos]
        if not dists:
            return 20.0
        return float(min(20.0, max(0.1, min(dists) * cel - cel / 2)))

    def observar(self, pos: Tuple[int, int], estado: Dict) -> Dict:
        w, rng = self.world, self.rng
        r = w.cfg.params.rango_sensor
        celdas, vectores, val_cam, val_lid = [], [], [], []
        cam_fallo = "camara" in w.sensores_fallados
        lid_fallo = "lidar" in w.sensores_fallados
        f_opt = self.factor_ruido_optico()
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                c = (pos[0] + dy, pos[1] + dx)
                if not w.dentro(c):
                    continue
                v = w.features[c] + rng.normal(0.0, RUIDO_BASE * FEAT_STD_GLOBAL)
                v[CAMARA_IDX] = w.features[c][CAMARA_IDX] + rng.normal(0.0, RUIDO_BASE * f_opt * FEAT_STD_GLOBAL[CAMARA_IDX])
                v[LIDAR_IDX] = w.features[c][LIDAR_IDX] + rng.normal(0.0, RUIDO_BASE * w.ruido_extra * FEAT_STD_GLOBAL[LIDAR_IDX])
                if cam_fallo:
                    v[CAMARA_IDX] = np.nan
                elif self._glitch():
                    v[CAMARA_IDX[int(rng.integers(len(CAMARA_IDX)))]] = -999.0
                if lid_fallo:
                    v[LIDAR_IDX] = np.nan
                elif self._glitch():
                    v[LIDAR_IDX] = -999.0
                ok_c, ok_l = validar_vector(v, CAMARA_IDX), validar_vector(v, LIDAR_IDX)
                if not ok_c:
                    v[CAMARA_IDX] = np.nan
                if not ok_l:
                    v[LIDAR_IDX] = np.nan
                celdas.append(c)
                vectores.append(v)
                val_cam.append(ok_c)
                val_lid.append(ok_l)
        tel = self._telemetria(pos, estado)
        return dict(celdas=celdas, X=np.array(vectores), camara_ok=np.array(val_cam), lidar_ok=np.array(val_lid),
                    telemetria=tel,
                    imu_inclinacion_deg=tel["inclinacion_deg"]["valor"], imu_ok=tel["inclinacion_deg"]["valido"],
                    bateria_pct=tel["bateria_pct"]["valor"], bateria_ok=tel["bateria_pct"]["valido"],
                    comunicaciones_ok=w.apagon_pasos == 0)

    def _telemetria(self, pos, e: Dict) -> Dict:
        w, rng, pl = self.world, self.rng, self.world.planeta
        cap = w.cfg.params.bateria_wh
        y, x = pos
        vecinos = [w.elevacion[y + dy, x + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)
                   if w.dentro((y + dy, x + dx))]
        crudo = {
            "proximidad_m": self._proximidad_real(pos) + rng.normal(0, 0.3),
            "altimetria_m": float(w.elevacion[pos]) + rng.normal(0, 0.2),
            "gradiente_m": float(max(vecinos) - min(vecinos)) + abs(rng.normal(0, 0.2)),
            "inclinacion_deg": float(np.clip(w.features[pos][0] + rng.normal(0, 1.5 * w.ruido_extra), 0, 45)),
            "vibracion_ms2": abs(0.05 + 0.3 * float(w.features[pos][1]) + w.vibracion_ms2 + rng.normal(0, 0.05)),
            "temp_ext_c": w.temperatura_ambiente_c() + rng.normal(0, 1.0),
            "temp_int_c": float(e["temp_int_c"]) + rng.normal(0, 0.5),
            "radiacion_msv_h": abs(pl.radiacion_msv_h * (1 + rng.normal(0, 0.1))),
            "presion_bar": abs(pl.presion_bar * (1 + rng.normal(0, 0.01))),
            "o2_pct": abs(pl.o2_pct * (1 + rng.normal(0, 0.02))),
            "co2_pct": abs(pl.co2_pct * (1 + rng.normal(0, 0.02))),
            "so2_ppm": abs(pl.so2_ppm * (1 + rng.normal(0, 0.05))),
            "visibilidad": float(np.clip(w.visibilidad * (0.6 if w.es_noche else 1.0) + rng.normal(0, 0.02), 0, 1)),
            "bateria_pct": float(np.clip(e["bateria_wh"] / cap * 100 + rng.normal(0, 0.5), 0, 100)),
            "potencia_generacion_w": w.potencia_generacion_w(e.get("en_refugio", False)),
            "odometro_m": float(e.get("odometro_m", 0.0)),
            "rumbo_deg": float(e.get("rumbo_deg", 0.0)) % 360,
            "mecanico_pct": float(e.get("mecanico_pct", 100.0)),
            "latencia_enlace_s": (1e5 if w.apagon_pasos else 600.0) + abs(rng.normal(0, 30)),  # supuesto
        }
        # un sensor real satura en el borde de su rango: el ruido no lo saca de él (si no, una lectura de 20 m
        # con ruido positivo se marcaba inválida y el supervisor frenaba sin necesidad)
        for nombre in ("proximidad_m", "radiacion_msv_h", "o2_pct", "co2_pct"):
            lo, hi = TELEMETRIA[nombre][1]
            crudo[nombre] = float(np.clip(crudo[nombre], 0.05 if nombre == "proximidad_m" else lo, hi))
        crudo["visibilidad_m"] = crudo["visibilidad"] * 1000.0
        for nombre in ("proximidad_m", "inclinacion_deg", "temp_int_c"):
            if self._glitch():   # lecturas espurias: 0 (sensor tapado, solo proximidad), NaN o saturación
                opciones = [0.0, float("nan"), float("inf")] if nombre == "proximidad_m" else [float("nan"), float("inf")]
                crudo[nombre] = opciones[int(rng.integers(len(opciones)))]
        tel = {}
        for nombre, valor in crudo.items():
            sensor = SENSOR_DE.get(nombre)
            if sensor and sensor in w.sensores_fallados:
                valor = float("nan")
            ok = validar_escalar(nombre, valor)
            tel[nombre] = dict(valor=float(valor) if ok else float("nan"), crudo=valor, unidad=TELEMETRIA[nombre][0],
                               rango=TELEMETRIA[nombre][1], valido=ok)
        return tel
