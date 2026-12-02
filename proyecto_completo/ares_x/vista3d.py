"""Vista 3D en vivo (Three.js vía anywidget). La simulación y la IA corren en Python; el navegador solo dibuja.

`Vista3D.mundo` se envía al iniciar y cuando el terreno cambia (meteorito, sismo, barranco manual);
`Vista3D.estado` se envía en cada paso. Los botones de la escena 3D envían mensajes que el Dashboard atiende
(paso, play/pausa, eventos), así se puede operar la misión a pantalla completa.
Requiere internet en el navegador para descargar Three.js desde un CDN público (gratuito).
"""
from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path
from typing import Callable, Dict, Optional

import anywidget
import numpy as np
import traitlets

import json

from .apariencia import APARIENCIA
from .config import PLANETAS
from .world import CLASES, CLASES_SONDA


ORDEN_CLASES = ("seguro", "rugoso", "blando", "peligroso", "precipicio")
_DIR = Path(__file__).parent
FICHAS = json.loads((_DIR / "fichas_planetas.json").read_text(encoding="utf-8"))


def construir_esm() -> str:
    """Un solo módulo ESM: cada módulo auxiliar queda encapsulado en su propia función fábrica (sin choques de
    nombres) y recibe THREE ya cargado; vista3d.js las invoca dentro de render()."""
    entorno = (_DIR / "vista3d_entorno.js").read_text(encoding="utf-8")
    rover = (_DIR / "vista3d_rover.js").read_text(encoding="utf-8")
    ui = (_DIR / "vista3d_ui.js").read_text(encoding="utf-8")
    principal = (_DIR / "vista3d.js").read_text(encoding="utf-8")
    opcionales = ""   # módulos de sonido y extras visuales (huellas, minimapa, cámara en primera persona)
    if (_DIR / "vista3d_audio.js").exists():
        opcionales += ("function __modAudio() {\n" + (_DIR / "vista3d_audio.js").read_text(encoding="utf-8") +
                       "\nreturn { crearAudio };\n}\n")
    if (_DIR / "vista3d_logros.js").exists():   # ya trae su propia fábrica __modLogros()
        opcionales += (_DIR / "vista3d_logros.js").read_text(encoding="utf-8") + "\n"
    for archivo, fabrica, args, exporta in (
            ("vista3d_base.js", "__modBase", "THREE", "crearBase"),
            ("vista3d_holo.js", "__modHolo", "THREE", "crearHolograma"),
            ("vista3d_cine.js", "__modCine", "THREE", "crearDirector, crearPostpro"),
            ("vista3d_intro.js", "__modIntro", "THREE, OrbitControls", "crearIntro"),
            ("vista3d_final.js", "__modFinal", "", "crearPantallaFinal"),
            ("vista3d_companero.js", "__modCompanero", "THREE", "crearCompanero"),
            ("vista3d_planetas.js", "__modPlanetas", "", "texturaCanvas, miniatura"),
            ("vista3d_iconos.js", "__modIconos", "", "icono, insignia, estrella, nombres"),
            ("vista3d_marcas.js", "__modMarcas", "THREE", "crearMarcas"),
            ("vista3d_senales.js", "__modSenales", "THREE", "crearSenales"),
            ("vista3d_maqueta.js", "__modMaqueta", "THREE", "crearMaqueta"),
            ("vista3d_tarjeta_viaje.js", "__modTarjetaViaje", "", "crearTarjetaViaje"),
            ("vista3d_formaciones.js", "__modFormaciones", "THREE", "crearFormaciones"),
            ("vista3d_incertidumbre.js", "__modIncertidumbre", "THREE", "crearIncertidumbre"),
            ("vista3d_evolucion.js", "__modEvolucion", "THREE", "crearEvolucion"),
            ("vista3d_defensa.js", "__modDefensa", "", "crearDefensa")):
        if (_DIR / archivo).exists():
            fuente = (_DIR / archivo).read_text(encoding="utf-8")
            if re.search(rf"^function {fabrica}\(", fuente, re.M):   # el módulo ya trae su propia fábrica
                opcionales += fuente + "\n"
            else:
                opcionales += f"function {fabrica}({args}) {{\n{fuente}\nreturn {{ {exporta} }};\n}}\n"
    if (_DIR / "vista3d_extras.js").exists():
        opcionales += ("function __modExtras(THREE) {\n" + (_DIR / "vista3d_extras.js").read_text(encoding="utf-8") +
                       "\nreturn { crearHuellas, crearMinimapa, crearFiltroCamara };\n}\n")
    # La fábrica del robot puede actualizarse en paralelo; la oruga es opcional hasta que esté disponible.
    return ("function __modEntorno(THREE) {\n" + entorno + "\nreturn { crearEntorno };\n}\n"
            "function __modRover(THREE) {\n" + rover +
            "\nreturn { crearRover, crearRoverAres: typeof crearRoverAres === 'function' ? crearRoverAres : null, crearSonda, crearRoverOruga: typeof crearRoverOruga === 'function' ? crearRoverOruga : null, crearNave };\n}\n"
            "function __modUI(THREE) {\n" + ui + "\nreturn { crearInterfaz };\n}\n" + opcionales +
            "function __modEscena(THREE) {\n" + principal.replace("export default { render };", "return { render };") +
            "\n}\nconst { render } = __modEscena();\nexport default { render };\n")


