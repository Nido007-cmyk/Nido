# r6-voz-foto
rm -f /tmp/fs/*
python3 /tmp/ver.py "Dictar por voz"; sleep 4; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-260 | head -14
adb shell input keyevent 4; sleep 2
python3 /tmp/ver.py "Modo conversación: habla con NIDO sin tocar la pantalla"; sleep 4; bash /tmp/clic.sh 2; echo ----; python3 /tmp/ver.py | cut -c1-260 | head -14
adb shell input keyevent 4; sleep 2
python3 /tmp/ver.py "Añadir una foto para preguntar sobre ella"; sleep 4; bash /tmp/clic.sh 3; echo ----; python3 /tmp/ver.py | cut -c1-260 | head -14
python3 /tmp/mosaico.py
