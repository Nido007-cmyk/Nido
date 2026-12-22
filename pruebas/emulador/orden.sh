# o18 seguir
python3 /tmp/ver.py "Continue without gate"; sleep 6; bash /tmp/foto.sh; adb logcat -d | grep -i "ReactNativeJS" | grep -v progress | cut -c1-260 | tail -4
