"""Gráficos y tablas de diagnóstico para ARES-X; las funciones no muestran ni cierran figuras."""
from __future__ import annotations

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from .fuzzy import ENTRADAS, SALIDAS
from .sensors import TELEMETRIA

_COLORES = ["#4c956c", "#8d99ae", "#d4a373", "#e76f51", "#7b2cbf"]


def plot_mapa(m):
    """Mapa de creencia con ruta planificada/ejecutada, peligros y elementos de misión."""
    fig, ax = plt.subplots(figsize=(8, 7), constrained_layout=True)
    world = m.world
    etiquetas = world.etiquetas()
    creencia = np.full(m.observada.shape, np.nan)
    creencia[m.observada] = np.argmax(m.creencia[m.observada], axis=-1)
    ax.imshow(creencia, cmap=ListedColormap(_COLORES[:len(etiquetas)]), vmin=0,
              vmax=max(1, len(etiquetas) - 1))
    ax.set_facecolor("#b8b8b8")
    ruta = m.plan.get("ruta", []) if m.plan else []
    if ruta:
        ax.plot([p[1] for p in ruta], [p[0] for p in ruta], "--", color="#f4a261", lw=2, label="Ruta planificada")
    if m.log.registros:
        ejecutada = [r["pos"] for r in m.log.registros]
        ax.plot([p[1] for p in ejecutada], [p[0] for p in ejecutada], "-", color="#0077b6", lw=2, label="Ruta ejecutada")
    by, bx = world.base
    ax.scatter([bx], [by], marker="s", s=75, c="#00b4d8", edgecolors="black", label="Base", zorder=5)
    for refugio in world.refugios:
        y, x = refugio.pos if hasattr(refugio, "pos") else refugio
        ax.scatter([x], [y], marker="D", s=65, c="#90be6d", edgecolors="black", label="Refugio", zorder=5)
    for obj in world.objetivos:
        y, x = obj.pos
        ax.scatter([x], [y], marker="*", s=95, c="#ffd60a" if obj.muestreado else "white", edgecolors="black", label="Objetivo", zorder=5)
    for obst in world.obstaculos_dinamicos:
        y, x = obst["pos"]
        ax.scatter([x], [y], marker="X", s=80, c="#ff006e", edgecolors="black", label="Obstáculo dinámico · FICCIÓN", zorder=6)
    if m.precipicios_confirmados:
        ys, xs = zip(*m.precipicios_confirmados)
        ax.scatter(xs, ys, marker="x", s=85, c="red", linewidths=2, label="Barranco confirmado", zorder=7)
    peligros = np.argwhere(np.isin(world.clases, [3, 4]))
    if len(peligros):
        ax.scatter(peligros[:, 1], peligros[:, 0], marker="s", s=20, facecolors="none", edgecolors="#e63946", label="Peligro real (referencia, no visible al rover)", zorder=3)
    ax.scatter([m.pos[1]], [m.pos[0]], marker="o", s=70, c="#00b4d8", edgecolors="black", label="Rover", zorder=8)
    destino = m.plan.get("destino") if m.plan else None
    if destino is None and m.log.registros:
        destino = m.log.registros[-1].get("destino")
    if destino is not None:
        ax.scatter([destino[1]], [destino[0]], marker="+", s=100, c="black", label="Destino", zorder=9)
    ax.set_title("Mapa de misión · gris: sin observar")
    ax.set_xticks([]); ax.set_yticks([])
    h, l = ax.get_legend_handles_labels()
    if h:
        unique = dict(zip(l, h)); ax.legend(unique.values(), unique.keys(), loc="upper left", bbox_to_anchor=(1.01, 1), fontsize="small")
    return fig


def plot_telemetria(df):
    """Telemetría temporal: batería, velocidad, ciencia y temperatura, con límites."""
    df = pd.DataFrame(df)
    fig, axes = plt.subplots(4, 1, figsize=(9, 9), sharex=True, constrained_layout=True)
    pasos = df["paso"] if "paso" in df else np.arange(len(df))
    ciencia = "ciencia" if "ciencia" in df else "ciencia_acumulada"
    specs = [("bateria_wh", "Batería (Wh)", None), ("velocidad", "Velocidad", (0, 1)),
             (ciencia, "Ciencia acumulada", None), ("temp_int_c", "Temperatura interior (°C)", (-150, 200))]
    for ax, (col, title, limites) in zip(axes, specs):
        if col in df: ax.plot(pasos, df[col], marker=".", linewidth=1.4)
        if limites:
            ax.axhline(limites[0], color="red", ls=":", alpha=.7); ax.axhline(limites[1], color="red", ls=":", alpha=.7)
        if col == "bateria_wh" and len(df): ax.axhline(float(df[col].max()), color="red", ls=":", alpha=.4)
        ax.set_ylabel(title); ax.grid(alpha=.25)
        if "vetos" in df:
            for x in pasos[df["vetos"].map(bool)]: ax.axvline(x, color="red", alpha=.17, linewidth=1)
    axes[-1].set_xlabel("Paso"); fig.suptitle("Telemetría de misión")
    return fig


