# p5 estado
bash /tmp/foto.sh; python3 /tmp/ver.py | head -20; adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | grep -v "progress:\|deprecated\|extracted" | cut -c1-220 | tail -8
