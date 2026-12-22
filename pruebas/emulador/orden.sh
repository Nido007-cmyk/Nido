# o35 importar
python3 /tmp/ver.py "Pick Files & Import" 0 parte; python3 /tmp/ver.py "Pick Files &amp; Import"; sleep 5; adb emu screenrecord screenshot /tmp/g/d1.png >/dev/null; python3 /tmp/ver.py | sed -n 1,30p
python3 /tmp/ver.py "notas.txt" 0 parte; sleep 2; python3 /tmp/ver.py "Select" ; python3 /tmp/ver.py "SELECT"; python3 /tmp/ver.py "Open"; sleep 5; adb emu screenrecord screenshot /tmp/g/d2.png >/dev/null; python3 /tmp/ver.py | sed -n 1,12p
convert /tmp/g/d1.png -resize 600x /tmp/n1.png; convert /tmp/g/d2.png -resize 600x /tmp/n2.png; convert /tmp/n1.png /tmp/n2.png +append captura.png
