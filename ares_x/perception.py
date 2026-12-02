"""Percepción neuronal: MLP (2 capas ocultas 32-16, ReLU, softmax) entrenada con datos sintéticos separados por mapa."""
from __future__ import annotations

import time
from typing import Dict, Optional

import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, brier_score_loss, classification_report,
                             confusion_matrix, f1_score, log_loss)
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from .config import ESCENARIOS
from .sensors import CAMARA_IDX, LIDAR_IDX, RUIDO_BASE
from .world import (A_3_CLASES, CLASES, CLASES_3, FEAT_STD_GLOBAL, FEATURES, PRECIPICIO, RIESGO_CLASE,
                    generar_clases, muestrear_features)

# Particiones por mapa (semillas disjuntas) para evitar fuga de datos entre celdas vecinas del mismo mapa.
SEMILLAS = {"train": range(10_000, 10_060), "val": range(20_000, 20_015), "test": range(30_000, 30_015)}
PROB_FALLO_ENTRENO = 0.10   # supuesto: fracción de muestras con cámara o lidar ausentes
ENTRADAS_RED = FEATURES + ["camara_disponible", "lidar_disponible"]


def preparar_entrada(X: np.ndarray, media: np.ndarray) -> np.ndarray:
    """Imputa NaN con la media de entrenamiento y añade máscaras de disponibilidad de cámara y lidar."""
    X = np.atleast_2d(np.asarray(X, dtype=float))
    cam = np.isfinite(X[:, CAMARA_IDX]).all(axis=1).astype(float)
    lid = np.isfinite(X[:, LIDAR_IDX]).all(axis=1).astype(float)
    Xi = np.where(np.isfinite(X), X, media)
    return np.column_stack([Xi, cam, lid])


def generar_dataset(semillas, rng_seed: int, celdas_por_mapa: int = 250, tam: int = 24):
    """Verdad de terreno = clase del generador de mapas (conocida por construcción, definida por la geometría:
    p. ej. precipicio = borde de cráter con caída >= 2 m). Entrada = observación ruidosa de rasgos latentes con el
    mismo modelo de ruido de SensorSuite: la red NO recibe la etiqueta ni una variable que la determine sin ruido."""
    rng = np.random.default_rng(rng_seed)
    Xs, ys, grupos = [], [], []
    escs = sorted(ESCENARIOS)
    for s in semillas:
        mrng = np.random.default_rng(s)
        clases = generar_clases(tam, escs[s % len(escs)], mrng)
        feats = muestrear_features(clases, mrng)
        idx = rng.choice(tam * tam, size=celdas_por_mapa, replace=False)
        raras = np.flatnonzero(clases.ravel() >= 3)   # sobremuestreo de peligro/barranco (raros pero críticos)
        if len(raras):
            idx = np.concatenate([idx, rng.choice(raras, size=min(60, 3 * len(raras)), replace=True)])
        f = feats.reshape(-1, len(FEATURES))[idx]
        factor = rng.uniform(0.5, 2.0, size=(len(idx), 1))   # ruido normal, nocturno y de tormenta
        X = f + rng.normal(0.0, 1.0, f.shape) * factor * RUIDO_BASE * FEAT_STD_GLOBAL
        falla = rng.random(len(idx))
        X[np.ix_(falla < PROB_FALLO_ENTRENO / 2, CAMARA_IDX)] = np.nan
        X[np.ix_((falla >= PROB_FALLO_ENTRENO / 2) & (falla < PROB_FALLO_ENTRENO), LIDAR_IDX)] = np.nan
        Xs.append(X)
        ys.append(clases.ravel()[idx])
        grupos.append(np.full(len(idx), s))
    return np.vstack(Xs), np.concatenate(ys), np.concatenate(grupos)


def ece(probs: np.ndarray, y: np.ndarray, bins: int = 10) -> float:
    conf = probs.max(axis=1)
    acierto = probs.argmax(axis=1) == y
    total = 0.0
    for lo in np.linspace(0, 1, bins, endpoint=False):
        m = (conf > lo) & (conf <= lo + 1 / bins)
        if m.any():
            total += m.mean() * abs(acierto[m].mean() - conf[m].mean())
    return float(total)