def _r(x, nd=3):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), nd)


def huella_terreno(m) -> str:
    w = m.world
    clave = f"{m.cfg.planeta}|{m.cfg.modo}|{m.cfg.semilla}|{id(m)}".encode()   # misión nueva => mundo nuevo
    return hashlib.md5(clave + w.clases.tobytes() + np.round(w.elevacion, 2).tobytes()).hexdigest()[:12]


def serializar_mundo(m) -> Dict:
    w = m.world
    pl = PLANETAS[m.cfg.planeta]
    return dict(
        version=huella_terreno(m), n=int(w.n), tam_celda=float(m.p.tam_celda_m), modo=m.cfg.modo,
        planeta=m.cfg.planeta,
        paleta=dict(terreno=[APARIENCIA[m.cfg.planeta]["terreno"][k] for k in ORDEN_CLASES],
                    cielo=APARIENCIA[m.cfg.planeta]["cielo"], noche=APARIENCIA[m.cfg.planeta]["noche"]),
        ficha=FICHAS.get(m.cfg.planeta),
        apariencia={k: APARIENCIA[m.cfg.planeta][k] for k in ("niebla", "sol_tam", "objeto_cielo", "rasgos")},
        etiquetas=CLASES_SONDA if m.cfg.modo == "sonda" else CLASES,
        clases=w.clases.astype(int).ravel().tolist(),
        elevacion=[round(float(v), 2) for v in w.elevacion.ravel()],
        base=list(w.base), refugios=[list(r) for r in w.refugios],
        categoria=pl.categoria, ficcion=bool(m.cfg.ficcion_alienigena),
    )


def _pos_evento(reg: Dict, nombre: str):
    import re
    for e in reg.get("eventos", []):
        if e.get("evento") == nombre and e.get("aceptado"):
            mm = re.search(r"\((\d+), (\d+)\)", e.get("efecto", ""))
            return [int(mm.group(1)), int(mm.group(2))] if mm else None
    return None


def _narrar(reg) -> Optional[Dict]:
    if not reg:
        return None
    from .narrador import narrar
    return narrar(reg)


def _aprendizaje(m) -> Optional[Dict]:
    a = getattr(m, "aprendizaje", None) or {}
    if not a.get("activo"):
        return None
    buf = a.get("buffer")
    return dict(buffer=len(buf) if isinstance(buf, list) else buf, actualizaciones=(a.get("actualizaciones") or [])[-12:])


