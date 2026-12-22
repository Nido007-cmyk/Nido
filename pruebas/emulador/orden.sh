# s8-mira
adb shell cmd statusbar collapse; adb shell am start -n team.nido.app/.MainActivity >/dev/null 2>&1; sleep 4; python3 /tmp/ver.py | cut -c1-160 | head -20; bash /tmp/foto.sh
