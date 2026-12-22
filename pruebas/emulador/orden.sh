# r14-recordatorio
rm -f /tmp/fs/*
adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 2; adb shell input keyevent 4; sleep 1; adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 3; python3 /tmp/ver.py "LISTO" >/dev/null; sleep 1
python3 /tmp/ver.py "Nuevo chat" >/dev/null; sleep 2
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%ssacar%sla%sbasura%sen%s2%sminutos"; sleep 1; T0=$(date +%s%3N); python3 /tmp/ver.py "Enviar mensaje"
for i in $(seq 1 20); do python3 /tmp/ver.py > /tmp/n.txt; grep -qi "basura" /tmp/n.txt && [ $(grep -ci "basura" /tmp/n.txt) -gt 1 ] && break; sleep 1; done; echo "respuesta en $(( $(date +%s%3N)-T0 )) ms"; bash /tmp/clic.sh 1; cut -c1-260 /tmp/n.txt | sed -n 6,20p
