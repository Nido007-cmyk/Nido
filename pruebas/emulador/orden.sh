# p2 emergencia de estreno
python3 /tmp/ver.py "Permitir"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py "Continuar sin puerta"; sleep 4; python3 /tmp/ver.py | sed -n 1,40p; bash /tmp/foto.sh; cp captura.png /tmp/g2.png
python3 /tmp/ver.py "Emergencia"; sleep 4; python3 /tmp/ver.py | sed -n 1,40p; bash /tmp/foto.sh; cp captura.png /tmp/g3.png
for i in 1 2 3; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
