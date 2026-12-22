# r22-pdf-y-pregunta
rm -f /tmp/fs/*
python3 /tmp/ver.py "Elegir archivos"; sleep 4; python3 /tmp/ver.py "receta_escaneada.pdf"; T0=$(date +%s); for i in $(seq 1 60); do python3 /tmp/ver.py > /tmp/n.txt; grep -q "receta_escaneada" /tmp/n.txt && [ $(grep -c "fragmento" /tmp/n.txt) -gt 2 ] && break; sleep 2; done; echo "pdf escaneado: $(( $(date +%s)-T0 )) s"; bash /tmp/clic.sh 1; grep -i "fragmento\|receta\|aviso\|error" /tmp/n.txt | cut -c1-240
adb shell input tap 120 1812; sleep 2; python3 /tmp/ver.py "Cerrar" >/dev/null; python3 /tmp/ver.py "Nuevo chat"; sleep 2
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "cuanta%sharina%slleva%sel%sbizcocho%sde%sla%sabuela%sCarmen"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; T0=$(date +%s)
for i in $(seq 1 60); do python3 /tmp/ver.py > /tmp/n.txt; grep -q "Copiar respuesta" /tmp/n.txt && break; sleep 2; done; echo "respuesta en $(( $(date +%s)-T0 )) s"; bash /tmp/clic.sh 2; cut -c1-300 /tmp/n.txt | sed -n 8,20p
python3 /tmp/mosaico.py
