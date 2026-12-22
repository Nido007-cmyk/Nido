# o27 buscar
adb logcat -c
adb shell input tap 600 288; sleep 2; adb shell input text "balboa%spark"; sleep 3; bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,40p
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped" | cut -c1-200 | tail -5
