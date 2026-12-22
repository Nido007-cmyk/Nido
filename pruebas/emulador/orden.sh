# o33 microfono
python3 /tmp/ver.py "CLOSE"; sleep 2; python3 /tmp/ver.py "Dictate by voice"; sleep 3; python3 /tmp/ver.py | sed -n 1,8p; python3 /tmp/ver.py "While using the app"; sleep 4; adb emu screenrecord screenshot /tmp/g/m1.png >/dev/null; python3 /tmp/ver.py | sed -n 1,8p
python3 /tmp/ver.py "Continue without gate"; sleep 4; python3 /tmp/ver.py "Library"; sleep 4;  bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,50p
