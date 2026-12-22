# o41 nido
python3 /tmp/ver.py "NIDO" 1; sleep 1; adb shell input tap 840 1820; sleep 5; bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,50p; adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | cut -c1-240 | tail -5
