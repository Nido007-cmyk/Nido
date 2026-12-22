# o10 emergencia
python3 /tmp/ver.py "Emergency"; sleep 4
bash /tmp/foto.sh; python3 /tmp/ver.py | head -60
adb logcat -d | grep -i "ReactNativeJS\|ANR\|Skipped" | grep -v progress | cut -c1-260 | tail -4
