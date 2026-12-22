# r9-documentos
rm -f /tmp/fs/*
adb shell am force-stop team.nido.app; adb shell am start -W -n team.nido.app/.MainActivity >/dev/null; sleep 4; python3 /tmp/ver.py "Cerrar" >/dev/null
printf 'La reunion de vecinos es el jueves 14 de enero a las 7 de la tarde en el salon de la calle Fresno 23.\nTraer la llave del portal y 20 euros para la derrama.\n' > /tmp/nota.txt
adb push /tmp/nota.txt /sdcard/Download/nota.txt >/dev/null; adb shell "content call --method scan_volume --uri content://media --arg external_primary" >/dev/null 2>&1
adb shell input tap 600 1812; sleep 2; python3 /tmp/ver.py | cut -c1-140 | head -14
python3 /tmp/ver.py "Mis documentos"; sleep 3; bash /tmp/clic.sh 1; echo ----; python3 /tmp/ver.py | cut -c1-200 | head -24
python3 /tmp/mosaico.py
