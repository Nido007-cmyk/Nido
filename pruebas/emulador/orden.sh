# p16 menu y mapa
adb emu geo fix -117.1611 32.7157 10 >/dev/null
adb shell input tap 53 84; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -40
python3 /tmp/ver.py "Mapa y brújula"; python3 /tmp/ver.py "Mapa" 0 parte; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; echo ---; python3 /tmp/ver.py | head -40
for i in 1 2; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png +append captura.png