def plot_rna(registro):
    fig, ax = plt.subplots(figsize=(7, 4), constrained_layout=True)
    rna = (registro or {}).get("rna") if registro else None
    if not rna or not rna.get("probs"):
        ax.text(.5, .5, "Sin predicción RNA en este paso", ha="center", va="center", transform=ax.transAxes); ax.set_axis_off(); return fig
    probs = rna["probs"]; nombres = rna.get("clases", ["seguro", "rugoso", "blando", "peligroso", "precipicio"])
    ax.bar(nombres[:len(probs)], probs, color=_COLORES[:len(probs)]); ax.set_ylim(0, 1); ax.set_ylabel("Probabilidad")
    ax.set_title(f"RNA: {rna.get('pred_nombre', nombres[int(np.argmax(probs))])} · confianza {rna.get('confianza', max(probs)):.2f}"); ax.tick_params(axis="x", rotation=20)
    return fig


def plot_rna_entrenamiento(metricas, epoca=None):
    """Métricas de prueba y curva de entrenamiento; permite marcar la época seleccionada."""
    fig, axes = plt.subplots(1, 2, figsize=(10, 4), constrained_layout=True)
    perdida = metricas.get("curva_perdida", []); acc = metricas.get("curva_val_accuracy", [])
    if perdida: axes[0].plot(np.arange(1, len(perdida)+1), perdida, label="Pérdida")
    if acc: axes[1].plot(np.arange(1, len(acc)+1), acc, label="Precisión validación", color="#2a9d8f")
    for ax, title in zip(axes, ("Pérdida", "Precisión / época")):
        if epoca is not None: ax.axvline(epoca, color="red", ls="--", label=f"Época {epoca}")
        ax.set_title(title); ax.set_xlabel("Época"); ax.grid(alpha=.25); ax.legend()
    fig.suptitle(f"RNA · recall barranco {metricas.get('recall_barranco_test', float('nan')):.3f} · macro-F1 {metricas.get('f1_macro_test', float('nan')):.3f} · baseline {metricas.get('baseline_umbral_f1_macro', float('nan')):.3f}")
    return fig


def plot_matriz_confusion(matriz, etiquetas):
    fig, ax = plt.subplots(figsize=(6, 5), constrained_layout=True); arr = np.asarray(matriz)
    im = ax.imshow(arr, cmap="Blues"); fig.colorbar(im, ax=ax); ax.set_xticks(range(len(etiquetas)), etiquetas, rotation=35, ha="right"); ax.set_yticks(range(len(etiquetas)), etiquetas)
    ax.set_xlabel("Predicción"); ax.set_ylabel("Real"); ax.set_title("Matriz de confusión")
    for i in range(arr.shape[0]):
        for j in range(arr.shape[1]): ax.text(j, i, str(arr[i, j]), ha="center", va="center")
    return fig


def plot_difuso(res):
    """Membresías de todas las seis entradas, agregados y centroides de salida."""
    fig, axes = plt.subplots(1, len(ENTRADAS)+len(SALIDAS), figsize=(19, 4), constrained_layout=True)
    if not res:
        axes[0].text(.5, .5, "Sin inferencia difusa", ha="center", va="center", transform=axes[0].transAxes)
        for ax in axes[1:]: ax.set_axis_off()
        return fig
    for ax, name in zip(axes, list(ENTRADAS)+list(SALIDAS)):
        entrada = name in ENTRADAS; var = ENTRADAS[name] if entrada else SALIDAS[name]
        for term in var.terminos: ax.plot(var.universo, var.mu(term, var.universo), label=term, alpha=.8)
        if entrada:
            val = res.get("entradas", {}).get(name)
            if val is not None and np.isfinite(val): ax.axvline(val, color="black", ls="--", label=f"entrada {val:g}")
        else:
            agregado = np.asarray(res.get("agregados", {}).get(name, np.zeros_like(var.universo)))
            if agregado.shape == var.universo.shape: ax.fill_between(var.universo, agregado, alpha=.3, color="#277da1", label="agregado")
            centro = res.get("salidas", {}).get(name)
            if centro is not None: ax.axvline(centro, color="black", ls="--", label=f"centroide {centro:.2f}")
        ax.set_title(name.capitalize()); ax.set_ylim(0, 1.05); ax.grid(alpha=.2); ax.legend(fontsize="x-small")
    fig.suptitle("Inferencia difusa")
    return fig


