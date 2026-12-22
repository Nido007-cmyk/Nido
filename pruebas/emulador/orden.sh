# r10-importar
rm -f /tmp/fs/*
python3 /tmp/ver.py "Elegir archivos"; sleep 5; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-120 | head -24
python3 /tmp/ver.py "nota.txt"; sleep 8; bash /tmp/clic.sh 2; echo ----; python3 /tmp/ver.py | cut -c1-260 | sed -n 8,30p
python3 /tmp/mosaico.py
