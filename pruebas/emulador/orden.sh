# r5-micro
rm -f /tmp/fs/*
adb shell pm list permissions -g -d 2>/dev/null | grep -i record | head -2
adb shell input tap 120 1812; sleep 2; python3 /tmp/ver.py "Cerrar"; sleep 1
adb shell "dumpsys package team.nido.app | grep -E 'RECORD_AUDIO|CAMERA|NOTIF'" | head -5
python3 /tmp/ver.py | tail -22 | cut -c1-150; bash /tmp/clic.sh 1
