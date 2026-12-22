# t5-otra-vez
rm -f /tmp/fs/*
python3 /tmp/ver.py "CERRAR"; sleep 2; adb logcat -c; adb shell input tap 960 1812; sleep 3; python3 /tmp/ver.py | cut -c1-140 | grep -iE "whisper|descarg|voz" | head; bash /tmp/clic.sh 1
adb shell input tap 120 1812; sleep 3; python3 /tmp/ver.py "Dictar por voz"; sleep 4; bash /tmp/clic.sh 2; python3 /tmp/ver.py | tail -8 | cut -c1-200
adb logcat -d | grep -iE "ReactNativeJS|whisper|AiAi|AudioRecord|voiceinput" | grep -v "deprecated\|extracted" | cut -c1-230 | tail -14
python3 /tmp/mosaico.py
