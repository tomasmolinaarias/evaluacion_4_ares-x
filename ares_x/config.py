"""Perfiles planetarios, configuración de misión y validación.

Los valores físicos marcados como «referencia» son aproximaciones públicas de uso docente (NASA Science,
«Solar System Temperatures», «Venus: Facts», Planetary Fact Sheet). Todo parámetro operativo del rover y todo
valor marcado «supuesto» es un SUPUESTO DE SIMULACIÓN: no es una especificación de NASA ni de ninguna misión real.
"""
from __future__ import annotations

import math
import random
from dataclasses import asdict, dataclass, field
from typing import Dict, List, Optional

G_EARTH = 9.81


class ConfigError(ValueError):
    """Configuración inválida o físicamente no viable."""


@dataclass(frozen=True)
class PlanetProfile:
    nombre: str
    categoria: str               # rocoso | luna | planeta_enano | gigante_gaseoso | gigante_helado
    gravedad_ms2: float          # referencia
    superficie_solida: bool      # referencia: los gigantes no tienen superficie sólida accesible
    irradiancia_rel: float       # irradiancia relativa a la Tierra (referencia ≈1/d²; supuesto operativo donde se indica)
    temp_dia_c: float            # referencia aproximada (gigantes: nivel ~1 bar)
    temp_noche_c: float          # referencia aproximada
    presion_bar: float           # referencia (gigantes: se opera en el nivel de referencia de 1 bar)
    o2_pct: float                # % vol aproximado de O2 ambiental (referencia)
    co2_pct: float               # % vol aproximado de CO2 (referencia)
    so2_ppm: float               # ppm aproximadas de SO2 (referencia; Venus)
    radiacion_msv_h: float       # supuesto de simulación (orden de magnitud pedagógico)
    fuente_energia: str          # supuesto de simulación: 'solar' o 'rtg'
    corrosivo: bool = False      # Venus: desgaste por ambiente ácido/caliente (supuesto)
    ciclo_dia_noche: bool = True
    advertencias: tuple = ()

    @property
    def es_gigante(self) -> bool:
        return not self.superficie_solida

    def nota_o2(self) -> str:
        return (f"O2 ambiental ≈ {self.o2_pct:g} % vol (referencia). Es concentración AMBIENTAL medida por el sensor "
                "de gases; NO es oxígeno respirable ni almacenado: un rover no tripulado no necesita respirar.")


