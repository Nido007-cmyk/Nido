# p6 mapa y permiso
python3 /tmp/ver.py "Emergencia"; sleep 3; adb shell input keyevent BACK; sleep 2; adb shell input keyevent HOME; sleep 3; adb shell am start -W -n team.nido.app/.MainActivity | grep TotalTime; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; python3 /tmp/ver.py | head -12
adb emu geo fix -117.1611 32.7157 10 >/dev/null
python3 /tmp/ver.py "Omitir"; sleep 1; python3 /tmp/ver.py "Saltar"; sleep 2; adb shell input tap 53 84; sleep 3; python3 /tmp/ver.py "Mapa y brújula"; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g2.png
python3 /tmp/ver.py "Permitir ubicación" 0 parte; python3 /tmp/ver.py "Permitir la ubicación" 0 parte; sleep 4; python3 /tmp/ver.py "Mientras la app está en uso"; python3 /tmp/ver.py "Mientras se usa la app"; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g3.png; python3 /tmp/ver.py | head -40
for i in 1 2 3; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
