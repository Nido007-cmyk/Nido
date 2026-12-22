# s2-asistente
rm -f /tmp/fs/*
python3 /tmp/ver.py "Permitir"; sleep 3; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-150 | head -24
python3 /tmp/ver.py "Continuar"; sleep 3; bash /tmp/clic.sh 2
python3 /tmp/ver.py "Qwen2.5-0.5B" 0 parte || python3 /tmp/ver.py "0.5B" 0 parte; sleep 1; echo ---; python3 /tmp/ver.py | cut -c1-150 | tail -24
python3 /tmp/ver.py "Continuar"; sleep 3; bash /tmp/clic.sh 3; echo ---; python3 /tmp/ver.py | cut -c1-150 | head -30
python3 /tmp/mosaico.py
