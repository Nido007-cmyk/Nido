# r1-abrir
adb shell am force-stop team.nido.app; adb logcat -c; adb shell am start -W -n team.nido.app/.MainActivity | grep -E "TotalTime|Status"; sleep 6; python3 /tmp/ver.py | head -40; bash /tmp/foto.sh
adb logcat -d | grep -E "ReactNativeJS|FATAL|ANR in" | cut -c1-300 | tail -6
