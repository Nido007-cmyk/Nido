# o8 bajar otra vez
adb logcat -c
adb shell input tap 650 1661; sleep 5
bash /tmp/foto.sh; python3 /tmp/ver.py | head -30
adb logcat -d | grep -i "ReactNativeJS\|ANR\|Skipped" | cut -c1-300 | tail -8
adb shell top -b -n 1 | head -12 | tail -6
