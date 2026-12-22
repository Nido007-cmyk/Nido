# o2 permiso
python3 /tmp/ver.py "Allow"
sleep 3
adb logcat -d | grep "ReactNativeJS" | grep -v "deprecated\|extracted" | cut -c1-900 | tail -12
adb exec-out screencap -p > captura.png
python3 /tmp/ver.py
adb shell dumpsys meminfo team.nido.app | grep -E "TOTAL PSS|Native Heap|Graphics" | head -4