def _incertidumbre(m) -> Optional[Dict]:
    """Entropía normalizada (0..1) de la creencia del rover por celda y probabilidad creída de peligro."""
    b = getattr(m, "creencia", None)
    if b is None:
        return None
    p = np.clip(np.asarray(b, dtype=float), 1e-9, 1.0)
    entropia = -(p * np.log(p)).sum(axis=-1) / np.log(p.shape[-1])
    peligro = p[..., -2:].sum(axis=-1)   # clases peligroso + precipicio (ORDEN_CLASES)
    return dict(entropia=np.round(entropia, 2).ravel().tolist(), peligro=np.round(peligro, 2).ravel().tolist())


def _resumen_final(m) -> Dict:
    """Cifras reales de la misión para la pantalla de resultados (las calcula Mission.resumen)."""
    r = m.resumen()
    return dict(planeta=r["planeta"], modo=r["modo"], estado=r["estado_final"], motivo_final=r["motivo_final"],
                paso=r["pasos"], ciencia=r["ciencia"], frac_ciencia=r["frac_ciencia"],
                objetivos_muestreados=r["objetivos_muestreados"], objetivos_totales=r["objetivos_totales"],
                bateria_pct=r["bateria_final_pct"], violaciones=r["violaciones_seguridad"], vetos=r["vetos_seguridad"],
                barrancos_evitados=r["barrancos_evitados"], replanificaciones=r["replanificaciones"],
                distancia_m=_r(r["longitud_ruta_m"], 1), variante=r["variante"])


def _fase_dia(m):
    """Posición dentro del ciclo día+noche (0 amanecer, 0.667 atardecer); None si el cuerpo no tiene ciclo."""
    w = m.world
    if w.dia_forzado_pasos > 0:
        return 0.33
    if w.noche_forzada_pasos > 0:
        return 0.83
    if not w.planeta.ciclo_dia_noche or m.cfg.modo == "sonda":
        return None
    ciclo = w.pasos_dia_efectivos + w.pasos_noche_efectivos
    dia = w.pasos_dia_efectivos
    noche = w.pasos_noche_efectivos
    k = w.reloj % ciclo
    return round(k / dia * 0.667 if k < dia else 0.667 + (k - dia) / max(noche, 1) * 0.333, 4)


