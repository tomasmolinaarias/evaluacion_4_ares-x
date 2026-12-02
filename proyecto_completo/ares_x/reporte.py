"""Generación de reportes HTML autocontenidos para misiones ARES-X."""
from __future__ import annotations

import base64
from collections import Counter
from datetime import datetime
from html import escape
import io

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from .supervisor import SafetySupervisor
from .viz import plot_ag, plot_mapa, plot_telemetria


ESTILOS = """
:root{color-scheme:light;--ink:#182a3a;--muted:#637487;--line:#dce4e9;--accent:#087e8b;--pale:#eef5f6}
*{box-sizing:border-box}body{margin:0;background:#edf1f3;color:var(--ink);font:15px/1.55 Arial,sans-serif}
main{max-width:1050px;margin:28px auto;background:#fff;box-shadow:0 8px 32px #19354818}
section{padding:38px 54px;border-bottom:1px solid var(--line);break-inside:avoid}
.cover{min-height:680px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(145deg,#102a43,#087e8b);color:white;break-after:page}
.cover h1{font-size:44px;line-height:1.1;margin:12px 0}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-weight:bold;color:#8de0df}
.cover .hero{font-size:18px;max-width:700px;color:#e4f3f4}.cover-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.cover-grid div{padding:14px;background:#ffffff17;border:1px solid #ffffff30;border-radius:8px}.cover-grid b{display:block;color:#9ce1df;font-size:11px;text-transform:uppercase;letter-spacing:.1em}
h2{margin:0 0 20px;font-size:25px;color:#102a43}h3{margin:24px 0 10px;color:#087e8b;font-size:16px}
.kicker{color:var(--muted);margin-top:-14px;margin-bottom:20px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}
.metric{background:var(--pale);padding:13px;border-radius:7px}.metric b{display:block;font-size:20px;color:#087e8b}.metric span{font-size:12px;color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{background:#f2f6f7;color:#29475a}
img.chart{display:block;width:100%;max-height:650px;object-fit:contain;margin:12px auto;border:1px solid var(--line);border-radius:6px}
.note{background:#fff8e7;border-left:4px solid #dfa52b;padding:14px 18px}.muted,.empty{color:var(--muted)}.empty{padding:16px;background:#f5f7f8;border-radius:6px}
@media print{body{background:white;font-size:11pt}main{max-width:none;margin:0;box-shadow:none}section{padding:22mm 18mm;break-after:page;border:0}.cover{min-height:260mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.cover-grid{grid-template-columns:repeat(3,1fr)}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}img.chart{max-height:230mm;break-inside:avoid}}
@page{size:A4;margin:12mm}
"""


def _texto(valor):
    if valor is None or valor == "":
        return "sin datos"
    return escape(str(valor))


def _tabla(filas, encabezados=("Métrica", "Valor")):
    if not filas:
        return '<p class="empty">sin datos</p>'
    cab = "".join(f"<th>{escape(str(x))}</th>" for x in encabezados)
    cuerpo = "".join("<tr>" + "".join(f"<td>{_texto(x)}</td>" for x in fila) + "</tr>" for fila in filas)
    return f"<table><thead><tr>{cab}</tr></thead><tbody>{cuerpo}</tbody></table>"


def _seccion(titulo, contenido, kicker=""):
    return (f'<section><h2>{escape(titulo)}</h2>' +
            (f'<p class="kicker">{escape(kicker)}</p>' if kicker else "") + contenido + "</section>")


def _imagen(figura, alt):
    try:
        buffer = io.BytesIO()
        figura.savefig(buffer, format="png", dpi=90, bbox_inches="tight", facecolor="white")
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        return f'<img class="chart" alt="{escape(alt, quote=True)}" src="data:image/png;base64,{encoded}">'
    finally:
        plt.close(figura)


def _figura_grafico(alt, dibujar):
    try:
        return _imagen(dibujar(), alt)
    except (ValueError, KeyError, TypeError, IndexError):
        plt.close("all")
        return '<p class="empty">sin datos</p>'


def _figura_rna(registros):
    muestra = [(r.get("paso"), r.get("rna")) for r in registros if r.get("rna")]
    fig, axes = plt.subplots(2, 1, figsize=(9, 6), constrained_layout=True)
    if not muestra:
        for ax in axes:
            ax.text(.5, .5, "Sin predicciones RNA", ha="center", va="center", transform=ax.transAxes)
            ax.set_axis_off()
        return fig
    pasos = [p for p, _ in muestra]
    probs = np.asarray([x.get("probs", []) for _, x in muestra], dtype=float)
    labels = muestra[0][1].get("clases", ["seguro", "rugoso", "blando", "peligroso", "precipicio"])
    if probs.ndim == 2 and probs.shape[1]:
        for col, nombre in enumerate(labels[:probs.shape[1]]):
            axes[0].plot(pasos, probs[:, col], label=nombre, linewidth=1.5)
        axes[0].set_ylim(0, 1)
        axes[0].set_ylabel("Probabilidad")
        axes[0].legend(ncol=3, fontsize="small")
    confidence = [float(x.get("confianza", 0)) for _, x in muestra]
    axes[1].plot(pasos, confidence, color="#087e8b", marker=".")
    axes[1].set_ylim(0, 1)
    axes[1].set_ylabel("Confianza")
    axes[1].set_xlabel("Paso")
    for ax in axes:
        ax.grid(alpha=.25)
    fig.suptitle("Distribución de predicciones y confianza RNA")
    return fig