PLANETAS: Dict[str, PlanetProfile] = {
    "Mercurio": PlanetProfile("Mercurio", "rocoso", 3.70, True, 6.67, 430, -180, 0.0, 0.0, 0.0, 0, 0.10, "solar",
                              advertencias=("Contraste térmico extremo: de día el interior se sobrecalienta (límite "
                                            "de hardware); conviene operar de noche (evento forzar_noche).",)),
    "Venus": PlanetProfile("Venus", "rocoso", 8.87, True, 0.10, 464, 464, 92.0, 0.0, 96.5, 150, 0.0001, "rtg",
                           corrosivo=True, ciclo_dia_noche=False,
                           advertencias=("Solo rover especial hipotético y misión breve: ≈464 °C y ≈92 bar; el "
                                         "interior alcanza el límite térmico en pocas horas y hay desgaste corrosivo.",)),
    "Tierra": PlanetProfile("Tierra", "rocoso", 9.81, True, 1.00, 20, 10, 1.013, 20.9, 0.04, 0, 0.0001, "solar",
                            advertencias=("Banco de calibración terrestre, no exploración planetaria.",)),
    "Luna": PlanetProfile("Luna", "luna", 1.62, True, 1.00, 120, -130, 0.0, 0.0, 0.0, 0, 0.05, "solar"),
    "Marte": PlanetProfile("Marte", "rocoso", 3.71, True, 0.43, -20, -80, 0.006, 0.13, 95.0, 0, 0.03, "solar"),
    "Titán": PlanetProfile("Titán", "luna", 1.35, True, 0.001, -179, -179, 1.5, 0.0, 0.0, 0, 0.0001, "rtg",
                           ciclo_dia_noche=False,
                           advertencias=("Irradiancia muy baja: se usa RTG (supuesto de simulación).",)),
    "Júpiter": PlanetProfile("Júpiter", "gigante_gaseoso", 24.79, False, 0.037, -110, -110, 1.0, 0, 0, 0, 10.0, "rtg",
                             ciclo_dia_noche=False),
    "Saturno": PlanetProfile("Saturno", "gigante_gaseoso", 10.44, False, 0.011, -140, -140, 1.0, 0, 0, 0, 0.1, "rtg",
                             ciclo_dia_noche=False),
    "Urano": PlanetProfile("Urano", "gigante_helado", 8.69, False, 0.0027, -195, -195, 1.0, 0, 0, 0, 0.01, "rtg",
                           ciclo_dia_noche=False),
    "Neptuno": PlanetProfile("Neptuno", "gigante_helado", 11.15, False, 0.0011, -200, -200, 1.0, 0, 0, 0, 0.01, "rtg",
                             ciclo_dia_noche=False),
    # Lunas exteriores: valores físicos de referencia aproximados; radiación, RTG y avisos son supuestos docentes.
    "Ío": PlanetProfile("Ío", "luna", 1.796, True, 0.037, -130, -150, 1e-9, 0, 0, 0, 1000, "rtg",
                          ciclo_dia_noche=False,
                          advertencias=("Radiación extrema cerca de Júpiter; exposición y fuente RTG son supuestos de simulación.",)),
    "Europa": PlanetProfile("Europa", "luna", 1.315, True, 0.037, -160, -170, 1e-12, 0, 0, 0, 200, "rtg",
                             ciclo_dia_noche=False,
                             advertencias=("Superficie helada sobre océano subsuperficial; radiación alta (supuesto de simulación).",)),
    "Ganímedes": PlanetProfile("Ganímedes", "luna", 1.428, True, 0.037, -120, -150, 1e-9, 0, 0, 0, 0.01, "rtg",
                                ciclo_dia_noche=False,
                                advertencias=("Atmósfera de oxígeno extremadamente tenue; generación RTG asumida para la simulación.",)),
    "Calisto": PlanetProfile("Calisto", "luna", 1.235, True, 0.037, -120, -150, 1e-9, 0, 0, 0, 0.001, "rtg",
                              ciclo_dia_noche=False,
                              advertencias=("Superficie antigua muy craterizada; generación RTG asumida para la simulación.",)),
    "Encélado": PlanetProfile("Encélado", "luna", 0.113, True, 0.011, -198, -203, 1e-10, 0, 0, 0, 0.001, "rtg",
                               ciclo_dia_noche=False,
                               advertencias=("Luna helada con géiseres; atmósfera local tenue y RTG supuestos de simulación.",)),
    "Tritón": PlanetProfile("Tritón", "luna", 0.779, True, 0.0011, -235, -237, 1.4e-5, 0, 0, 0, 0.001, "rtg",
                             ciclo_dia_noche=False,
                             advertencias=("Atmósfera tenue dominada por nitrógeno y géiseres; RTG supuesto de simulación.",)),
    "Plutón": PlanetProfile("Plutón", "planeta_enano", 0.62, True, 0.00064, -220, -230, 1e-5, 0, 0.04, 0, 0.001, "rtg",
                             ciclo_dia_noche=False,
                             advertencias=("Atmósfera estacional tenue dominada por N2; fuente RTG y temperaturas operativas simplificadas.",)),
    "Ceres": PlanetProfile("Ceres", "planeta_enano", 0.27, True, 0.13, -38, -100, 0.0, 0, 0, 0, 0.0001, "solar",
                             advertencias=("Cuerpo del cinturón de asteroides; irradiancia ≈1/d² y operación solar son supuestos de simulación.",)),
}

MODOS = ("rover", "sonda")
ESTACIONES = ("auto", "neutra", "verano", "otono", "invierno", "primavera")
NOMBRES_ESTACIONES = {
    "auto": "Automática", "neutra": "Neutra", "verano": "Verano", "otono": "Otoño",
    "invierno": "Invierno", "primavera": "Primavera",
}

# Supuestos de simulación: oblicuidad axial aproximada en grados, solo como escala relativa
# para modular las estaciones educativas; no constituyen datos de efemérides operacionales.
OBLICUIDAD_SUPUESTA_DE_SIMULACION_DEG = {
    "Mercurio": 0.0, "Venus": 177.0, "Tierra": 23.4, "Luna": 0.0, "Marte": 25.2,
    "Titán": 26.7, "Júpiter": 3.1, "Saturno": 26.7, "Urano": 97.8, "Neptuno": 28.3,
    "Ío": 3.1, "Europa": 3.1, "Ganímedes": 3.1, "Calisto": 3.1,
    "Encélado": 26.7, "Tritón": 28.3, "Plutón": 120.0, "Ceres": 4.0,
}


def resolver_estacion(estacion: str, semilla: int) -> str:
    """Resuelve «auto» de forma reproducible sin consumir aleatoriedad de la misión."""
    if estacion != "auto":
        return estacion
    return random.Random(semilla).choice(("verano", "otono", "invierno", "primavera"))


def intensidad_estacional(planeta: str) -> float:
    """Factor aproximado de estación basado en oblicuidad (supuesto de simulación)."""
    angulo = OBLICUIDAD_SUPUESTA_DE_SIMULACION_DEG[planeta] % 180
    angulo = min(angulo, 180 - angulo)
    return min(1.0, math.sin(math.radians(angulo)) / math.sin(math.radians(23.4)))


