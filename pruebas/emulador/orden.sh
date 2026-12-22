# p8 estado
bash /tmp/foto.sh; python3 /tmp/ver.py | head -14; adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | grep -v "progress:\|deprecated\|extracted" | cut -c1-200 | tail -5
