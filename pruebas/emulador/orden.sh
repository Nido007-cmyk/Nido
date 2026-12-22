# t3-whisper
rm -f /tmp/fs/*
python3 /tmp/ver.py "Descargar"; T0=$(date +%s); for i in $(seq 1 60); do python3 /tmp/ver.py > /tmp/n.txt; [ $(grep -c "No descargado" /tmp/n.txt) -lt 2 ] && ! grep -qiE "Descargando|%|Pausar" /tmp/n.txt && break; sleep 3; done; echo "whisper en $(( $(date +%s)-T0 )) s"; bash /tmp/clic.sh 1; cut -c1-170 /tmp/n.txt | sed -n 10,24p
adb shell input tap 120 1812; sleep 3; python3 /tmp/ver.py "Dictar por voz"; sleep 3; bash /tmp/clic.sh 2; python3 /tmp/ver.py | tail -12 | cut -c1-200; sleep 6; python3 /tmp/ver.py "Parar" 0 parte || python3 /tmp/ver.py "Detener" 0 parte; T0=$(date +%s); sleep 8; bash /tmp/clic.sh 3; echo ---; python3 /tmp/ver.py | tail -14 | cut -c1-220
adb logcat -d -t 2500 | grep -iE "ReactNativeJS|whisper" | grep -v "deprecated\|extracted" | cut -c1-220 | tail -8
python3 /tmp/mosaico.py
