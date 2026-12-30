#!/bin/bash
# uso: orden.sh aparato nombre tope  < codigo   (solo escribe)
cd /home/claude/emu6/pruebas/emulador
{ echo "# $2 | tope=$3"; cat <<'P'
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
P
cat; } > orden-$1.py; python3 -m py_compile orden-$1.py && rm -rf __pycache__
