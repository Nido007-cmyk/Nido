# t2-ajustes-voz
rm -f /tmp/fs/*
python3 /tmp/ver.py "VER EL DICTADO DE NIDO"; sleep 4; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-200 | head -44
python3 /tmp/mosaico.py
