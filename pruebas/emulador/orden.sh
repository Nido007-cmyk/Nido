# o26 mapa arriba
adb shell input swipe 600 600 600 1500 300; sleep 3; bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,70p
