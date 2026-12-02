"""Registro explicable de la misión y exportación CSV/JSON."""
from __future__ import annotations

import json
import os
import platform
import sys
from typing import Dict, List

import numpy as np
import pandas as pd


def _entorno() -> Dict[str, str]:
    """Versiones del entorno de ejecución, para reproducibilidad (RF-12)."""
    import sklearn
    return dict(python=sys.version.split()[0], numpy=np.__version__, pandas=pd.__version__,
                sklearn=sklearn.__version__, plataforma=platform.platform())


def _json_default(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return None if not np.isfinite(o) else float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    if isinstance(o, (set, tuple)):
        return list(o)
    return str(o)


def _limpiar(o):
    """NaN/inf → None para que el JSON sea válido (RFC 8259)."""
    if isinstance(o, float):
        return o if np.isfinite(o) else None
    if isinstance(o, dict):
        return {k: _limpiar(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_limpiar(v) for v in o]
    return o


class MissionLogger:
    def __init__(self):
        self.registros: List[Dict] = []
        self.eventos: List[Dict] = []
        self.planes: List[Dict] = []

    def registrar(self, rec: Dict) -> None:
        self.registros.append(rec)

    def plano(self) -> pd.DataFrame:
        filas = []
        for r in self.registros:
            nn = r.get("rna") or {}
            fz = r.get("difuso") or {}
            filas.append(dict(
                paso=r["paso"], estado=r["estado"], fila=r["pos"][0], col=r["pos"][1], accion=r["accion"],
                codigo=r.get("codigo"), es_noche=r.get("es_noche"), temp_int_c=r.get("temp_int_c"),
                mecanico_pct=r.get("mecanico_pct"),
                proximidad_m=((r.get("telemetria") or {}).get("proximidad_m") or {}).get("valor"),
                vibracion_ms2=((r.get("telemetria") or {}).get("vibracion_ms2") or {}).get("valor"),
                temp_ext_c=((r.get("telemetria") or {}).get("temp_ext_c") or {}).get("valor"),
                destino=r.get("destino"), meta=r.get("meta"), velocidad=r.get("velocidad"),
                bateria_wh=r["bateria_wh"], bateria_pct_medida=r.get("bateria_pct_medida"),
                camara_ok=r["sensores"]["camara_ok"], lidar_ok=r["sensores"]["lidar_ok"],
                imu_ok=r["sensores"]["imu_ok"], bateria_sensor_ok=r["sensores"]["bateria_ok"],
                comunicaciones_ok=r["sensores"]["comunicaciones_ok"],
                rna_pred=nn.get("pred_nombre"), rna_confianza=nn.get("confianza"), rna_riesgo=nn.get("riesgo"),
                rna_p_precipicio=(nn.get("probs") or [None] * 5)[4],
                difuso_vel=(fz.get("salidas") or {}).get("velocidad"),
                difuso_retorno=(fz.get("salidas") or {}).get("retorno"),
                difuso_cautela=(fz.get("salidas") or {}).get("cautela"),
                difuso_distancia_m=(fz.get("entradas") or {}).get("distancia"),
                difuso_reglas=";".join(f"{a['id']}:{a['grado']}" for a in fz.get("reglas_activadas", [])),
                difuso_sin_reglas=";".join(fz.get("sin_reglas", [])),
                plan_id=r.get("plan_id"), plan_orden=";".join(r.get("plan_orden") or []),
                plan_fitness=r.get("plan_fitness"), motivos=";".join(r.get("motivos", [])),
                vetos=";".join(r.get("vetos", [])), eventos=";".join(e["evento"] for e in r.get("eventos", [])),
                ciencia=r["ciencia"], energia_paso_wh=r.get("energia_paso_wh"), carga_paso_wh=r.get("carga_paso_wh"),
                t_decision_ms=r.get("t_decision_ms"), explicacion=r["explicacion"]))
        return pd.DataFrame(filas)

    def exportar(self, carpeta: str, prefijo: str = "traza", meta: Dict = None) -> Dict[str, str]:
        os.makedirs(carpeta, exist_ok=True)
        csv = os.path.join(carpeta, f"{prefijo}.csv")
        js = os.path.join(carpeta, f"{prefijo}.json")
        self.plano().to_csv(csv, index=False)
        with open(js, "w", encoding="utf-8") as fh:
            json.dump(_limpiar(dict(meta=dict(meta or {}, entorno=_entorno()), eventos=self.eventos, planes=self.planes,
                                    pasos=self.registros)),
                      fh, ensure_ascii=False, indent=1, default=_json_default)
        return dict(csv=csv, json=js)