def heuristica_umbral(X: np.ndarray) -> np.ndarray:
    """Baseline determinista sin aprendizaje: umbrales manuales sobre caída y pendiente."""
    X = np.atleast_2d(X)
    pred = np.zeros(len(X), dtype=int)
    caida, pend, rug, gran = X[:, 5], X[:, 0], X[:, 1], X[:, 6]
    pred[np.nan_to_num(rug) > 0.4] = 1
    pred[(np.nan_to_num(gran, nan=1) < 0.2)] = 2
    pred[np.nan_to_num(pend) > 15] = 3
    pred[np.nan_to_num(caida) > 1.5] = 4
    return pred


class NeuralPerception:
    """Clasificador de terreno (MLP) → probabilidades, predicción, confianza y riesgo esperado."""

    def __init__(self, semilla: int = 0, ocultas=(32, 16)):
        self.semilla = semilla
        self.ocultas = ocultas
        self.modelo: Optional[Pipeline] = None
        self.media = None
        self.metricas: Dict = {}
        self.t_entrenamiento_s = None

    def entrenar(self) -> Dict:
        t0 = time.perf_counter()
        Xtr, ytr, gtr = generar_dataset(SEMILLAS["train"], self.semilla)
        Xva, yva, gva = generar_dataset(SEMILLAS["val"], self.semilla + 1)
        Xte, yte, gte = generar_dataset(SEMILLAS["test"], self.semilla + 2)
        assert not (set(gtr) & set(gva) or set(gtr) & set(gte) or set(gva) & set(gte)), "fuga entre particiones"
        self.media = np.nanmean(Xtr, axis=0)
        best = None
        for alpha in (1e-4, 1e-3, 1e-2):     # selección de hiperparámetro con validación (mapas distintos)
            m = Pipeline([("esc", StandardScaler()),
                          ("mlp", MLPClassifier(hidden_layer_sizes=self.ocultas, activation="relu", alpha=alpha,
                                                max_iter=400, early_stopping=True, n_iter_no_change=15,
                                                random_state=self.semilla))])
            m.fit(preparar_entrada(Xtr, self.media), ytr)
            f1v = f1_score(yva, m.predict(preparar_entrada(Xva, self.media)), average="macro")
            if best is None or f1v > best[0]:
                best = (f1v, alpha, m)
        self.modelo = best[2]
        self.t_entrenamiento_s = time.perf_counter() - t0
        mlp = self.modelo.named_steps["mlp"]
        pte = self.modelo.predict_proba(preparar_entrada(Xte, self.media))
        yhat = pte.argmax(axis=1)
        onehot = np.eye(len(CLASES))[yte]
        y3, yhat3 = A_3_CLASES[yte], A_3_CLASES[yhat]
        dummy = DummyClassifier(strategy="most_frequent").fit(Xtr[:, :1], ytr).predict(Xte[:, :1])
        heur = heuristica_umbral(Xte)
        rec_barr = lambda pred: float(((pred == PRECIPICIO) & (yte == PRECIPICIO)).sum() / max(1, (yte == PRECIPICIO).sum()))
        self.metricas = dict(
            n_train=len(ytr), n_val=len(yva), n_test=len(yte),
            mapas_train=len(set(gtr)), mapas_val=len(set(gva)), mapas_test=len(set(gte)),
            arquitectura=f"MLP {ENTRADAS_RED.__len__()}-{self.ocultas[0]}-{self.ocultas[1]}-{len(CLASES)} ReLU/softmax",
            alpha_elegido=best[1], f1_macro_val=float(best[0]),
            accuracy_test=float(accuracy_score(yte, yhat)),
            balanced_accuracy_test=float(balanced_accuracy_score(yte, yhat)),
            f1_macro_test=float(f1_score(yte, yhat, average="macro")),
            f1_macro_3clases_test=float(f1_score(y3, yhat3, average="macro")),
            recall_barranco_test=rec_barr(yhat),
            recall_barranco_veto_test=float(((pte[:, PRECIPICIO] >= 0.2) & (yte == PRECIPICIO)).sum()
                                            / max(1, (yte == PRECIPICIO).sum())),
            log_loss_test=float(log_loss(yte, pte, labels=list(range(len(CLASES))))),
            brier_test=float(np.mean(np.sum((pte - onehot) ** 2, axis=1))),
            brier_barranco_test=float(brier_score_loss(yte == PRECIPICIO, pte[:, PRECIPICIO])),
            ece_test=ece(pte, yte),
            baseline_mayoritaria_f1_macro=float(f1_score(yte, dummy, average="macro")),
            baseline_mayoritaria_accuracy=float(accuracy_score(yte, dummy)),
            baseline_umbral_f1_macro=float(f1_score(yte, heur, average="macro")),
            baseline_umbral_recall_barranco=rec_barr(heur),
            matriz_confusion=confusion_matrix(yte, yhat, labels=list(range(len(CLASES)))).tolist(),
            matriz_confusion_3clases=confusion_matrix(y3, yhat3, labels=[0, 1, 2]).tolist(),
            reporte=classification_report(yte, yhat, target_names=CLASES, output_dict=True, zero_division=0),
            curva_perdida=[float(v) for v in mlp.loss_curve_],
            curva_val_accuracy=[float(v) for v in (mlp.validation_scores_ or [])],
            t_entrenamiento_s=self.t_entrenamiento_s,
            iteraciones=int(mlp.n_iter_),
        )
        return self.metricas

    def predecir(self, X: np.ndarray) -> Dict[str, np.ndarray]:
        if self.modelo is None:
            raise RuntimeError("NeuralPerception no entrenada: llame a entrenar()")
        probs = self.modelo.predict_proba(preparar_entrada(X, self.media))
        ent = -(probs * np.log(np.clip(probs, 1e-12, 1))).sum(axis=1) / np.log(len(CLASES))
        return dict(probs=probs, pred=probs.argmax(axis=1), confianza=probs.max(axis=1),
                    entropia=ent, riesgo=probs @ RIESGO_CLASE)

    def explicar(self, x: np.ndarray) -> Dict:
        """Recorrido visible: entrada → normalización → activaciones de cada capa → probabilidades → riesgo.
        Se calcula a mano con los pesos de la red y se comprueba contra predict_proba."""
        entrada = preparar_entrada(np.asarray(x, dtype=float).reshape(1, -1), self.media)
        esc, mlp = self.modelo.named_steps["esc"], self.modelo.named_steps["mlp"]
        z = esc.transform(entrada)
        capas, a = [], z
        for i, (W, b) in enumerate(zip(mlp.coefs_, mlp.intercepts_)):
            a = a @ W + b
            if i < len(mlp.coefs_) - 1:
                a = np.maximum(a, 0)
                capas.append(dict(capa=i + 1, neuronas=a.shape[1], activas=int((a > 0).sum()),
                                  top=[int(j) for j in np.argsort(-a[0])[:5]], valores=a[0].round(3).tolist()))
        e = np.exp(a - a.max())
        probs = (e / e.sum())[0]
        ref = self.modelo.predict_proba(entrada)[0]
        assert np.allclose(probs, ref, atol=1e-6), "el recorrido manual no coincide con la red"
        return dict(entrada=dict(zip(ENTRADAS_RED, entrada[0].round(4).tolist())),
                    normalizada=dict(zip(ENTRADAS_RED, z[0].round(3).tolist())), capas=capas,
                    probs=dict(zip(CLASES, probs.round(4).tolist())),
                    probs_3clases=dict(zip(CLASES_3, np.bincount(A_3_CLASES, weights=probs, minlength=3).round(4).tolist())),
                    pred=CLASES[int(probs.argmax())], confianza=float(probs.max()),
                    riesgo=float(probs @ RIESGO_CLASE))


_CACHE: Dict[int, NeuralPerception] = {}


def obtener_percepcion(semilla: int = 0) -> NeuralPerception:
    """Entrena una vez por semilla y reutiliza (el tiempo de entrenamiento offline se informa aparte)."""
    if semilla not in _CACHE:
        p = NeuralPerception(semilla)
        p.entrenar()
        _CACHE[semilla] = p
    return _CACHE[semilla]
