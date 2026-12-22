# r15-recordatorio
rm -f /tmp/fs/*
adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Cerrar"; sleep 1
T0=$(date +%s%3N); python3 /tmp/ver.py "Enviar mensaje"
for i in $(seq 1 20); do python3 /tmp/ver.py > /tmp/n.txt; [ $(grep -ci "basura" /tmp/n.txt) -gt 2 ] && break; sleep 1; done; echo "respuesta en $(( $(date +%s%3N)-T0 )) ms"; bash /tmp/clic.sh 1; cut -c1-260 /tmp/n.txt | sed -n 6,34p