def _figura_difusa(registros):
    muestras = [(r.get("paso"), r.get("difuso")) for r in registros if r.get("difuso")]
    fig, ax = plt.subplots(figsize=(9, 4), constrained_layout=True)
    datos = [(p, f.get("salidas", {})) for p, f in muestras]
    if not datos:
        ax.text(.5, .5, "Sin inferencias difusas", ha="center", va="center", transform=ax.transAxes)
    else:
        for clave, label in (("velocidad", "Velocidad"), ("cautela", "Cautela")):
            xs = [(p, s.get(clave)) for p, s in datos if s.get(clave) is not None]
            if xs:
                ax.plot([x[0] for x in xs], [x[1] for x in xs], marker=".", label=label)
        ax.set_xlabel("Paso")
        ax.set_ylabel("Salida")
        ax.legend()
    ax.grid(alpha=.25)
    ax.set_title("Evolución del control difuso")
    return fig


def _plan_fitness(plan):
    claves = ("fitness", "factible", "ciencia", "ciencia_normalizada", "riesgo", "riesgo_normalizado",
              "energia_wh", "energia_normalizada", "energia_muestreo_wh", "distancia_celdas",
              "distancia_normalizada", "tiempo_s", "tiempo_normalizado", "masa_kg", "penalizacion",
              "instrumentos", "orden")
    return [(k.replace("_", " ").capitalize(), plan[k]) for k in claves if k in plan]


