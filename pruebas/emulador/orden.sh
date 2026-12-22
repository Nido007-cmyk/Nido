# p20 biblioteca
python3 /tmp/ver.py "Biblioteca" 1; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -50
for i in 1; do convert /tmp/g$i.png -resize 560x captura.png; done
