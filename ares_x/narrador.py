"""Narración breve y verificable de los registros de misión."""
from __future__ import annotations


_VETOS = {
    "S1_BATERIA_CRITICA": "batería crítica",
    "S2_DIFUSO_SIN_REGLAS": "sin reglas difusas activas",
    "S3_PRECIPICIO": "precipicio detectado",
    "S3_BARRANCO_EN_RUTA": "barranco en la ruta",
    "S4_AVANCE_A_CIEGAS": "sin lectura válida para avanzar",
    "S5_ENERGIA_INSUFICIENTE": "energía insuficiente",
    "S6_INCLINACION": "inclinación fuera del límite",
    "S7_INCERTIDUMBRE": "incertidumbre alta de la RNA",
    "S8_VELOCIDAD_MINIMA": "velocidad bajo el mínimo seguro",
    "S9_RETORNO_OBLIGADO": "retorno obligado por energía",
    "S10_TEMPERATURA": "temperatura interior sobre el límite",
    "S11_DESGASTE": "desgaste mecánico bajo el mínimo",
    "S12_VIBRACION": "vibración sobre el umbral",
    "S13_COLISION": "obstáculo dinámico en el destino",
    "S14_PROXIMIDAD_INVALIDA": "proximidad inválida",
    "S15_VIENTO": "ráfagas de viento",
    "S16_REMEDIR_PELIGRO": "peligro que debo volver a medir",
}


def _fmt_num(valor, decimales=2):
    try:
        numero = float(valor)
    except (TypeError, ValueError):
        return None
    if numero != numero or abs(numero) == float("inf"):
        return None
    return f"{numero:.{decimales}f}".replace(".", ",")


def _evento(reg):
    eventos = reg.get("eventos") or []
    for evento in eventos:
        if isinstance(evento, dict) and evento.get("evento"):
            return str(evento["evento"])
        if isinstance(evento, str):
            return evento
    return ""


