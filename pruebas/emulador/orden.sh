# r8-dictar
rm -f /tmp/fs/*
adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 3; python3 /tmp/ver.py "Cerrar" >/dev/null
adb logcat -c; python3 /tmp/ver.py "Dictar por voz"; sleep 1; bash /tmp/clic.sh 1; sleep 3; bash /tmp/clic.sh 2; python3 /tmp/ver.py | cut -c1-260 | tail -18 | head -12
adb logcat -d | grep -iE "ReactNativeJS|whisper|AudioRecord|SpeechRec" | cut -c1-240 | tail -12
python3 /tmp/mosaico.py
