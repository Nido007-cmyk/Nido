# r18-aviso
adb shell dumpsys notification --noredact | grep -n "team.nido.app" | cut -c1-240 | head -12
adb shell dumpsys notification --noredact | grep -A40 "NotificationRecord.*team.nido.app" | grep -E "title|text|channel|when|ticker" | cut -c1-200 | head -12
adb shell cmd statusbar expand-notifications; sleep 2; bash /tmp/foto.sh; python3 /tmp/ver.py | cut -c1-200 | grep -iv "wi-fi\|bluetooth\|avión" | tail -20; adb shell cmd statusbar collapse
