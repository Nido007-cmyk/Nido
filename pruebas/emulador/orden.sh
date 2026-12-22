# o36 importar
python3 /tmp/ver.py "OK"; sleep 1; adb shell input tap 600 349; sleep 1; adb shell input text "prueba"; sleep 1; adb shell input keyevent BACK; sleep 1; adb shell input tap 600 425; sleep 5; adb emu screenrecord screenshot /tmp/g/d1.png >/dev/null; python3 /tmp/ver.py | sed -n 1,30p
python3 /tmp/ver.py "notas.txt" 0 parte; sleep 2; adb emu screenrecord screenshot /tmp/g/d3.png >/dev/null; python3 /tmp/ver.py "Select" ; python3 /tmp/ver.py "SELECT"; python3 /tmp/ver.py "Open"; sleep 5; adb emu screenrecord screenshot /tmp/g/d2.png >/dev/null; python3 /tmp/ver.py | sed -n 1,12p
for i in 1 3 2; do convert /tmp/g/d$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n3.png /tmp/n2.png +append captura.png
