# o20 mapa
adb logcat -c; python3 /tmp/ver.py "Map and compass"; sleep 5; bash /tmp/foto.sh; python3 /tmp/ver.py | head -60;  adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped\|FATAL" | grep -v progress | cut -c1-260 | tail -6
