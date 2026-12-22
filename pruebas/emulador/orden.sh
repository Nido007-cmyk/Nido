# q1 inicio
adb shell pm clear team.nido.app >/dev/null; adb shell settings get system system_locales; adb shell getprop persist.sys.locale
adb logcat -c; adb shell am start -W -n team.nido.app/.MainActivity | grep TotalTime; sleep 6; bash /tmp/foto.sh; python3 /tmp/ver.py | head -20
adb logcat -d | grep -iE "NidoLog|UnsatisfiedLink|nidolog" | cut -c1-200 | head
