# r12-mediciones
rm -f /tmp/fs/*
adb shell input keyevent 4; sleep 1; python3 /tmp/ver.py "Historial de chats y atajos"; sleep 2; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-120 | head -40
python3 /tmp/ver.py "Telemetría de ejecución"; sleep 3; bash /tmp/clic.sh 2; echo ----; python3 /tmp/ver.py | cut -c1-220 | head -60
nproc; adb shell nproc; adb shell getprop ro.product.cpu.abilist; python3 /tmp/mosaico.py
