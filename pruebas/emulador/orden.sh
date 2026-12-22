# q7 biblioteca guías y mapa
python3 /tmp/ver.py "Biblioteca"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | grep -v "Descargar\|MiB\|KiB\|•" | sed -n 5,40p
adb emu geo fix -117.1611 32.7157 10 >/dev/null; python3 /tmp/ver.py "Leer las guías"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; echo ---; python3 /tmp/ver.py | sed -n 1,16p
adb shell input keyevent BACK; sleep 1; python3 /tmp/ver.py "Chat"; sleep 1; adb shell input tap 53 84; sleep 2; python3 /tmp/ver.py "Mapa y brújula"; sleep 3; python3 /tmp/ver.py "Permitir ubicación"; sleep 3; python3 /tmp/ver.py "Mientras la app está en uso"; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g3.png; echo ---; python3 /tmp/ver.py | grep -i "mapa de\|cubre\|norte"
for i in 1 2 3; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
