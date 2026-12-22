# q4 descargar
python3 /tmp/ver.py "Continuar"; sleep 2; python3 /tmp/ver.py | sed -n 7,18p; bash /tmp/foto.sh; cp captura.png /tmp/g1.png
python3 /tmp/ver.py "Qwen2.5 0.5B"; sleep 1; T0=$(date +%s); python3 /tmp/ver.py "Iniciar descarga"; sleep 5; bash /tmp/foto.sh; cp captura.png /tmp/g2.png; python3 /tmp/ver.py | sed -n 5,8p
adb shell input keyevent HOME; sleep 3; adb shell am start -W -n team.nido.app/.MainActivity | grep TotalTime; sleep 3; echo "al volver:"; python3 /tmp/ver.py | sed -n 5,9p
for i in $(seq 1 60); do L=$(python3 /tmp/ver.py); echo "$L" | grep -q "Organizando\|Todo listo" && { echo "$(( $(date +%s)-T0 )) s: $(echo "$L" | grep "Organizando\|Todo listo\|listos" | tr '\n' ' ')"; echo "$L" | grep -q "Todo listo" && break; }; sleep 1; done
bash /tmp/foto.sh; cp captura.png /tmp/g3.png
for i in 1 2 3; do convert /tmp/g$i.png -resize 480x /tmp/n$i.png; done; convert /tmp/n1.png /tmp/n2.png /tmp/n3.png +append captura.png
