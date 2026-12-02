import os
import sys

import matplotlib
matplotlib.use("Agg")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402

from ares_x.perception import obtener_percepcion  # noqa: E402


@pytest.fixture(scope="session")
def rna():
    return obtener_percepcion(0)
