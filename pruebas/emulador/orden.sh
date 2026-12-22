# p17 permiso
python3 /tmp/ver.py "Permitir ubicación"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -12
python3 /tmp/ver.py "Mientras la app está en uso"; sleep 1; python3 /tmp/ver.py "Mientras se usa la app"; sleep 1; python3 /tmp/ver.py "While using the app"; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; echo ---; python3 /tmp/ver.py | sed -n 12,40p
for i in 1 2; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png +append captura.png
