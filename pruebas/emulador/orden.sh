# r16-aviso
rm -f /tmp/fs/*
adb shell input keyevent 3; for i in $(seq 1 40); do adb shell dumpsys notification --noredact 2>/dev/null | grep -q "sacar la basura" && break; sleep 5; done; adb shell date; adb shell cmd statusbar expand-notifications; sleep 2; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-160 | head -30
adb shell dumpsys notification --noredact | grep -A3 "sacar la basura" | cut -c1-200 | head -8