def plot_barrido_difuso(fc, variable, valores, salida="velocidad", **fijas):
    resultados = fc.barrido(variable, valores, **fijas); fig, ax = plt.subplots(figsize=(7, 4), constrained_layout=True)
    ax.plot(valores, [r["salidas"][salida] for r in resultados], marker="."); ax.set_xlabel(variable); ax.set_ylabel(salida); ax.set_title(f"Continuidad: {salida} vs {variable}"); ax.grid(alpha=.25); return fig


def plot_ag(res_ag, gen=None):
    fig, ax = plt.subplots(figsize=(8, 4), constrained_layout=True)
    if res_ag is None or not res_ag.historia:
        ax.text(.5, .5, "Sin resultado del algoritmo genético", ha="center", va="center", transform=ax.transAxes); return fig
    hist = pd.DataFrame(res_ag.historia); x = hist["generacion"]
    for col, label in (("mejor", "Mejor"), ("media", "Media"), ("peor", "Peor")): ax.plot(x, hist[col], label=label)
    ax.set_xlabel("Generación"); ax.set_ylabel("Fitness"); ax.grid(alpha=.25); ax2 = ax.twinx(); ax2.plot(x, hist["frac_factibles"], color="gray", ls=":", label="Fracción factible"); ax2.set_ylim(0, 1)
    seleccionada = res_ag.generacion_seleccionada if gen is None else gen; ax.axvline(seleccionada, color="red", ls="--", label="Generación seleccionada")
    h,l=ax.get_legend_handles_labels(); h2,l2=ax2.get_legend_handles_labels(); ax.legend(h+h2,l+l2,fontsize="small"); ax.set_title("Evolución del algoritmo genético"); return fig


def tabla_candidatos(res_ag, gen=None, n=3):
    cols = ["orden", "genes", "dwell", "ciencia", "riesgo", "energia_wh", "penalizacion", "factible", "fitness"]
    if res_ag is None: return pd.DataFrame(columns=cols)
    filas = res_ag.candidatos(gen, max(3, n))
    return pd.DataFrame([{k: f.get(k) for k in cols} for f in filas], columns=cols)


def tabla_operaciones(res_ag, gen):
    ops = res_ag.operaciones_de(gen) if res_ag is not None else {}
    return pd.DataFrame([{"operacion": k, "detalle": v} for k, v in ops.items()], columns=["operacion", "detalle"])


def tabla_telemetria(registro):
    tel = (registro or {}).get("telemetria", {})
    filas=[]
    for nombre, (unidad, rango) in TELEMETRIA.items():
        dato=tel.get(nombre, {}); filas.append({"sensor": nombre, "valor": dato.get("valor", np.nan), "unidad": dato.get("unidad", unidad), "rango": dato.get("rango", rango), "válido": dato.get("valido", False)})
    return pd.DataFrame(filas, columns=["sensor", "valor", "unidad", "rango", "válido"])


def plot_ablacion(df, metrica):
    df = pd.DataFrame(df); col_esc = "escenario_exp" if "escenario_exp" in df else ("escenario" if "escenario" in df else None)
    escenarios = list(dict.fromkeys(df[col_esc])) if col_esc and not df.empty else [None]
    fig, axes = plt.subplots(1, len(escenarios), figsize=(max(6, 4.2*len(escenarios)), 4.5), constrained_layout=True, squeeze=False)
    if df.empty or metrica not in df or "variante" not in df:
        axes[0,0].text(.5,.5,"Sin datos de ablación",ha="center",va="center",transform=axes[0,0].transAxes); return fig
    for ax, esc in zip(axes[0], escenarios):
        part=df if esc is None else df[df[col_esc]==esc]; groups=[(v,g[metrica].astype(float).dropna().to_numpy()) for v,g in part.groupby("variante",sort=False)]; groups=[x for x in groups if len(x[1])]
        if groups: ax.boxplot([x[1] for x in groups],showmeans=True); ax.set_xticks(range(1,len(groups)+1),[x[0] for x in groups],rotation=30)
        ax.set_title(str(esc) if esc is not None else metrica); ax.set_ylabel(metrica); ax.grid(axis="y",alpha=.25)
    fig.suptitle(f"Comparación de políticas: {metrica}"); return fig
