# s6-mira
rm -f /tmp/fs/*
adb shell date; adb shell "dumpsys notification --noredact" | grep -iE "plantas|NotificationRecord.*team.nido" | cut -c1-200 | head -5; adb shell dumpsys alarm | grep -A3 "team.nido.app" | cut -c1-220 | head -12
adb logcat -d -t 6000 | grep -iE "nido-notify|NotifyEngine|AndroidRuntime|FATAL" | cut -c1-240 | tail -6
adb shell cmd statusbar expand-notifications; sleep 2; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-160 | tail -20; adb shell cmd statusbar collapse; python3 /tmp/mosaico.py
