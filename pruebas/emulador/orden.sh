# p12 chat
python3 /tmp/ver.py "Saltar"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -30
adb logcat -c
python3 /tmp/ver.py "Escribe un mensaje" 0 parte; python3 /tmp/ver.py "Pregunta" 0 parte; sleep 1
adb shell input text "hola%scomo%sestas%samigo"; sleep 2; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; python3 /tmp/ver.py | tail -14
for i in 1 2; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png +append captura.png
