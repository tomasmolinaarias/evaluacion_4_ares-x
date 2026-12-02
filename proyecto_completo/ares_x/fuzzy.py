"""Controlador difuso Mamdani interpretable para el rover ARES-X."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

N_UNIVERSO = 201


def trap(x, a, b, c, d):
    """Función trapezoidal; valores no numéricos o NaN pertenecen a 0."""
    x = np.asarray(x, dtype=float)
    with np.errstate(invalid="ignore", divide="ignore"):
        izquierda = (x - a) / (b - a) if b > a else np.ones_like(x)
        derecha = (d - x) / (d - c) if d > c else np.ones_like(x)
        izquierda = np.where(x < a, 0.0, izquierda)
        derecha = np.where(x > d, 0.0, derecha)
        pertenencia = np.clip(np.minimum(izquierda, derecha), 0.0, 1.0)
    pertenencia = np.where((x >= b) & (x <= c), 1.0, pertenencia)
    return np.where(np.isfinite(x), pertenencia, 0.0)


def tri(x, a, b, c):
    """Función triangular."""
    return trap(x, a, b, b, c)


@dataclass
class VariableDifusa:
    nombre: str
    rango: Tuple[float, float]
    terminos: Dict[str, Tuple[str, tuple]]

    def mu(self, termino: str, x):
        tipo, parametros = self.terminos[termino]
        return trap(x, *parametros) if tipo == "trap" else tri(x, *parametros)

    def membresias(self, x: float) -> Dict[str, float]:
        return {termino: float(self.mu(termino, x)) for termino in self.terminos}

    @property
    def universo(self) -> np.ndarray:
        return np.linspace(self.rango[0], self.rango[1], N_UNIVERSO)


@dataclass
class Regla:
    id: str
    antecedentes: List[Tuple[str, Sequence[str]]]
    consecuentes: Dict[str, str]
    descripcion: str


def _reglas_base() -> List[Regla]:
    reglas = []
    combinaciones = (
        (("bajo", "baja", "rapida"), ("bajo", "media", "moderada"), ("bajo", "alta", "lenta")),
        (("medio", "baja", "moderada"), ("medio", "media", "lenta"), ("medio", "alta", "lenta")),
        (("alto", "baja", "lenta"), ("alto", "media", "parar"), ("alto", "alta", "parar")),
    )
    numero = 1
    for riesgo, fila in zip(("bajo", "medio", "alto"), combinaciones):
        for incertidumbre, consecuente in zip(("baja", "media", "alta"), fila):
            _, _, velocidad = consecuente
            antecedentes = [("riesgo", [riesgo]), ("incertidumbre", [incertidumbre])]
            if velocidad == "rapida":   # la orden rápida exige además que el peligro conocido no esté cerca
                antecedentes.append(("distancia", ["media", "lejos"]))
            reglas.append(Regla(
                f"R{numero}", antecedentes,
                {"velocidad": velocidad, **({"cautela": {"medio": "media", "alto": "alta"}[riesgo]} if riesgo != "bajo" else {})},
                f"Malla base riesgo {riesgo} × incertidumbre {incertidumbre}: velocidad {velocidad}; cubre todo el "
                f"espacio de entradas válidas para que siempre exista una orden de velocidad; con riesgo medio/alto la cautela sigue al riesgo.",
            ))
            numero += 1
    extras = [
        ([('riesgo', ['alto']), ('distancia', ['cerca'])], {"velocidad": "parar", "cautela": "alta"}, "Riesgo alto y distancia cerca: velocidad parar ante un barranco cercano."),
        ([('distancia', ['cerca'])], {"velocidad": "lenta", "cautela": "alta"}, "Peligro conocido a menos de ~5 m (una celda): avanzar lento aunque el destino parezca seguro, porque la clasificación puede fallar."),
        ([('bateria', ['critica'])], {"velocidad": "lenta", "retorno": "alta"}, "Batería crítica: velocidad lenta y retorno alta para conservar energía y volver a base."),
        ([('inclinacion', ['fuerte']), ('distancia', ['media'])], {"velocidad": "lenta"}, "Inclinación fuerte y distancia media: velocidad lenta para cruzar el desnivel con margen."),
        ([('bateria', ['alta']), ('inclinacion', ['plana']), ('distancia', ['lejos']), ('riesgo', ['bajo'])], {"velocidad": "rapida"}, "Batería alta, inclinación plana, distancia lejos y riesgo bajo: velocidad rápida al estar despejado el trayecto."),
        ([('temperatura', ['caliente'])], {"velocidad": "lenta", "cautela": "alta"}, "Temperatura caliente: velocidad lenta y cautela alta para proteger la electrónica."),
        ([('incertidumbre', ['alta'])], {"cautela": "alta"}, "Incertidumbre alta: cautela alta porque la estimación del entorno es poco fiable."),
        ([('bateria', ['baja'])], {"retorno": "alta"}, "Batería baja: retorno alta para evitar quedarse sin energía lejos de base."),
        ([('bateria', ['media'])], {"retorno": "media"}, "Batería media: retorno media para equilibrar exploración y autonomía."),
        ([('bateria', ['alta'])], {"retorno": "baja"}, "Batería alta: retorno baja porque queda autonomía suficiente para continuar."),
        ([('riesgo', ['bajo']), ('temperatura', ['normal'])], {"cautela": "baja"}, "Riesgo bajo con electrónica a temperatura normal: cautela baja."),
        ([('temperatura', ['fria'])], {"cautela": "media"}, "Interior frío: cautela media (baterías y lubricantes rinden menos)."),
        ([('inclinacion', ['media']), ('riesgo', ['bajo'])], {"velocidad": "moderada", "cautela": "media"}, "Inclinación media en terreno de riesgo bajo: limitar a velocidad moderada (no sube la velocidad cuando el riesgo ya pide frenar)."),
        ([('inclinacion', ['fuerte'])], {"velocidad": "lenta", "cautela": "alta"}, "Inclinación fuerte: velocidad lenta y cautela alta para reducir riesgo de vuelco."),
    ]
    for antecedentes, consecuentes, descripcion in extras:
        reglas.append(Regla(f"R{numero}", antecedentes, consecuentes, descripcion))
        numero += 1
    return reglas


ENTRADAS = {
    "distancia": VariableDifusa("distancia", (0, 20), {
        "cerca": ("trap", (0, 0, 2, 5)), "media": ("tri", (3, 8, 13)), "lejos": ("trap", (10, 15, 20, 20)),
    }),
    "bateria": VariableDifusa("bateria", (0, 100), {
        "critica": ("trap", (0, 0, 10, 20)), "baja": ("tri", (10, 25, 45)),
        "media": ("tri", (35, 55, 75)), "alta": ("trap", (65, 80, 100, 100)),
    }),
    "inclinacion": VariableDifusa("inclinacion", (0, 45), {
        "plana": ("trap", (0, 0, 5, 12)), "media": ("tri", (8, 17, 26)), "fuerte": ("trap", (20, 30, 45, 45)),
    }),
    "temperatura": VariableDifusa("temperatura", (-80, 120), {
        "fria": ("trap", (-80, -80, -30, -10)), "normal": ("trap", (-20, 0, 40, 60)),
        "caliente": ("trap", (50, 70, 120, 120)),
    }),
    "riesgo": VariableDifusa("riesgo", (0, 1), {
        "bajo": ("trap", (0, 0, .15, .35)), "medio": ("tri", (.2, .45, .7)), "alto": ("trap", (.55, .75, 1, 1)),
    }),
    "incertidumbre": VariableDifusa("incertidumbre", (0, 1), {
        "baja": ("trap", (0, 0, .2, .4)), "media": ("tri", (.25, .5, .75)), "alta": ("trap", (.6, .8, 1, 1)),
    }),
}
SALIDAS = {
    "velocidad": VariableDifusa("velocidad", (0, 1), {
        "parar": ("trap", (0, 0, .05, .15)), "lenta": ("tri", (.1, .3, .5)),
        "moderada": ("tri", (.35, .55, .75)), "rapida": ("trap", (.65, .85, 1, 1)),
    }),
    "cautela": VariableDifusa("cautela", (0, 1), {
        "baja": ("trap", (0, 0, .2, .4)), "media": ("tri", (.3, .5, .7)), "alta": ("trap", (.6, .8, 1, 1)),
    }),
    "retorno": VariableDifusa("retorno", (0, 1), {
        "baja": ("trap", (0, 0, .2, .4)), "media": ("tri", (.3, .5, .7)), "alta": ("trap", (.6, .8, 1, 1)),
    }),
}
REGLAS = _reglas_base()
SALIDA_SIN_REGLAS = {"velocidad": 0.0, "cautela": 1.0, "retorno": 1.0}


class FuzzyController:
    def __init__(self, reglas: Optional[List[Regla]] = None):
        self.reglas = list(REGLAS if reglas is None else reglas)

    def inferir(self, **x) -> Dict:
        entradas = {nombre: x.get(nombre, np.nan) for nombre in ENTRADAS}
        membresias = {nombre: variable.membresias(entradas[nombre]) for nombre, variable in ENTRADAS.items()}
        activadas = []
        agregados = {nombre: np.zeros(N_UNIVERSO) for nombre in SALIDAS}
        universos = {nombre: variable.universo for nombre, variable in SALIDAS.items()}
        for regla in self.reglas:
            grados = [max(membresias[variable][termino] for termino in terminos)
                      for variable, terminos in regla.antecedentes]
            grado = min(grados) if grados else 0.0
            if grado <= 0:
                continue
            activadas.append({
                "id": regla.id, "grado": round(float(grado), 4),
                "consecuentes": dict(regla.consecuentes), "descripcion": regla.descripcion,
            })
            for salida, termino in regla.consecuentes.items():
                conjunto = SALIDAS[salida].mu(termino, universos[salida])
                agregados[salida] = np.maximum(agregados[salida], np.minimum(grado, conjunto))
        resultados, sin_reglas = {}, []
        for nombre, agregado in agregados.items():
            area = float(agregado.sum())
            if area <= 1e-12:
                resultados[nombre] = SALIDA_SIN_REGLAS[nombre]
                sin_reglas.append(nombre)
            else:
                resultados[nombre] = float(np.dot(universos[nombre], agregado) / area)
        return {
            "entradas": entradas,
            "membresias": membresias,
            "reglas_activadas": activadas,
            "salidas": resultados,
            "sin_reglas": sin_reglas,
            "agregados": {nombre: agregado.tolist() for nombre, agregado in agregados.items()},
        }

    def barrido(self, variable: str, valores, **fijas) -> List[Dict]:
        if variable not in ENTRADAS:
            raise KeyError(variable)
        return [self.inferir(**{**fijas, variable: valor}) for valor in valores]

    def describir_regla(self, id: str) -> str:
        for regla in self.reglas:
            if regla.id == id:
                etiquetas = {"bateria": "batería", "inclinacion": "inclinación", "rapida": "rápida", "critica": "crítica"}
                condiciones = " Y ".join(
                    f"{etiquetas.get(nombre, nombre)} {' o '.join(etiquetas.get(t, t) for t in terminos)}"
                    for nombre, terminos in regla.antecedentes
                ) if regla.antecedentes else "siempre"
                consecuentes = " y ".join(
                    f"{etiquetas.get(nombre, nombre)} {etiquetas.get(termino, termino)}"
                    for nombre, termino in regla.consecuentes.items()
                )
                return f"SI {condiciones} ENTONCES {consecuentes}."
        raise KeyError(id)
