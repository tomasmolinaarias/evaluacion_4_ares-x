"""Verificación local sin dependencias ni instalaciones; usa el servidor del puerto 8765."""
import concurrent.futures
import html
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

RAIZ = Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:8765/herramientas/prueba_iconos.html'
CARPETA = Path(tempfile.mkdtemp(prefix='ares-iconos-', dir=os.environ.get('TMPDIR', str(Path.home() / '.hermes/cache/scratch'))))


def ejecutar(nombre, argumentos):
    comando = ['chromium', '--headless=new', '--no-sandbox', '--window-size=1280,900', '--virtual-time-budget=8000'] + argumentos
    proceso = subprocess.run(comando, capture_output=True, text=True, timeout=90, cwd=RAIZ)
    (CARPETA / f'{nombre}.log').write_text(proceso.stderr)
    if proceso.returncode:
        raise RuntimeError(f'{nombre}: Chromium terminó con {proceso.returncode}; ver {CARPETA}')
    return proceso.stdout


def probar(reducido):
    nombre = 'pruebas_reducidas' if reducido else 'pruebas_normales'
    dom = ejecutar(nombre, (['--force-prefers-reduced-motion'] if reducido else []) + ['--dump-dom', BASE + '?pruebas=1'])
    (CARPETA / f'{nombre}.html').write_text(dom)
    coincidencia = re.search(r'<pre[^>]*id="resultados"[^>]*>(.*?)</pre>', dom, re.S)
    if not coincidencia:
        raise RuntimeError(f'{nombre}: no se encontró el resultado; ver {CARPETA}')
    resultado = json.loads(html.unescape(coincidencia.group(1)))
    (RAIZ / 'herramientas' / f'prueba_iconos_{nombre}.json').write_text(json.dumps(resultado, ensure_ascii=False, indent=2) + '\n')
    print(f'{nombre}: {resultado["correctas"]}/{resultado["total"]} OK; fallos={resultado["fallos"]}; movimientoReducido={resultado["movimientoReducido"]}', flush=True)
    for fallo in resultado['resultados']:
        if not fallo['ok']:
            print('  FALLO: ' + fallo['nombre'], flush=True)
    if reducido and not resultado['movimientoReducido']:
        raise RuntimeError('La emulación de movimiento reducido no se aplicó')
    return resultado['fallos'] == 0


def capturar(vista):
    nombre, consulta = vista
    salida = RAIZ / 'herramientas' / f'prueba_iconos_{nombre}.png'
    url = BASE + consulta + ('&' if consulta else '?') + 'auditar=1&captura=1'
    dom = ejecutar(nombre, ['--dump-dom', f'--screenshot={salida}', url])
    if not salida.is_file() or salida.stat().st_size == 0:
        raise RuntimeError(f'Captura ausente: {salida}')
    import struct
    cabecera = salida.read_bytes()[:24]
    dimensiones = struct.unpack('>II', cabecera[16:24])
    if cabecera[:8] != b'\x89PNG\r\n\x1a\n' or dimensiones != (1280, 900):
        raise RuntimeError(f'PNG inválido o dimensiones incorrectas: {salida}')
    coincidencia = re.search(r'<pre[^>]*id="auditoria"[^>]*>(.*?)</pre>', dom, re.S)
    if not coincidencia:
        raise RuntimeError(f'Sin auditoría geométrica: {nombre}')
    auditoria = json.loads(html.unescape(coincidencia.group(1)))
    (RAIZ / 'herramientas' / f'prueba_iconos_auditoria_{nombre}.json').write_text(json.dumps(auditoria, ensure_ascii=False, indent=2) + '\n')
    if auditoria['desbordeHorizontal']:
        raise RuntimeError(f'Desborde horizontal: {nombre}')
    if nombre == 'grilla' and not all(f['visible'] for f in auditoria['fichas']):
        raise RuntimeError('La grilla no cabe completa en la captura')
    if nombre != 'grilla' and not all(e['visible'] and float(e['opacidad']) > .99 for e in auditoria['estrellas']):
        raise RuntimeError(f'Estrellas fuera de vista u ocultas: {nombre}')
    print(f'Captura: {salida} ({salida.stat().st_size} bytes, {dimensiones[0]}×{dimensiones[1]}); geometría OK', flush=True)
    return True


if __name__ == '__main__':
    for archivo in ['ares_x/vista3d_iconos.js', 'ares_x/vista3d_final.js', 'herramientas/prueba_iconos_test.js']:
        subprocess.run(['node', '--check', archivo], cwd=RAIZ, check=True)
        print(f'node --check {archivo}: OK', flush=True)
    print(f'Logs Chromium: {CARPETA}', flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ejecutor:
        resultados = list(ejecutor.map(probar, [False, True]))
        capturas = list(ejecutor.map(capturar, [('grilla', ''), ('final_3estrellas', '?vista=final&estrellas=3'), ('final_1estrella', '?vista=final&estrellas=1')]))
    raise SystemExit(0 if all(resultados + capturas) else 1)