def serializar_estado(m, reg: Optional[Dict]) -> Dict:
    w = m.world
    reg = reg or {}
    tel = reg.get("telemetria") or {}
    dif = reg.get("difuso") or {}
    rna = reg.get("rna") or {}
    eventos = [dict(evento=e.get("evento"), aceptado=e.get("aceptado"), efecto=e.get("efecto"),
                    etiqueta=e.get("etiqueta")) for e in reg.get("eventos", [])]
    impacto = _pos_evento(reg, "meteorito")
    return dict(
        paso=m.paso_k, estado=m.estado, terminada=m.terminada, motivo_final=m.motivo_final,
        pos=list(m.pos), rumbo=_r(m.rumbo_deg, 1), accion=reg.get("accion", "esperar"), codigo=reg.get("codigo", ""),
        velocidad=_r(reg.get("velocidad", 0.0)), meta=reg.get("meta"), destino=reg.get("destino"),
        bateria_pct=_r(m.bateria_wh / m.p.bateria_wh * 100, 1), bateria_wh=_r(m.bateria_wh, 1),
        temp_int=_r(m.temp_int_c, 1), temp_ext=_r((tel.get("temp_ext_c") or {}).get("valor"), 1),
        estacion=w.estacion_efectiva,
        mecanico=_r(m.mecanico_pct, 1), ciencia=_r(m.ciencia, 2), es_noche=bool(w.es_noche), fase_dia=_fase_dia(m),
        polvo=_r(1.0 - w.visibilidad, 2), tormenta=w.tormenta_pasos > 0, vibracion=_r(w.vibracion_ms2, 2),
        viento=w.viento_pasos > 0, apagon=w.apagon_pasos > 0, impacto=impacto,
        erupcion=_pos_evento(reg, "erupcion_volcanica"), geiser=_pos_evento(reg, "geiser"),
        telemetria={k: dict(v=_r(t.get("valor")), u=t.get("unidad"), ok=bool(t.get("valido"))) for k, t in tel.items()},
        objetivos=[dict(id=o.id, pos=list(o.pos), valor=o.valor, tipo=o.tipo, muestreado=o.muestreado)
                   for o in w.objetivos],
        ruta_plan=m.plan.get("ruta", []), ruta_ejec=[r["pos"] for r in m.log.registros][-400:],
        confirmados=[list(c) for c in sorted(m.precipicios_confirmados)],
        observada="".join("1" if v else "0" for v in m.observada.ravel()),
        dinamicos=[dict(pos=list(o["pos"]), etiqueta=o.get("etiqueta", "")) for o in w.obstaculos_dinamicos],
        rna=dict(probs=rna.get("probs"), pred=rna.get("pred_nombre"), conf=_r(rna.get("confianza")),
                 entrada=rna.get("entrada")) if rna else None,
        difuso=dict(salidas={k: _r(v) for k, v in (dif.get("salidas") or {}).items()},
                    entradas={k: _r(v) for k, v in (dif.get("entradas") or {}).items()},
                    reglas=[dict(id=a["id"], g=_r(a["grado"])) for a in
                            sorted(dif.get("reglas_activadas", []), key=lambda a: -a["grado"])[:4]]) if dif else None,
        plan=dict(id=m.plan.get("plan_id"), orden=m.plan.get("orden", []), fitness=_r(m.plan.get("fitness")),
                  instrumentos=m.plan.get("instrumentos", []), tecnica=m.plan.get("tecnica"),
                  generacion=m.plan.get("generacion_seleccionada")),
        sensores_ok=dict(camara=bool((reg.get("sensores") or {}).get("camara_ok", True)),
                         lidar=bool((reg.get("sensores") or {}).get("lidar_ok", True))),
        vetos=reg.get("vetos", []), motivos=reg.get("motivos", [])[:3], eventos=eventos,
        explicacion=reg.get("explicacion", ""), variante=m.variante,
        resumen=_resumen_final(m) if m.terminada else None,
        incertidumbre=_incertidumbre(m), narracion=_narrar(reg),
        aprendizaje=_aprendizaje(m),
    )


class Vista3D(anywidget.AnyWidget):
    _esm = construir_esm()
    _css = Path(__file__).with_name("vista3d.css")
    mundo = traitlets.Dict({}).tag(sync=True)
    estado = traitlets.Dict({}).tag(sync=True)
    alto = traitlets.Int(680).tag(sync=True)
    reproduciendo = traitlets.Bool(False).tag(sync=True)
    duracion_ms = traitlets.Int(700).tag(sync=True)   # duración de la animación entre pasos
    # modo aplicación (una sola pantalla con toda la interfaz en el navegador; ver app.py)
    modo_app = traitlets.Bool(False).tag(sync=True)
    modo_simple = traitlets.Bool(True).tag(sync=True)     # oculta extras avanzados (cine, sonido, logros, dron, intro…)
    robot = traitlets.Unicode("ares").tag(sync=True)           # ares (ESCARABAJO-6) | oruga (ARAÑA-6) | rover (MANTA-3)
    catalogo = traitlets.List([]).tag(sync=True)
    opciones = traitlets.Dict({}).tag(sync=True)
    config = traitlets.Dict({}).tag(sync=True)
    aviso = traitlets.Dict({}).tag(sync=True)

    def __init__(self, al_mensaje: Optional[Callable[[Dict], None]] = None, **kw):
        super().__init__(**kw)
        self._al_mensaje = al_mensaje
        self.on_msg(self._recibir)

    def _recibir(self, _widget, contenido, _buffers=None):
        if self._al_mensaje and isinstance(contenido, dict):
            self._al_mensaje(contenido)

    def actualizar(self, m, reg: Optional[Dict] = None) -> None:
        """Envía el terreno solo si cambió y el estado del paso actual."""
        if m is None:
            return
        if self.mundo.get("version") != huella_terreno(m):
            self.mundo = serializar_mundo(m)
        self.estado = serializar_estado(m, reg if reg is not None else (m.log.registros[-1] if m.log.registros else None))
