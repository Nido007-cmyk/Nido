# r11-preguntar
rm -f /tmp/fs/*
python3 /tmp/ver.py "Aprender"; sleep 2; bash /tmp/clic.sh 0
adb shell input tap 120 1812; sleep 2; python3 /tmp/ver.py "Cerrar" >/dev/null; python3 /tmp/ver.py "Nuevo chat"; sleep 2; bash /tmp/clic.sh 1
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "cuando%ses%sla%sreunion%sde%svecinos"; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; T0=$(date +%s)
for i in $(seq 1 40); do python3 /tmp/ver.py > /tmp/n.txt; grep -q "Copiar respuesta" /tmp/n.txt && break; sleep 2; done; echo "respuesta en $(( $(date +%s)-T0 )) s"; bash /tmp/clic.sh 2; cut -c1-300 /tmp/n.txt | sed -n 6,22p
python3 /tmp/mosaico.py
