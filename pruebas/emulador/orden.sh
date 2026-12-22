# r17-alarma
adb shell cmd statusbar collapse; adb shell date
adb shell dumpsys alarm | grep -n "team.nido.app" | cut -c1-220 | head -12
adb shell dumpsys alarm | grep -B2 -A8 "Batch.*\|RTC_WAKEUP.*team.nido.app" | grep -A8 "team.nido" | cut -c1-200 | head -24
adb shell cmd appops get team.nido.app SCHEDULE_EXACT_ALARM; adb shell dumpsys package team.nido.app | grep -E "EXACT_ALARM" | head
adb shell dumpsys notification --noredact | grep -c "sacar la basura"
adb logcat -d -t 4000 | grep -iE "nidonotify|NidoNotify|AlarmManager.*nido|BroadcastQueue.*nido|ReactNativeJS" | grep -v "deprecated\|extracted" | cut -c1-260 | tail -12
bash /tmp/foto.sh