ESCENARIOS = {
    # Supuestos de simulación: densidades de terreno y eventos programados (paso, evento).
    "llanura": dict(dificultad="facil", densidad_crateres=1, densidad_rocas=0.10, densidad_arena=0.08, eventos=()),
    "accidentado": dict(dificultad="media", densidad_crateres=3, densidad_rocas=0.20, densidad_arena=0.12, eventos=()),
    "tormenta": dict(dificultad="dificil", densidad_crateres=2, densidad_rocas=0.15, densidad_arena=0.10,
                     eventos=((15, "tormenta_polvo"), (40, "fallo_sensor:camara"))),
}
DIFICULTADES = {v["dificultad"]: k for k, v in ESCENARIOS.items()}


@dataclass
class SimParams:
    """Parámetros operativos. TODOS son «supuesto de simulación» (valores pedagógicos ajustables)."""
    tam_celda_m: float = 5.0
    vel_max_ms: float = 0.05
    bateria_wh: float = 500.0
    reserva_frac: float = 0.15           # reserva para llegar a refugio
    critica_frac: float = 0.05           # umbral de modo seguro
    potencia_base_w: float = 25.0        # aviónica + control térmico básico
    potencia_traccion_w: float = 90.0    # a gravedad terrestre y terreno llano
    potencia_instr_w: float = 25.0       # potencia base de muestreo (los instrumentos del AG suman la suya)
    potencia_calefactor_w: float = 10.0
    panel_w_1ua: float = 70.0
    rtg_w: float = 45.0
    estacion_recarga_w: float = 60.0     # potencia extra en un refugio con estación
    t_espera_s: float = 300.0            # duración de un paso de espera/observación (configurable)
    t_muestreo_s: float = 900.0          # por unidad de "dwell"
    vel_min_frac: float = 0.15           # bajo esto el rover se detiene
    umbral_veto_precipicio: float = 0.20 # P(precipicio) que veta entrar
    umbral_caida_lidar_m: float = 1.5    # caída medida que (repetida) confirma precipicio
    inclinacion_max_deg: float = 25.0
    umbral_vibracion_ms2: float = 1.0    # sobre esto: frenar, esperar y remedir
    temp_max_interior_c: float = 85.0    # tolerancia del hardware
    temp_min_interior_c: float = -30.0   # el calefactor mantiene este mínimo
    tau_termico_h: float = 20.0          # constante de tiempo del aislamiento térmico
    desgaste_por_paso_pct: float = 0.02
    desgaste_corrosivo_pct: float = 0.6  # extra por paso en ambiente corrosivo (Venus)
    mecanico_min_pct: float = 30.0       # bajo esto se aborta por límite de exposición
    pasos_dia: int = 60
    pasos_noche: int = 30
    latencia_enlace_pasos: int = 1       # retraso de órdenes del operador
    peso_riesgo_ruta: float = 6.0
    pasos_max: int = 300
    rango_sensor: int = 1


@dataclass
class MissionConfig:
    planeta: str = "Marte"
    modo: str = "rover"
    escenario: str = "accidentado"
    semilla: int = 7
    tam_mapa: int = 24
    n_objetivos: int = 6
    n_refugios: int = 1                  # refugios con estación además de la base
    bateria_inicial_pct: float = 100.0
    ficcion_alienigena: bool = False
    estacion: str = "neutra"              # supuesto de simulación: estación seleccionada
    pesos_ag: Optional[Dict[str, float]] = None   # prioridades del plan (None = pesos por defecto del AG)
    aprendizaje_en_linea: bool = False            # supuesto de simulación: ajuste con confirmaciones de terreno
    params: SimParams = field(default_factory=SimParams)

    def to_dict(self) -> dict:
        return asdict(self)


def compatibilidad(planeta: str, modo: str) -> dict:
    """Devuelve {'viable': bool, 'nivel': str, 'mensaje': str, 'sugerencia': str|None}."""
    if planeta not in PLANETAS:
        return dict(viable=False, nivel="no_viable", mensaje=f"Planeta desconocido: {planeta!r}.", sugerencia=None)
    if modo not in MODOS:
        return dict(viable=False, nivel="no_viable", mensaje=f"Modo desconocido: {modo!r}.", sugerencia=None)
    p = PLANETAS[planeta]
    if modo == "rover" and p.es_gigante:
        return dict(viable=False, nivel="no_viable",
                    mensaje=(f"{planeta} es un {p.categoria.replace('_', ' ')}: no tiene superficie sólida accesible "
                             "para un rover de ruedas (no hay suelo estable donde rodar)."),
                    sugerencia="sonda")
    if modo == "sonda" and not p.es_gigante:
        return dict(viable=True, nivel="viable_con_advertencias",
                    mensaje=f"Modo sonda en {planeta}: se simula como vehículo aerostático bajo (simplificación).",
                    sugerencia=None)
    if modo == "sonda":
        return dict(viable=True, nivel="viable_con_advertencias",
                    mensaje=(f"Sonda atmosférica virtual en {planeta}: plano horizontal cerca del nivel de 1 bar; "
                             "turbulencia, ráfagas y zonas de descenso letal reemplazan al terreno."), sugerencia=None)
    if p.advertencias:
        return dict(viable=True, nivel="viable_con_advertencias", mensaje=" ".join(p.advertencias), sugerencia=None)
    return dict(viable=True, nivel="viable", mensaje="Configuración viable.", sugerencia=None)


