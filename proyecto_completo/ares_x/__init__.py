"""ARES-X: prototipo académico de rover autónomo con IA híbrida (simulación ficticia, no misión real)."""
from .config import (ConfigError, ESCENARIOS, MODOS, PLANETAS, MissionConfig, PlanetProfile, SimParams,
                     compatibilidad, validar_config)
from .world import CLASES, CLASES_SONDA, FEATURES, World, astar
from .sensors import SensorSuite
from .perception import NeuralPerception, obtener_percepcion
from .fuzzy import FuzzyController, REGLAS, ENTRADAS, SALIDAS
from .genetic import GeneticPlanner, ProblemaPlan, plan_voraz
from .supervisor import DESCRIPCION_VARIANTES, Mission, SafetySupervisor, VARIANTES
from .logger import MissionLogger

__version__ = "1.0.0"