def generar_reporte(mision) -> str:
    """Devuelve un documento HTML sin recursos externos, apto para impresión o conversión a PDF."""
    registros = list(getattr(getattr(mision, "log", None), "registros", []) or [])
    resumen = mision.resumen()
    fecha = datetime.now().astimezone().strftime("%d-%m-%Y %H:%M %Z")
    estado = resumen.get("estado_final", getattr(mision, "estado", "sin datos"))
    motivo = resumen.get("motivo_final", getattr(mision, "motivo_final", ""))
    portada = (f'<section class="cover"><div><div class="eyebrow">ARES-X · exploración robótica</div>'
               '<h1>Reporte de misión</h1><p class="hero">Registro técnico de una misión simulada con control híbrido, '
               'planificación y supervisión de seguridad.</p></div><div class="cover-grid">' +
               "".join(f"<div><b>{escape(k)}</b>{_texto(v)}</div>" for k, v in (
                   ("Fecha y hora", fecha), ("Planeta", resumen.get("planeta")), ("Modo", resumen.get("modo")),
                   ("Escenario", resumen.get("escenario")), ("Semilla", resumen.get("semilla")),
                   ("Variante", resumen.get("variante")), ("Estado final", estado), ("Motivo final", motivo))) +
               "</div></section>")

    metricas = [
        ("Ciencia", resumen.get("ciencia")), ("Fracción de ciencia", resumen.get("frac_ciencia")),
        ("Objetivos", f"{resumen.get('objetivos_muestreados', 'sin datos')} / {resumen.get('objetivos_totales', 'sin datos')}"),
        ("Pasos", resumen.get("pasos")), ("Distancia", f"{resumen.get('distancia_celdas', 'sin datos')} celdas · {resumen.get('longitud_ruta_m', 'sin datos')} m"),
        ("Energía consumida", f"{resumen.get('energia_consumida_wh', 'sin datos')} Wh"),
        ("Energía cargada", f"{resumen.get('energia_cargada_wh', 'sin datos')} Wh"),
        ("Batería final", f"{resumen.get('bateria_final_pct', 'sin datos')}%"),
        ("Batería mínima", f"{resumen.get('bateria_min_pct', 'sin datos')}%"),
        ("Violaciones de seguridad", resumen.get("violaciones_seguridad")), ("Vetos", resumen.get("vetos_seguridad")),
        ("Barrancos evitados", resumen.get("barrancos_evitados")), ("Replanificaciones", resumen.get("replanificaciones")),
        ("Decisión media", f"{resumen.get('t_decision_ms_media', 'sin datos')} ms"),
        ("Decisión p95", f"{resumen.get('t_decision_ms_p95', 'sin datos')} ms"),
    ]
    metric_html = '<div class="metrics">' + "".join(
        f'<div class="metric"><b>{_texto(v)}</b><span>{escape(k)}</span></div>' for k, v in metricas) + "</div>"
    metric_html += _tabla(metricas)
    secciones = [_seccion("Resumen de métricas", metric_html)]

    mapa = _figura_grafico("Mapa de misión con ruta ejecutada y planificada", lambda: plot_mapa(mision)) if hasattr(mision, "world") else '<p class="empty">sin datos</p>'
    secciones.append(_seccion("Mapa", mapa, "Ruta ejecutada y ruta planificada"))
    if registros:
        plano = [{"paso": r.get("paso"), "bateria_wh": r.get("bateria_wh"), "velocidad": r.get("velocidad"),
                  "ciencia": r.get("ciencia"), "temp_int_c": r.get("temp_int_c")}
                 for r in registros]
        tel = _figura_grafico("Series de telemetría de misión", lambda: plot_telemetria(pd.DataFrame(plano)))
    else:
        tel = '<p class="empty">sin datos</p>'
    secciones.append(_seccion("Telemetría", tel, "Batería, temperatura, velocidad y ciencia acumulada"))
    secciones.append(_seccion("RNA", _figura_grafico("Predicciones RNA y confianza", lambda: _figura_rna(registros)),
                              "Distribución de predicciones y confianza a lo largo de la misión"))

    difuso_img = _figura_grafico("Evolución de velocidad y cautela", lambda: _figura_difusa(registros))
    regla_cuenta = Counter(a.get("id", "sin ID") for r in registros for a in (r.get("difuso") or {}).get("reglas_activadas", []))
    reglas = _tabla(sorted(regla_cuenta.items(), key=lambda item: (-item[1], item[0])), ("Regla", "Activaciones"))
    secciones.append(_seccion("Difuso", difuso_img + "<h3>Reglas más activadas</h3>" + reglas))

    plan = getattr(mision, "plan", {}) or {}
    if not plan and getattr(getattr(mision, "log", None), "planes", []):
        plan = mision.log.planes[-1]
    orden = plan.get("orden", [])
    plan_html = _tabla([("Orden de objetivos", ", ".join(map(str, orden)) if orden else "sin datos")] + _plan_fitness(plan))
    ag = getattr(mision, "ultimo_ag", None)
    plan_html += _figura_grafico("Evolución del algoritmo genético", lambda: plot_ag(ag))
    secciones.append(_seccion("Algoritmo genético", plan_html, "Plan vigente y fitness desglosado"))

    codigos = Counter(c for r in registros for c in (r.get("vetos") or []))
    descripciones = SafetySupervisor.REGLAS
    filas_vetos = [(codigo, codigos.get(codigo, 0), descripciones.get(codigo, "Descripción no disponible"))
                   for codigo in sorted(descripciones)]
    tabla_vetos = _tabla(filas_vetos, ("Código", "Conteo", "Descripción"))
    criticos = []
    for r in registros:
        if r.get("vetos"):
            explicacion = r.get("explicacion") or "; ".join(r.get("motivos", [])) or "Veto registrado por el supervisor."
            criticos.append((r.get("paso", "sin datos"), ", ".join(r["vetos"]), explicacion))
            if len(criticos) >= 10:
                break
    secciones.append(_seccion("Seguridad", "<h3>Vetos por código S1–S16</h3>" + tabla_vetos +
                              "<h3>Momentos críticos · primeros 10 pasos con veto</h3>" +
                              _tabla(criticos, ("Paso", "Código(s)", "Explicación"))))

    eventos = list(getattr(getattr(mision, "log", None), "eventos", []) or [])
    eventos_inyectados = [e for e in eventos if e.get("evento") != "config"]
    cambios = [(r.get("paso", "sin datos"), r.get("estado", "sin datos"), r.get("codigo", "sin datos")) for r in registros]
    bitacora = "<h3>Eventos registrados</h3>" + _tabla(
        [(e.get("paso", "sin datos"), e.get("evento", "sin datos"), e.get("efecto", e.get("descripcion", "sin detalle")))
         for e in eventos_inyectados], ("Paso", "Evento", "Efecto"))
    bitacora += "<h3>Cambios y estados registrados</h3>" + _tabla(cambios, ("Paso", "Estado", "Código de acción"))
    secciones.append(_seccion("Bitácora resumida", bitacora, "Eventos inyectados y cambios de estado"))
    secciones.append(_seccion("Nota de supuestos",
        '<div class="note">Simulación académica ficticia. Los parámetros son supuestos de simulación, no especificaciones de la NASA. '
        'Una señal anómala no confirma vida ni constituye evidencia de vida.</div>'))
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + \
        '<title>ARES-X · Reporte de misión</title><style>' + ESTILOS + "</style></head><body><main>" + portada + \
        "".join(secciones) + "</main></body></html>"