def _finito(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def validar_config(cfg: MissionConfig) -> List[str]:
    """Lanza ConfigError con mensaje legible si la configuración es inválida; devuelve advertencias si es viable."""
    errores = []
    if not isinstance(cfg.semilla, int) or isinstance(cfg.semilla, bool) or not (0 <= cfg.semilla <= 2**31 - 1):
        errores.append("semilla debe ser entero en [0, 2^31-1]")
    if not isinstance(cfg.tam_mapa, int) or isinstance(cfg.tam_mapa, bool) or not (10 <= cfg.tam_mapa <= 60):
        errores.append("tam_mapa debe ser entero en [10, 60] celdas")
    if not isinstance(cfg.n_objetivos, int) or isinstance(cfg.n_objetivos, bool) or not (0 <= cfg.n_objetivos <= 10):
        errores.append("n_objetivos debe ser entero en [0, 10]")
    if not isinstance(cfg.n_refugios, int) or isinstance(cfg.n_refugios, bool) or not (0 <= cfg.n_refugios <= 4):
        errores.append("n_refugios debe ser entero en [0, 4]")
    if not _finito(cfg.bateria_inicial_pct) or not (0 <= cfg.bateria_inicial_pct <= 100):
        errores.append("bateria_inicial_pct debe ser un número finito en [0, 100] (se recibió "
                       f"{cfg.bateria_inicial_pct!r})")
    if cfg.escenario not in ESCENARIOS:
        errores.append(f"escenario desconocido {cfg.escenario!r}; opciones: {sorted(ESCENARIOS)}")
    estacion = getattr(cfg, "estacion", "neutra")
    if estacion not in ESTACIONES:
        errores.append(f"estacion desconocida {estacion!r}; opciones: {list(ESTACIONES)}")
    if cfg.pesos_ag is not None and (not isinstance(cfg.pesos_ag, dict) or
                                     not all(_finito(v) and v >= 0 for v in cfg.pesos_ag.values())):
        errores.append("pesos_ag debe ser un dict de números finitos >= 0")
    p = cfg.params
    for nombre, valor in asdict(p).items():
        if not _finito(valor):
            errores.append(f"params.{nombre} debe ser un número finito (se recibió {valor!r})")
    if not errores:
        checks = [
            (p.bateria_wh > 0, "bateria_wh debe ser > 0"),
            (0 < p.critica_frac < p.reserva_frac < 0.9, "debe cumplirse 0 < critica_frac < reserva_frac < 0.9"),
            (p.vel_max_ms > 0 and p.tam_celda_m > 0, "vel_max_ms y tam_celda_m deben ser > 0"),
            (0 < p.vel_min_frac < 1, "vel_min_frac debe estar en (0, 1)"),
            (0 < p.umbral_veto_precipicio < 1, "umbral_veto_precipicio debe estar en (0, 1)"),
            (isinstance(p.pasos_max, int) and 1 <= p.pasos_max <= 5000, "pasos_max debe ser entero en [1, 5000]"),
            (min(p.potencia_base_w, p.potencia_traccion_w, p.potencia_instr_w, p.panel_w_1ua, p.rtg_w,
                 p.estacion_recarga_w, p.potencia_calefactor_w) >= 0, "las potencias no pueden ser negativas"),
            (p.t_espera_s > 0 and p.t_muestreo_s > 0 and p.tau_termico_h > 0, "las duraciones deben ser > 0"),
            (p.temp_min_interior_c < p.temp_max_interior_c, "temp_min_interior_c debe ser < temp_max_interior_c"),
            (p.pasos_dia >= 1 and p.pasos_noche >= 0, "pasos_dia >= 1 y pasos_noche >= 0"),
        ]
        errores += [msg for ok, msg in checks if not ok]
    comp = compatibilidad(cfg.planeta, cfg.modo)
    if not comp["viable"]:
        extra = f" Sugerencia: use modo '{comp['sugerencia']}'." if comp["sugerencia"] else ""
        errores.append(comp["mensaje"] + extra)
    if errores:
        raise ConfigError("; ".join(errores))
    return [] if comp["nivel"] == "viable" else [comp["mensaje"]]
