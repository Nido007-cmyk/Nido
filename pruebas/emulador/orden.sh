# o21 ubicacion
adb emu geo fix -117.1611 32.7157 10; adb emu geo fix -117.1611 32.7157 10
python3 /tmp/ver.py "Allow location"; sleep 3; python3 /tmp/ver.py | head; python3 /tmp/ver.py "While using the app"; sleep 4
adb shell input swipe 600 1700 600 500 400; sleep 2; bash /tmp/foto.sh; python3 /tmp/ver.py | head -60
