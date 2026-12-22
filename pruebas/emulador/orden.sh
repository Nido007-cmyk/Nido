# o16 atras
adb shell input keyevent BACK; sleep 3; bash /tmp/foto.sh; adb shell pidof team.nido.app; adb logcat -d | grep -i "ReactNativeJS\|ANR\|Skipped" | grep -v progress | cut -c1-260 | tail -4
