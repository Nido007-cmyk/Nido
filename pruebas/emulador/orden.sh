# p4 asistente
sed -i 's/"uiautomator","dump","\/sdcard/"uiautomator","dump","--compressed","\/sdcard/' /tmp/ver.py
python3 /tmp/ver.py "Leer las guías"; sleep 4; echo "== con la biblioteca abierta (lo que oye el lector de pantalla)"; python3 /tmp/ver.py | sed -n 1,14p
adb shell input keyevent BACK; sleep 2; python3 /tmp/ver.py "Continuar"; sleep 3; bash /tmp/foto.sh; cp captura.png /tmp/g1.png; echo "== paso 2"; python3 /tmp/ver.py | tail -12
python3 /tmp/ver.py "Qwen2.5-0.5B-Instruct (Q4_K_M)" 0 parte; sleep 1; python3 /tmp/ver.py "Mínimo" 0 parte; sleep 1; python3 /tmp/ver.py "Empezar descarga" 0 parte; python3 /tmp/ver.py "Iniciar descarga" 0 parte; sleep 6; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; sleep 22;  bash /tmp/foto.sh; cp captura.png /tmp/g3.png
for i in 1 2 3; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
