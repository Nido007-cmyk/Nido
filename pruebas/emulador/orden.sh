# p7 seguir
python3 /tmp/ver.py "Continuar"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -30
python3 /tmp/ver.py "Iniciar descarga"; sleep 6; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; python3 /tmp/ver.py | head -14
sleep 60; python3 /tmp/ver.py | sed -n 5,8p
for i in 1 2; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png +append captura.png
