"""RF-04 / CA-06: RNA real, particiones por mapa, métricas, baseline y recorrido explicable."""
import numpy as np

from ares_x.perception import SEMILLAS, generar_dataset
from ares_x.world import CLASES


def test_particiones_por_mapa_sin_fuga():
    tr, va, te = (set(SEMILLAS[k]) for k in ("train", "val", "test"))
    assert not (tr & va) and not (tr & te) and not (va & te)


def test_dataset_reproducible():
    a = generar_dataset(range(5), 1)
    b = generar_dataset(range(5), 1)
    assert np.array_equal(np.nan_to_num(a[0], nan=-1), np.nan_to_num(b[0], nan=-1)) and np.array_equal(a[1], b[1])


def test_metricas_minimas_y_superan_baselines(rna):
    m = rna.metricas
    assert m["mapas_train"] == 60 and m["mapas_test"] == 15
    assert m["accuracy_test"] > 0.85 and m["f1_macro_test"] > 0.80
    assert m["recall_barranco_veto_test"] > 0.90          # casi todo barranco queda vetado
    assert m["f1_macro_test"] > m["baseline_umbral_f1_macro"] > m["baseline_mayoritaria_f1_macro"]
    assert np.array(m["matriz_confusion"]).sum() == m["n_test"]
    assert len(m["curva_perdida"]) == m["iteraciones"] and len(m["curva_val_accuracy"]) == m["iteraciones"]
    assert 0 <= m["ece_test"] < 0.1


def test_salidas_probabilisticas(rna):
    X = np.array([[3, .1, .3, .2, .5, .05, .3], [40, .4, .2, .4, .5, 3.5, .4]])
    out = rna.predecir(X)
    assert np.allclose(out["probs"].sum(axis=1), 1)
    assert out["pred"][0] == CLASES.index("seguro") and out["pred"][1] == CLASES.index("precipicio")
    assert out["riesgo"][1] > out["riesgo"][0]


def test_modificar_rasgos_actualiza_probabilidades_y_recorrido_manual(rna):
    a = rna.explicar([3, .1, .3, .2, .5, .05, .3])
    b = rna.explicar([3, .1, .3, .2, .5, 3.0, .3])          # solo cambia la caída medida
    assert a["probs"] != b["probs"] and b["probs"]["precipicio"] > a["probs"]["precipicio"]
    assert len(a["capas"]) == 2 and a["capas"][0]["neuronas"] == 32 and a["capas"][1]["neuronas"] == 16
    assert set(a["probs_3clases"]) == {"libre", "obstaculo", "barranco"}


def test_sensores_ausentes_aumentan_incertidumbre(rna):
    completo = np.array([[40, .4, .2, .4, .5, 3.5, .4]])
    sin_lidar = completo.copy()
    sin_lidar[0, 5] = np.nan
    assert rna.predecir(sin_lidar)["entropia"][0] > rna.predecir(completo)["entropia"][0]
