"""Junta la librería y una orden de Python en orden.sh. Uso: arma.py nombre fichero.py [segundos]"""
import sys, pathlib
aqui = pathlib.Path(__file__).parent
nombre, orden = sys.argv[1], pathlib.Path(sys.argv[2]).read_text()
tope = sys.argv[3] if len(sys.argv) > 3 else "1400"
(aqui / "orden.sh").write_text(f"""# {nombre}
cat > /tmp/lib.py <<'PYLIB'
{(aqui / 'lib.py').read_text().rstrip()}
PYLIB
cat > /tmp/a.py <<'PYORD'
import sys; sys.path.insert(0,'/tmp'); from lib import *
{orden.rstrip()}
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout {tope} python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('{nombre}')" 2>&1 | tail -3
""")
