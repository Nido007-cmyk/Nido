# o37 elegir
adb logcat -c; adb shell input tap 160 470; sleep 7; bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,30p; adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | cut -c1-240 | tail -5
