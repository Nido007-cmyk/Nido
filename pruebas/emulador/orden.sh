# s4-recordatorio
rm -f /tmp/fs/*
python3 /tmp/ver.py "Empezar a chatear"; sleep 4; python3 /tmp/ver.py | cut -c1-120 | head -20; python3 /tmp/ver.py "Saltar"; sleep 2; python3 /tmp/ver.py "Cerrar" >/dev/null; bash /tmp/clic.sh 1
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%sregar%slas%splantas%sen%s2%sminutos"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 4; adb shell date; python3 /tmp/ver.py | cut -c1-260 | grep -iv "chat \|emergencia" | head -20; bash /tmp/clic.sh 2
adb logcat -d -t 2000 | grep -i "nido-notify" | cut -c1-200 | tail -4
python3 /tmp/mosaico.py
