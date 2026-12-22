# o43 emergencia
python3 /tmp/ver.py "Emergency"; sleep 4; adb emu screenrecord screenshot /tmp/g/e1.png >/dev/null; adb shell input swipe 600 1600 600 500 300; sleep 2; adb emu screenrecord screenshot /tmp/g/e2.png >/dev/null; sleep 1; python3 /tmp/ver.py "Practise CPR" 0 parte; sleep 4; adb emu screenrecord screenshot /tmp/g/e3.png >/dev/null; sleep 1; python3 /tmp/ver.py | sed -n 1,30p
for i in 1 2 3; do convert /tmp/g/e$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
