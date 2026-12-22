# o9 indexar
sleep 45
bash /tmp/foto.sh; python3 /tmp/ver.py | head -40
adb logcat -d | grep -i "ReactNativeJS\|ANR\|Skipped" | grep -v progress | cut -c1-260 | tail -14
