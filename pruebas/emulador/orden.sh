# o28 busca
bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,40p
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped" | cut -c1-200 | tail -5
