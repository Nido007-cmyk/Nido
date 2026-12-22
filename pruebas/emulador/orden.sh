# p19 nido y ajustes
python3 /tmp/ver.py "LISTO"; sleep 2; python3 /tmp/ver.py "NIDO" 1; sleep 1; bash /tmp/foto.sh; cp captura.png /tmp/g1.png
python3 /tmp/ver.py "Ajustes"; sleep 4; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; python3 /tmp/ver.py | head -60
for i in 1 2; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png +append captura.png
