# q3 entrar
python3 /tmp/ver.py "Permitir"; sleep 3; python3 /tmp/ver.py | head -14; echo ---
for t in "Entrar sin bloqueo" "Continuar sin bloqueo" "Entrar así" "Continuar"; do python3 /tmp/ver.py | grep -q "$t" && { python3 /tmp/ver.py "$t" 0 parte; sleep 3; }; done
python3 /tmp/ver.py | head -20
