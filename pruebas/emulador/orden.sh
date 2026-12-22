# r19-registro
adb logcat -d -v time | grep -E "09:2(5|6|7|8):" | grep -iE "nido|notify" | grep -v "chatty" | cut -c1-260 | tail -30
adb shell dumpsys alarm | sed -n '/Allow while idle history/,/^$/p' | grep -n nido | head; adb shell dumpsys alarm | grep -A12 "u0a209:team.nido.app" | cut -c1-160 | head -20
adb shell dumpsys notification | grep -A12 "AppSettings: team.nido.app" | cut -c1-240 | head -14
adb shell date