def narrar(reg: dict, previo: dict | None = None) -> dict:
    """Convierte un registro de paso en una narración corta en primera persona."""
    if not isinstance(reg, dict):
        reg = {}
    paso = reg.get("paso")
    try:
        variante = int(paso or 0) % 2
    except (TypeError, ValueError):
        variante = 0
    accion = str(reg.get("accion") or "").lower()
    estado = str(reg.get("estado") or "").upper()
    vetos = reg.get("vetos") or []
    motivos = reg.get("motivos") or []
    motivo = next((str(m) for m in motivos if m), "") if isinstance(motivos, list) else ""
    rna = reg.get("rna") if isinstance(reg.get("rna"), dict) else {}
    difuso = reg.get("difuso") if isinstance(reg.get("difuso"), dict) else {}
    salidas = difuso.get("salidas") if isinstance(difuso.get("salidas"), dict) else {}
    evento = _evento(reg)
    claves = []

    if vetos:
        veto = str(vetos[0])
        claves.append(veto)
        pred = str(rna.get("pred_nombre") or "").lower()
        confianza = _fmt_num(rna.get("confianza"), 2)
        causa = motivo or _VETOS.get(veto, veto.replace("_", " ").lower())
        tecnica = ""
        if "PRECIPICIO" in veto and pred:
            tecnica = f" La RNA clasifica el destino como {pred}"
            if confianza:
                tecnica += f" con {round(float(rna['confianza']) * 100):d} % de confianza"
            tecnica += "."
            claves.append(f"rna:{pred}")
        elif veto == "S3_BARRANCO_EN_RUTA":
            tecnica = " El plan del AG queda bloqueado."
        texto = (f"Me detengo: {causa}.{tecnica}" if variante else
                 f"No avanzo por seguridad: {causa}.{tecnica}")
        return {"texto": texto[:260], "tono": "peligro", "claves": claves}

    if estado in {"MODO_SEGURO", "FRACASO", "ABORTADA"} or accion in {"modo_seguro", "aislar", "detenido"}:
        razon = motivo or ("la misión terminó" if estado in {"FRACASO", "ABORTADA"} else "el supervisor activó el modo seguro")
        return {"texto": f"Entro en modo seguro: {razon}.", "tono": "alerta", "claves": [estado or accion]}

    if evento:
        clave = evento.lower()
        if "senal_anomala" in clave or "señal_anómala" in clave:
            texto = "Registro una señal anómala; no confirma vida."
            return {"texto": texto, "tono": "alerta", "claves": ["evento:senal_anomala"]}
        if "contacto_ficticio" in clave:
            return {"texto": "Registro el contacto alienígena, un evento de ficción.", "tono": "alerta", "claves": ["evento:contacto_ficticio"]}
        texto = f"Registro el evento {evento.replace('_', ' ')}."
        if motivo:
            texto += f" {motivo}."
        return {"texto": texto[:260], "tono": "alerta", "claves": [f"evento:{evento}"]}

    if accion == "muestrear":
        meta = reg.get("meta")
        nombre = f" {meta}" if meta is not None else ""
        instrumento = reg.get("instrumento")
        extra = f" con {instrumento}" if instrumento else ""
        return {"texto": f"Muestreo{nombre}{extra}." if variante else f"Tomo una muestra{nombre}{extra}.",
                "tono": "normal", "claves": ["accion:muestrear"]}

    if motivo and any(p in motivo.lower() for p in ("replan", "ruta planificada redibujada")):
        regla = _regla_top(difuso)
        texto = f"Replanifico la ruta: {motivo}."
        if regla:
            texto = f"El AG replantea la ruta ({regla}); {motivo.lower()}."
        return {"texto": texto[:260], "tono": "alerta", "claves": ["plan:replanificacion"] + ([regla] if regla else [])}

    if accion in {"mover", "moverse"}:
        meta = reg.get("meta") or reg.get("destino")
        velocidad = _fmt_num(salidas.get("velocidad", reg.get("velocidad")), 2)
        pred = str(rna.get("pred_nombre") or "").lower()
        confianza_pct = None
        try:
            if rna.get("confianza") is not None:
                confianza_pct = round(float(rna["confianza"]) * 100)
        except (TypeError, ValueError):
            pass
        bateria = reg.get("bateria_pct_medida")
        if bateria is None:
            bateria = reg.get("bateria_pct")
        bat = _fmt_num(bateria, 0) if bateria is not None else None
        tecnica = ""
        if pred:
            tecnica = f"; la RNA estima {pred}"
            if confianza_pct is not None:
                tecnica += f" ({confianza_pct} % de confianza)"
                claves.append("rna:" + pred)
        elif velocidad and salidas:
            tecnica = "; el control difuso fija la velocidad"
        regla = _regla_top(difuso)
        if regla and len(tecnica) < 80:
            tecnica += f" (regla {regla})"
            claves.append(regla)
        hacia = f" hacia {meta}" if meta is not None else ""
        frase = (f"Avanzo{hacia} a velocidad {velocidad}{tecnica}." if variante else
                 f"Me desplazo{hacia} con velocidad {velocidad}{tecnica}.") if velocidad else f"Avanzo{hacia}{tecnica}."
        if bat:
            frase += f" Batería: {bat} %."
            claves.append("bateria")
        return {"texto": frase[:260], "tono": "normal", "claves": claves or ["accion:mover"]}

    if estado == "EXITO" or accion in {"recargar", "en_refugio"}:
        texto = f"{motivo or 'Llego al refugio y la misión termina'}."
        return {"texto": texto[:260], "tono": "logro", "claves": [estado or accion]}

    texto = f"Sigo en {estado.lower()}." if estado else "No tengo datos suficientes para describir este paso."
    return {"texto": texto, "tono": "normal", "claves": [estado] if estado else []}


def _regla_top(difuso):
    reglas = difuso.get("reglas_activadas") or []
    validas = [r for r in reglas if isinstance(r, dict) and r.get("id") is not None]
    if not validas:
        return None
    top = max(validas, key=lambda r: float(r.get("grado") or 0))
    return str(top["id"])
