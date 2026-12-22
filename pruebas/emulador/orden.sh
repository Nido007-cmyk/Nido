# p3 guias de estreno
python3 /tmp/ver.py "Cerrar"; sleep 2; python3 /tmp/ver.py "Leer las guías"; sleep 5; python3 /tmp/ver.py | sed -n 1,24p; bash /tmp/foto.sh; cp captura.png /tmp/g1.png
adb shell input tap 600 700; sleep 4; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; adb shell input keyevent BACK; sleep 2; bash /tmp/foto.sh; cp captura.png /tmp/g3.png; adb shell input keyevent BACK; sleep 2; bash /tmp/foto.sh; cp captura.png /tmp/g4.png
for i in 1 2 3 4; do convert /tmp/g$i.png -resize 420x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png /tmp/n4.png +append captura.png
