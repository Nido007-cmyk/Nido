# t1b-dictado
rm -f /tmp/fs/*
python3 /tmp/ver.py "Esperar"; sleep 6; python3 /tmp/ver.py "Esperar"; sleep 2
adb shell cmd statusbar collapse; adb shell am start -n team.nido.app/.MainActivity >/dev/null 2>&1; sleep 5; python3 /tmp/ver.py | cut -c1-120 | head -12; bash /tmp/clic.sh 1
adb shell pm grant team.nido.app android.permission.RECORD_AUDIO; sleep 1
python3 /tmp/ver.py "Dictar por voz"; sleep 5; bash /tmp/clic.sh 2; echo ---; python3 /tmp/ver.py | cut -c1-330 | head -14
adb logcat -d -t 1500 | grep -iE "\[voice\]|voiceinput|SpeechRecog|RecognitionService" | cut -c1-200 | tail -5
python3 /tmp/mosaico.py
