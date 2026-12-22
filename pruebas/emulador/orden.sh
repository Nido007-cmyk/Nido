# o12 cerrar
rm -f /tmp/f/*; adb shell input tap 1040 36; sleep 2; python3 /tmp/ver.py "Close"; sleep 3; bash /tmp/foto.sh; python3 /tmp/ver.py | head -20
