# t4-memoria
adb shell cat /proc/meminfo | head -5; adb shell dumpsys activity processes 2>/dev/null | grep -i "threshold" | head -3; adb shell dumpsys meminfo team.nido.app | grep -E "TOTAL|Native Heap" | head -3
